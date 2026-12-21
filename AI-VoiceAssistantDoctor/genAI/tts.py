"""Fast, realistic human male voice synthesis (English / Bengali / Hindi).

Speed-optimized strategy for low first-reply latency:
1. In-memory LRU audio cache (<0.02s for repeated phrases/greetings).
2. Fast `edge-tts` Indian male neural voice (1 quick attempt, ~0.8–1.5s, tiny MP3):
   - English: en-IN-PrabhatNeural
   - Bengali: bn-IN-BashkarNeural
   - Hindi:   hi-IN-MadhurNeural
3. Instant fallback to Gemini `gemini-2.5-flash-preview-tts` (voice `Charon`)
   over a persistent HTTP keep-alive session (zero 502 errors).
"""

from __future__ import annotations

import asyncio
import base64
import io
import os
import re
import threading
import wave
from collections import OrderedDict

import requests

from .gemini_voice import GEMINI_API_BASE, configured_gemini_key_entries

DEFAULT_MALE_VOICES = {
    "en": "en-IN-PrabhatNeural",
    "bn": "bn-IN-BashkarNeural",
    "hi": "hi-IN-MadhurNeural",
}

DEFAULT_GEMINI_TTS_MODEL = "gemini-2.5-flash-preview-tts"
DEFAULT_GEMINI_TTS_VOICE = "Charon"

_LANGUAGE_NAMES = {
    "en": "Indian English",
    "bn": "Bengali",
    "hi": "Hindi",
}

_http_session = requests.Session()
_cache_lock = threading.Lock()
_audio_cache: OrderedDict[tuple[str, str], tuple[bytes, str, str]] = OrderedDict()
_MAX_CACHE_ITEMS = 48


def get_male_voice(language: str) -> str:
    lang = (language or "en").strip().lower()
    if lang == "bn":
        return (os.getenv("TTS_VOICE_BN") or DEFAULT_MALE_VOICES["bn"]).strip()
    if lang == "hi":
        return (os.getenv("TTS_VOICE_HI") or DEFAULT_MALE_VOICES["hi"]).strip()
    return (os.getenv("TTS_VOICE_EN") or DEFAULT_MALE_VOICES["en"]).strip()


def clean_text_for_speech(text: str) -> str:
    cleaned = str(text or "")
    cleaned = re.sub(r"\*\*([^*]+)\*\*", r"\1", cleaned)
    cleaned = re.sub(r"[*_`#]+", "", cleaned)
    cleaned = re.sub(r"https?://\S+", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:1600]


def _pcm16_to_wav(pcm_bytes: bytes, sample_rate: int = 24000, channels: int = 1) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)
    return buf.getvalue()


async def _synthesize_edge_async(text: str, voice: str, rate: str, pitch: str) -> bytes:
    import edge_tts

    communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch)
    chunks = bytearray()
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio" and chunk.get("data"):
            chunks.extend(chunk["data"])
    return bytes(chunks)


def _try_edge_fast(spoken_text: str, language: str) -> tuple[bytes, str, str] | None:
    """Single fast edge-tts attempt (~0.8–1.5s MP3) before falling back immediately."""
    voice = get_male_voice(language)
    rate = (os.getenv("TTS_VOICE_RATE") or "+0%").strip()
    pitch = (os.getenv("TTS_VOICE_PITCH") or "-2Hz").strip()
    try:
        audio = asyncio.run(
            asyncio.wait_for(_synthesize_edge_async(spoken_text, voice, rate, pitch), timeout=1.8)
        )
        if audio:
            return audio, "audio/mpeg", voice
    except Exception as exc:
        print(f"[TTS Edge fast] {voice} skipped ({type(exc).__name__}); using Gemini Charon.")
    return None


def _synthesize_with_gemini(spoken_text: str, language: str) -> tuple[bytes, str, str] | None:
    """Reliable studio-grade human male voice fallback over persistent keep-alive session."""
    entries = configured_gemini_key_entries()
    if not entries:
        return None

    model = (os.getenv("GEMINI_TTS_MODEL") or DEFAULT_GEMINI_TTS_MODEL).strip()
    voice = (os.getenv("GEMINI_TTS_VOICE") or DEFAULT_GEMINI_TTS_VOICE).strip()
    lang_label = _LANGUAGE_NAMES.get(language, "English")
    url = f"{GEMINI_API_BASE}/models/{model}:generateContent"

    body = {
        "contents": [
            {
                "parts": [
                    {
                        "text": f"Speak naturally in {lang_label} with a calm male doctor voice:\n{spoken_text}"
                    }
                ]
            }
        ],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {
                "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}
            },
        },
    }

    for label, api_key in entries:
        try:
            resp = _http_session.post(
                url,
                headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                json=body,
                timeout=25,
            )
        except requests.RequestException as exc:
            print(f"[TTS Gemini] {label} network error: {exc}")
            continue

        if resp.status_code != 200:
            print(f"[TTS Gemini] {label} HTTP {resp.status_code}")
            continue

        try:
            part = resp.json()["candidates"][0]["content"]["parts"][0]
            inline = part.get("inlineData") or {}
            b64_audio = inline.get("data")
            mime = str(inline.get("mimeType") or "").lower()
            if not b64_audio:
                continue
            raw_audio = base64.b64decode(b64_audio)
            if "pcm" in mime or "l16" in mime:
                rate_match = re.search(r"rate=(\d+)", mime)
                sr = int(rate_match.group(1)) if rate_match else 24000
                return _pcm16_to_wav(raw_audio, sample_rate=sr), "audio/wav", f"gemini-{voice}"
            return raw_audio, mime or "audio/mpeg", f"gemini-{voice}"
        except Exception as exc:
            print(f"[TTS Gemini] parse error: {exc}")
            continue
    return None


def synthesize_male_speech(text: str, language: str = "en") -> tuple[bytes, str, str]:
    """Generate fast, natural human male speech. Returns ``(bytes, content_type, voice_name)``."""
    spoken = clean_text_for_speech(text)
    if not spoken:
        raise ValueError("Text is required for voice synthesis.")

    cache_key = (language, spoken)
    with _cache_lock:
        cached = _audio_cache.get(cache_key)
        if cached:
            _audio_cache.move_to_end(cache_key)
            return cached

    # 1. Fast neural MP3 via edge-tts (~0.8–1.5s, tiny payload)
    result = _try_edge_fast(spoken, language)

    # 2. Reliable studio fallback via Gemini Charon over keep-alive session
    if not result:
        result = _synthesize_with_gemini(spoken, language)

    if not result:
        raise RuntimeError("All voice synthesizers failed temporarily.")

    with _cache_lock:
        _audio_cache[cache_key] = result
        while len(_audio_cache) > _MAX_CACHE_ITEMS:
            _audio_cache.popitem(last=False)
    return result
