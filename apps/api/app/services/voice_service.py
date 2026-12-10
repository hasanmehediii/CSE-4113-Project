"""Stateless audio validation and optional external STT forwarding for Bengali voice fallback.

Raw audio clips are processed in memory only and are never persisted to disk or database.
"""

from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request

from fastapi import HTTPException

MAX_AUDIO_BYTES = 2 * 1024 * 1024  # 2 MB (~30s compressed speech)
ALLOWED_AUDIO_TYPES = {
    "audio/webm",
    "audio/ogg",
    "audio/mp4",
    "audio/mpeg",
    "audio/wav",
    "audio/x-wav",
}
_LETTER_RE = re.compile(r"[\u0980-\u09FFA-Za-z]")
_NOISE_RE = re.compile(r"[^\u0980-\u09FFA-Za-z0-9\s.,!?।\-]")


def validate_transcript(text: str) -> str:
    cleaned = " ".join((text or "").split()).strip()
    if len(cleaned) < 6:
        raise HTTPException(
            422,
            "Voice transcription is too short or empty. Please speak clearly or type your complaint.",
        )
    letters = _LETTER_RE.findall(cleaned)
    words = [w for w in cleaned.split(" ") if _LETTER_RE.search(w)]
    noise = _NOISE_RE.findall(cleaned)
    if len(letters) < 6 or len(words) < 2 or len(noise) > len(letters):
        raise HTTPException(
            422,
            "Voice transcription could not be understood clearly. Please retry or edit the text.",
        )
    return cleaned


def transcribe_audio(audio_bytes: bytes, content_type: str, language: str = "bn-BD") -> dict[str, str]:
    mime = (content_type or "").split(";")[0].strip().lower()
    if mime not in ALLOWED_AUDIO_TYPES:
        raise HTTPException(415, "Unsupported audio format. Use WebM, Ogg, MP4, MP3, or WAV.")
    if not audio_bytes:
        raise HTTPException(422, "Audio recording is empty. Please record again or type your complaint.")
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Audio clip is too large (maximum 2 MB).")

    endpoint = os.environ.get("VOICE_TRANSCRIBE_URL", "").strip()
    if not endpoint:
        raise HTTPException(
            501,
            "Server-side audio transcription is not configured on this server. "
            "Use Chrome or Edge for built-in Bengali voice recognition, or type your complaint directly.",
        )

    req = urllib.request.Request(
        endpoint,
        data=audio_bytes,
        method="POST",
        headers={
            "Content-Type": mime,
            "X-Voice-Language": language,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise HTTPException(
            502, "Voice transcription service is temporarily unavailable. Please retry or type directly."
        ) from exc

    text = validate_transcript(str(payload.get("text", "")))
    return {"text": text, "language": language}
