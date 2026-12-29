import json
import uuid
from typing import Annotated, Literal
from urllib.error import HTTPError, URLError
from urllib.request import Request as UpstreamRequest
from urllib.request import urlopen

from fastapi import APIRouter, Depends, HTTPException, Query, Request, UploadFile

from app.core.config import get_settings
from app.core.dependencies import Database, require_csrf, require_roles
from app.core.rate_limit import enforce
from app.models.user import User
from app.services.media_service import register_upload

router = APIRouter(prefix="/media", tags=["Images"], dependencies=[Depends(require_csrf)])
Member = Annotated[User, Depends(require_roles("citizen", "worker", "admin"))]
VOICE_NOTE_BYTES = 10 * 1024 * 1024
TRANSCRIPTION_UNAVAILABLE = "Voice-to-text is unavailable right now. Your recording is attached; type a short description instead."


def save(content: bytes, extension: str) -> tuple[str, str]:
    directory = get_settings().media_directory
    directory.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}.{extension}"
    (directory / name).write_bytes(content)
    return name, f"/media/{name}"


@router.post("", status_code=201)
def upload(file: UploadFile, user: Member, request: Request, db: Database):
    enforce(request, "image-upload", user.id, 20, 3600)
    content = file.file.read(5 * 1024 * 1024 + 1)
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(413, "Images must be at most 5 MB")
    if content.startswith(b"\xff\xd8\xff"):
        extension = "jpg"
    elif content.startswith(b"\x89PNG\r\n\x1a\n"):
        extension = "png"
    elif content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        extension = "webp"
    else:
        raise HTTPException(422, "Use a JPEG, PNG or WebP image")
    name, url = save(content, extension)
    register_upload(db, user.id, name, "image")
    return {"url": url}


def audio_extension(content: bytes) -> str | None:
    """Recognise the containers browsers record into (MediaRecorder) by their signatures."""
    if content.startswith(b"\x1a\x45\xdf\xa3"):
        return "webm"  # Chrome, Edge, Firefox (WebM/Matroska)
    if content.startswith(b"OggS"):
        return "ogg"
    if content[4:8] == b"ftyp":
        return "m4a"  # Safari and iOS (MP4 audio)
    if content[:4] == b"RIFF" and content[8:12] == b"WAVE":
        return "wav"
    return None


def transcribe(content: bytes, language: str | None) -> dict:
    query = f"?language={language}" if language else ""
    request = UpstreamRequest(
        get_settings().ml_service_url.rstrip("/") + "/speech/transcribe" + query,
        data=content,
        headers={"Content-Type": "application/octet-stream"},
        method="POST",
    )
    with urlopen(request, timeout=180) as response:
        return json.load(response)


@router.post("/voice", status_code=201)
def upload_voice_note(
    file: UploadFile,
    user: Member,
    request: Request,
    db: Database,
    language: Literal["bn", "en"] | None = Query(default=None),
):
    """Store a recorded voice note and transcribe it with the open-source Whisper model.

    The recording is kept even when transcription is unavailable, so the report can still be filed.
    """
    enforce(request, "voice-upload", user.id, 20, 3600)
    content = file.file.read(VOICE_NOTE_BYTES + 1)
    if len(content) > VOICE_NOTE_BYTES:
        raise HTTPException(413, "Voice notes must be at most 10 MB")
    extension = audio_extension(content)
    if not extension:
        raise HTTPException(422, "Record the voice note in the app (WebM, Ogg, MP4 or WAV audio)")
    result: dict[str, str | None] = {
        "url": None,
        "transcript": None,
        "language": language,
        "transcription_error": None,
    }
    try:
        answer = transcribe(content, language)
        result["transcript"] = str(answer.get("text") or "").strip()[:5000]
        result["language"] = answer.get("language") or language
    except HTTPError as error:
        try:
            detail = json.load(error).get("detail")
        except (ValueError, AttributeError):
            detail = None
        if error.code == 422 and isinstance(detail, str):
            raise HTTPException(422, detail) from None  # Unreadable or too long: record again.
        result["transcription_error"] = TRANSCRIPTION_UNAVAILABLE
    except (URLError, TimeoutError, OSError, ValueError, AttributeError):
        result["transcription_error"] = TRANSCRIPTION_UNAVAILABLE
    name, url = save(content, extension)
    register_upload(db, user.id, name, "voice_note")
    result["url"] = url
    return result
