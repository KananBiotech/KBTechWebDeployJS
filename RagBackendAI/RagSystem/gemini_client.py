"""Gemini REST client with 4-key failover and admin expiry email alerts.

Uses the Gemini Developer API REST endpoints with the `x-goog-api-key` header
so raw API keys never appear in URLs, tracebacks, or client responses.
"""

from __future__ import annotations

import os
import re
import threading
import time
from datetime import datetime, timezone
from typing import Any

import requests

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
DEFAULT_GENERATION_MODEL = "gemini-3.5-flash-lite"
DEFAULT_EMBEDDING_MODEL = "gemini-embedding-001"
DEFAULT_EMBEDDING_DIMENSIONS = 768
DEFAULT_ALERT_COOLDOWN_SECONDS = 3600  # 1 hour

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


def get_generation_model() -> str:
    return (os.getenv("GEMINI_GENERATION_MODEL") or DEFAULT_GENERATION_MODEL).strip()


def get_embedding_model() -> str:
    return (os.getenv("GEMINI_EMBEDDING_MODEL") or DEFAULT_EMBEDDING_MODEL).strip()


def get_embedding_dimensions() -> int:
    raw = (os.getenv("GEMINI_EMBEDDING_DIMENSIONS") or str(DEFAULT_EMBEDDING_DIMENSIONS)).strip()
    try:
        value = int(raw)
        return value if value > 0 else DEFAULT_EMBEDDING_DIMENSIONS
    except ValueError:
        return DEFAULT_EMBEDDING_DIMENSIONS


def configured_gemini_key_entries() -> list[tuple[str, str]]:
    """Return ordered (slot_label, api_key) pairs for up to 4 Gemini keys.

    Checks GEMINI_API_KEY_1..GEMINI_API_KEY_4 first, then falls back to
    GEMINI_API_KEY if it is not already present in the list.
    """
    entries: list[tuple[str, str]] = []
    seen: set[str] = set()

    for idx in range(1, 5):
        label = f"GEMINI_API_KEY_{idx}"
        value = (os.getenv(label) or "").strip()
        if value and value not in seen:
            entries.append((label, value))
            seen.add(value)

    fallback = (os.getenv("GEMINI_API_KEY") or "").strip()
    if fallback and fallback not in seen:
        label = "GEMINI_API_KEY" if not entries else f"GEMINI_API_KEY_{len(entries) + 1}"
        entries.append((label, fallback))
        seen.add(fallback)

    return entries


def configured_gemini_keys() -> list[str]:
    """Return up to 4 unique Gemini API keys in priority order."""
    return [value for _, value in configured_gemini_key_entries()]


def _normalize_entries(api_keys: list[str] | list[tuple[str, str]] | None) -> list[tuple[str, str]]:
    if api_keys is None:
        return configured_gemini_key_entries()

    entries: list[tuple[str, str]] = []
    seen: set[str] = set()
    for idx, item in enumerate(api_keys, start=1):
        if isinstance(item, tuple) and len(item) == 2:
            label, key = item[0], (item[1] or "").strip()
        else:
            label, key = f"GEMINI_API_KEY_{idx}", (item or "").strip()
        if key and key not in seen:
            entries.append((label, key))
            seen.add(key)
    return entries


def _sanitize_error(text: str, entries: list[tuple[str, str]]) -> str:
    safe = str(text or "").strip()
    for _, key in entries:
        if key and key in safe:
            safe = safe.replace(key, "[REDACTED]")
    return safe[:600]


def _extract_http_error(response: requests.Response, entries: list[tuple[str, str]]) -> str:
    try:
        data = response.json()
        err = data.get("error", {}) if isinstance(data, dict) else {}
        if isinstance(err, dict):
            status = err.get("status", "")
            message = err.get("message", "")
            detail = f"HTTP {response.status_code} ({status}): {message}".strip(": ")
            return _sanitize_error(detail, entries)
    except Exception:
        pass
    return _sanitize_error(f"HTTP {response.status_code}: {response.text[:300]}", entries)


def _should_failover(status_code: int | None, error_text: str) -> bool:
    if status_code in _FAILOVER_STATUS_CODES:
        return True
    lowered = (error_text or "").lower()
    if status_code == 400 and any(marker in lowered for marker in _FAILOVER_MARKERS):
        return True
    return any(marker in lowered for marker in _FAILOVER_MARKERS)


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
    """Notify the admin through Google Apps Script when keys are nearly or fully expired.

    Applies an in-process cooldown so repeated user traffic does not flood the inbox.
    Returns True if an alert request was accepted by Apps Script.
    """
    endpoint = (os.getenv("APP_SCRIPT_URL") or "").strip()
    secret = (os.getenv("APP_SCRIPT_SECRET") or "").strip()
    admin_email = (os.getenv("ADMIN_EMAIL") or "").strip()

    if not endpoint or not secret or not admin_email:
        print(
            "[Gemini Alert] Skipped admin alert email: "
            "APP_SCRIPT_URL, APP_SCRIPT_SECRET, or ADMIN_EMAIL is missing."
        )
        return False

    try:
        cooldown = int(os.getenv("ADMIN_ALERT_COOLDOWN_SECONDS", str(DEFAULT_ALERT_COOLDOWN_SECONDS)))
    except ValueError:
        cooldown = DEFAULT_ALERT_COOLDOWN_SECONDS

    dedupe_key = f"{alert_type}:{api_endpoint}:{active_key}"
    now = time.monotonic()
    with _alert_lock:
        last_sent = _last_alert_sent.get(dedupe_key)
        if last_sent is not None and (now - last_sent) < cooldown:
            return False
        _last_alert_sent[dedupe_key] = now

    resolved_server_url = (
        server_url
        or os.getenv("RAG_SERVER_URL")
        or os.getenv("SERVER_URL")
        or os.getenv("RENDER_EXTERNAL_URL")
        or os.getenv("COMPANY_WEBSITE_URL")
        or "https://kbtech-3.onrender.com/"
    ).strip()

    payload = {
        "action": "api_key_alert",
        "secret": secret,
        "admin_email": admin_email,
        "severity": severity,
        "alert_type": alert_type,
        "service_name": "KBTech RAG AI Server (Kanan Biotech Private Limited)",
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
            print(f"[Gemini Alert] Apps Script rejected alert: {result}")
            with _alert_lock:
                _last_alert_sent.pop(dedupe_key, None)
        return ok
    except Exception as exc:
        print(f"[Gemini Alert] Failed to send admin email alert: {exc}")
        with _alert_lock:
            _last_alert_sent.pop(dedupe_key, None)
        return False


def _extract_retry_seconds(error_text: str) -> float | None:
    match = re.search(r"retry in\s+([0-9]+(?:\.[0-9]+)?)s", error_text or "", re.IGNORECASE)
    if not match:
        return None
    try:
        return min(max(float(match.group(1)) + 1.0, 2.0), 65.0)
    except ValueError:
        return None


def _execute_with_failover(
    *,
    entries: list[tuple[str, str]],
    endpoint_path: str,
    build_body: Any,
    timeout: int = 30,
    server_url: str = "",
    suppress_alert: bool = False,
) -> tuple[dict[str, Any] | None, str]:
    """Call a Gemini REST endpoint with automatic failover across configured keys."""
    if not entries:
        return None, "No Gemini API key is configured. Check GEMINI_API_KEY_1..4 in .env."

    url = f"{GEMINI_API_BASE}/{endpoint_path.lstrip('/')}"
    failed_keys: list[str] = []
    last_error = "Gemini API request failed."
    total_keys = len(entries)
    warned_last_key = False

    for idx, (label, api_key) in enumerate(entries, start=1):
        # Alert admin once when switching onto the final configured key.
        if (
            not suppress_alert
            and total_keys > 1
            and idx == total_keys
            and failed_keys
            and not warned_last_key
        ):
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

        headers = {
            "x-goog-api-key": api_key,
            "Content-Type": "application/json",
        }
        try:
            response = requests.post(url, headers=headers, json=build_body(), timeout=timeout)
        except requests.RequestException as exc:
            last_error = _sanitize_error(f"Network error calling Gemini: {exc}", entries)
            failed_keys.append(label)
            if idx < total_keys:
                continue
            break

        if response.status_code == 200:
            try:
                return response.json(), ""
            except ValueError:
                return None, "Invalid JSON response from Gemini API."

        error_text = _extract_http_error(response, entries)
        last_error = error_text
        can_failover = _should_failover(response.status_code, error_text)
        if can_failover:
            failed_keys.append(label)
            print(f"[Gemini Failover] {label} failed ({response.status_code}); moving to next key.")
            if idx < total_keys:
                continue
            break

        # Non-key error (e.g., malformed payload or unsupported model name): stop immediately.
        return None, error_text

    # All configured keys failed with retryable/expiry/quota/network errors.
    if not suppress_alert:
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
    return None, last_error


def generate_text(
    *,
    system_prompt: str,
    contents: list[dict[str, Any]],
    api_keys: list[str] | list[tuple[str, str]] | None = None,
    model: str | None = None,
    temperature: float = 0.2,
    max_output_tokens: int = 2000,
    server_url: str = "",
) -> tuple[str, str]:
    """Generate a response from Gemini with 4-key failover."""
    entries = _normalize_entries(api_keys)
    model_name = (model or get_generation_model()).strip()

    def build_body() -> dict[str, Any]:
        body: dict[str, Any] = {
            "contents": contents,
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_output_tokens,
            },
        }
        if system_prompt and system_prompt.strip():
            body["systemInstruction"] = {
                "parts": [{"text": system_prompt.strip()}]
            }
        return body

    data, error = _execute_with_failover(
        entries=entries,
        endpoint_path=f"models/{model_name}:generateContent",
        build_body=build_body,
        timeout=45,
        server_url=server_url,
    )
    if error or not data:
        return "", error or "Empty response from Gemini."

    candidates = data.get("candidates") or []
    if not candidates:
        feedback = data.get("promptFeedback") or {}
        reason = feedback.get("blockReason") or "no candidates returned"
        return "", f"Gemini returned no answer ({reason})."

    parts = candidates[0].get("content", {}).get("parts") or []
    text_parts = [
        str(part.get("text", ""))
        for part in parts
        if isinstance(part, dict) and not part.get("thought") and part.get("text")
    ]
    reply = "\n".join(text_parts).strip()
    if not reply:
        return "", "Gemini returned an empty text response."
    return reply, ""


def embed_texts(
    texts: list[str],
    *,
    task_type: str = "RETRIEVAL_DOCUMENT",
    api_keys: list[str] | list[tuple[str, str]] | None = None,
    model: str | None = None,
    output_dimensionality: int | None = None,
    batch_size: int = 50,
    server_url: str = "",
) -> list[list[float]]:
    """Embed a list of texts using Gemini `batchEmbedContents` with failover."""
    if not texts:
        return []

    entries = _normalize_entries(api_keys)
    model_name = (model or get_embedding_model()).strip()
    dim = output_dimensionality or get_embedding_dimensions()
    vectors: list[list[float]] = []
    total_batches = (len(texts) + batch_size - 1) // batch_size

    for batch_num, start in enumerate(range(0, len(texts), batch_size), start=1):
        batch = texts[start : start + batch_size]
        is_bulk = total_batches > 1
        max_rate_retries = 6 if is_bulk else 0

        for attempt in range(max_rate_retries + 1):
            if len(batch) == 1:
                def build_single() -> dict[str, Any]:
                    return {
                        "model": f"models/{model_name}",
                        "taskType": task_type,
                        "outputDimensionality": dim,
                        "content": {"parts": [{"text": batch[0]}]},
                    }

                data, error = _execute_with_failover(
                    entries=entries,
                    endpoint_path=f"models/{model_name}:embedContent",
                    build_body=build_single,
                    timeout=60,
                    server_url=server_url,
                    suppress_alert=is_bulk and attempt < max_rate_retries,
                )
            else:
                def build_batch() -> dict[str, Any]:
                    return {
                        "requests": [
                            {
                                "model": f"models/{model_name}",
                                "taskType": task_type,
                                "outputDimensionality": dim,
                                "content": {"parts": [{"text": t}]},
                            }
                            for t in batch
                        ]
                    }

                data, error = _execute_with_failover(
                    entries=entries,
                    endpoint_path=f"models/{model_name}:batchEmbedContents",
                    build_body=build_batch,
                    timeout=60,
                    server_url=server_url,
                    suppress_alert=is_bulk and attempt < max_rate_retries,
                )

            if not error and data:
                break

            retry_wait = _extract_retry_seconds(error) if is_bulk else None
            if retry_wait and attempt < max_rate_retries and "429" in error:
                print(
                    f"[RAG Embedder] Free-tier rate limit on batch {batch_num}/{total_batches}; "
                    f"waiting {retry_wait:.0f}s before retry ({attempt + 1}/{max_rate_retries})..."
                )
                time.sleep(retry_wait)
                continue

            raise RuntimeError(f"Gemini embedding failed: {error}")

        if len(batch) == 1:
            values = data.get("embedding", {}).get("values")
            if not values:
                raise RuntimeError("Gemini embedding response did not contain values.")
            vectors.append(values)
        else:
            embeddings = data.get("embeddings") or []
            if len(embeddings) != len(batch):
                raise RuntimeError(
                    f"Gemini batch embedding count mismatch: expected {len(batch)}, got {len(embeddings)}."
                )
            for emb in embeddings:
                values = emb.get("values")
                if not values:
                    raise RuntimeError("Gemini batch embedding item had no values.")
                vectors.append(values)

        if is_bulk and batch_num % 2 == 0 or batch_num == total_batches:
            print(f"[RAG Embedder] Progress: {len(vectors)}/{len(texts)} chunks embedded.")

    return vectors
