from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool

from app.models.speech import AudioTooLong, SpeechToText, UnreadableAudio, get_engine

router = APIRouter(prefix="/speech", tags=["Speech to text"])
MAX_AUDIO_BYTES = 10 * 1024 * 1024
Engine = Annotated[SpeechToText, Depends(get_engine)]


@router.post("/transcribe")
async def transcribe(
    request: Request,
    engine: Engine,
    language: str | None = Query(default=None, pattern="^(bn|en)$"),
):
    """Transcribe a voice note sent as the raw request body (WebM, Ogg, MP4/M4A or WAV)."""
    audio = await request.body()
    if not audio:
        raise HTTPException(422, "Send the recording as the request body")
    if len(audio) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Voice notes must be at most 10 MB")
    try:
        result = await run_in_threadpool(engine.transcribe, audio, language)
    except (AudioTooLong, UnreadableAudio) as error:
        raise HTTPException(422, str(error)) from None
    except Exception as error:  # noqa: BLE001 - model download or load failures.
        raise HTTPException(503, f"Speech-to-text model unavailable: {error}") from None
    return {"text": result.text, "language": result.language,
            "duration_seconds": result.duration_seconds, "engine": f"whisper-{engine.model_name}"}
