"""Gemini REST client for standalone AI-VoiceAssistantDoctor with 4-key failover & admin alerts."""

from __future__ import annotations

import os
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests
from dotenv import load_dotenv

# Strictly load ONLY AI-VoiceAssistantDoctor/.env (isolated standalone backend).
_SERVICE_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(_SERVICE_ROOT / ".env", override=False)

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
DEFAULT_GENERATION_MODEL = "gemini-3.5-flash-lite"
_FAILOVER_STATUS_CODES = {401, 403, 429, 503}
_FAILOVER_MARKERS = (
    "api key",
    "api_key",
    "api_key_invalid",
    "invalid key",
    "expired",
    "revoked",
    "suspended",
    "quota",
    "rate limit",
    "rate_limit",
    "resource_exhausted",
    "permission_denied",
    "unauthenticated",
    "billing",
    "credit",
    "exceeded",
)

_alert_lock = threading.Lock()
_last_alert_sent: dict[str, float] = {}
_http_session = requests.Session()


def get_generation_model() -> str:
    return (os.getenv("GEMINI_GENERATION_MODEL") or DEFAULT_GENERATION_MODEL).strip()


def configured_gemini_key_entries() -> list[tuple[str, str]]:
    """Return ordered (slot_label, api_key) pairs for up to 4 Gemini API keys."""
    entries: list[tuple[str, str]] = []
    seen: set[str] = set()
    for idx in range(1, 5):
        label = f"GEMINI_API_KEY_{idx}"
        val = (os.getenv(label) or "").strip()
        if val and val not in seen:
            entries.append((label, val))
            seen.add(val)
    fallback = (os.getenv("GEMINI_API_KEY") or "").strip()
    if fallback and fallback not in seen:
        label = "GEMINI_API_KEY" if not entries else f"GEMINI_API_KEY_{len(entries) + 1}"
        entries.append((label, fallback))
    return entries


def _sanitize_error(text: str, entries: list[tuple[str, str]]) -> str:
    safe = str(text or "").strip()
    for _, key in entries:
        if key and key in safe:
            safe = safe.replace(key, "[REDACTED]")
    return safe[:600]


def _extract_http_error(response: requests.Response, entries: list[tuple[str, str]]) -> str:
    try:
        err = (response.json() or {}).get("error", {})
        if isinstance(err, dict):
            return _sanitize_error(
                f"HTTP {response.status_code} ({err.get('status', '')}): {err.get('message', '')}",
                entries,
            )
    except Exception:
        pass
    return _sanitize_error(f"HTTP {response.status_code}: {response.text[:300]}", entries)


def _should_failover(status_code: int | None, error_text: str) -> bool:
    if status_code in _FAILOVER_STATUS_CODES:
        return True
    lowered = (error_text or "").lower()
    if status_code == 400 and any(m in lowered for m in _FAILOVER_MARKERS):
        return True
    return any(m in lowered for m in _FAILOVER_MARKERS)


def send_admin_api_key_alert(
    *,
    alert_type: str,
    severity: str,
    failed_keys: list[str],
    active_key: str,
    total_keys: int,
    api_endpoint: str,
    error_summary: str,
    server_url: str = "",
) -> bool:
    """Send urgent email alert to admin via Google Apps Script when keys expire or run low."""
    endpoint = (os.getenv("APP_SCRIPT_URL") or "").strip()
    secret = (os.getenv("APP_SCRIPT_SECRET") or "").strip()
    admin_email = (os.getenv("ADMIN_EMAIL") or "").strip()
    if not endpoint or not secret or not admin_email:
        print(
            "[Voice Alert] Skipped admin alert email: "
            "APP_SCRIPT_URL, APP_SCRIPT_SECRET, or ADMIN_EMAIL is missing in AI-VoiceAssistantDoctor/.env"
        )
        return False

    try:
        cooldown = int(os.getenv("ADMIN_ALERT_COOLDOWN_SECONDS", "3600"))
    except ValueError:
        cooldown = 3600

    dedupe_key = f"{alert_type}:{api_endpoint}:{active_key}"
    now = time.monotonic()
    with _alert_lock:
        if dedupe_key in _last_alert_sent and (now - _last_alert_sent[dedupe_key]) < cooldown:
            return False
        _last_alert_sent[dedupe_key] = now

    resolved_server_url = (
        server_url
        or os.getenv("VOICE_SERVER_URL")
        or os.getenv("RENDER_EXTERNAL_URL")
        or f"http://127.0.0.1:{os.getenv('PORT', '8002')}"
    ).strip()

    payload = {
        "action": "api_key_alert",
        "secret": secret,
        "admin_email": admin_email,
        "severity": severity,
        "alert_type": alert_type,
        "service_name": "KBTech AI-VoiceAssistantDoctor Server (Kanan Biotech Private Limited)",
        "server_url": resolved_server_url,
        "api_endpoint": api_endpoint,
        "failed_keys": failed_keys,
        "active_key": active_key,
        "total_keys": total_keys,
        "error_summary": error_summary[:600],
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    try:
        response = requests.post(endpoint, json=payload, timeout=25)
        response.raise_for_status()
        result = response.json()
        ok = isinstance(result, dict) and result.get("success") is True
        if not ok:
            print(f"[Voice Alert] Apps Script rejected alert: {result}")
            with _alert_lock:
                _last_alert_sent.pop(dedupe_key, None)
        return ok
    except Exception as exc:
        print(f"[Voice Alert] Failed to send admin alert email: {exc}")
        with _alert_lock:
            _last_alert_sent.pop(dedupe_key, None)
        return False


def generate_voice_reply(
    *,
    system_prompt: str,
    contents: list[dict[str, Any]],
    temperature: float = 0.4,
    max_output_tokens: int = 240,
    server_url: str = "",
    api_keys: list[tuple[str, str]] | None = None,
) -> tuple[str, str]:
    entries = api_keys if api_keys is not None else configured_gemini_key_entries()
    if not entries:
        return "", "No Gemini API key is configured in AI-VoiceAssistantDoctor/.env."

    model = get_generation_model()
    endpoint_path = f"models/{model}:generateContent"
    url = f"{GEMINI_API_BASE}/{endpoint_path}"
    failed_keys: list[str] = []
    last_error = "Gemini voice request failed."
    total_keys = len(entries)
    warned_last_key = False

    body: dict[str, Any] = {
        "contents": contents,
        "systemInstruction": {"parts": [{"text": system_prompt.strip()}]},
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": max_output_tokens,
        },
    }

    for idx, (label, api_key) in enumerate(entries, start=1):
        if total_keys > 1 and idx == total_keys and failed_keys and not warned_last_key:
            warned_last_key = True
            send_admin_api_key_alert(
                alert_type="last_key_active",
                severity="WARNING",
                failed_keys=list(failed_keys),
                active_key=label,
                total_keys=total_keys,
                api_endpoint=endpoint_path,
                error_summary=last_error,
                server_url=server_url,
            )

        try:
            response = _http_session.post(
                url,
                headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                json=body,
                timeout=25,
            )
        except requests.RequestException as exc:
            last_error = _sanitize_error(f"Network error: {exc}", entries)
            failed_keys.append(label)
            if idx < total_keys:
                continue
            break

        if response.status_code == 200:
            data = response.json()
            candidates = data.get("candidates") or []
            if not candidates:
                return "", "No response returned by Gemini."
            parts = candidates[0].get("content", {}).get("parts") or []
            text = "\n".join(
                str(p.get("text", ""))
                for p in parts
                if isinstance(p, dict) and not p.get("thought") and p.get("text")
            ).strip()
            return (text, "") if text else ("", "Empty response returned by Gemini.")

        error_text = _extract_http_error(response, entries)
        last_error = error_text
        if _should_failover(response.status_code, error_text):
            failed_keys.append(label)
            print(f"[Voice Failover] {label} failed ({response.status_code}); moving to next key.")
            if idx < total_keys:
                continue
            break
        return "", error_text

    send_admin_api_key_alert(
        alert_type="all_keys_expired",
        severity="CRITICAL",
        failed_keys=list(failed_keys) or [label for label, _ in entries],
        active_key="NONE (All keys exhausted/expired)",
        total_keys=total_keys,
        api_endpoint=endpoint_path,
        error_summary=last_error,
        server_url=server_url,
    )
    return "", last_error
