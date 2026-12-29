import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool

from app.core.config import get_settings
from app.models.speech import AudioTooLong, SpeechToText, UnreadableAudio, get_engine

router = APIRouter(prefix="/speech", tags=["Speech to text"])
MAX_AUDIO_BYTES = 10 * 1024 * 1024
BODY_TIMEOUT_SECONDS = 30  # A stalled upload must not hold a transcription slot.
Engine = Annotated[SpeechToText, Depends(get_engine)]


async def read_audio(request: Request) -> bytes:
    """Read the recording in chunks and stop as soon as it exceeds the limit."""
    audio = bytearray()
    try:
        async with asyncio.timeout(BODY_TIMEOUT_SECONDS):
            async for chunk in request.stream():
                if len(audio) + len(chunk) > MAX_AUDIO_BYTES:
                    raise HTTPException(413, "Voice notes must be at most 10 MB")
                audio += chunk
    except TimeoutError:
        raise HTTPException(408, "The recording took too long to arrive") from None
    return bytes(audio)


async def discard_audio(request: Request) -> None:
    """Drain a refused upload without storing it.

    Closing the connection mid-upload can reset it before the caller reads the 503.
    """
    received = 0
    try:
        async with asyncio.timeout(BODY_TIMEOUT_SECONDS):
            async for chunk in request.stream():
                received += len(chunk)
                if received > MAX_AUDIO_BYTES:
                    return
    except TimeoutError:
        return


@asynccontextmanager
async def transcription_slot(request: Request) -> AsyncIterator[None]:
    """Hold one of the process's transcription slots, or answer 503 after a short wait."""
    slots: asyncio.Semaphore = request.app.state.speech_slots
    try:
        async with asyncio.timeout(get_settings().speech_admission_seconds):
            await slots.acquire()
    except TimeoutError:
        await discard_audio(request)
        raise HTTPException(
            503, "Speech-to-text is busy. Try again shortly.", headers={"Retry-After": "10"}
        ) from None
    try:
        yield
    finally:
        slots.release()


@router.post("/transcribe")
async def transcribe(
    request: Request,
    engine: Engine,
    language: str | None = Query(default=None, pattern="^(bn|en)$"),
):
    """Transcribe a voice note sent as the raw request body (WebM, Ogg, MP4/M4A or WAV)."""
    # Take the slot before reading, so waiting callers hold neither audio nor a worker thread.
    async with transcription_slot(request):
        audio = await read_audio(request)
        if not audio:
            raise HTTPException(422, "Send the recording as the request body")
        try:
            result = await run_in_threadpool(engine.transcribe, audio, language)
        except (AudioTooLong, UnreadableAudio) as error:
            raise HTTPException(422, str(error)) from None
        except Exception as error:  # noqa: BLE001 - model download or load failures.
            raise HTTPException(503, f"Speech-to-text model unavailable: {error}") from None
    return {
        "text": result.text,
        "language": result.language,
        "duration_seconds": result.duration_seconds,
        "engine": f"whisper-{engine.model_name}",
    }
