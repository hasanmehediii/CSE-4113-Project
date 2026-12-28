"""Voice-note transcription with open-source Whisper (faster-whisper, MIT licence).

Runs fully offline on CPU after the model is downloaded once into weights/whisper.
Audio never leaves the DubsiBhai services. Supports Bangla ("bn") and English ("en").
"""

import io
import threading
from dataclasses import dataclass

from app.core.config import get_settings

LANGUAGES = ("bn", "en")


class AudioTooLong(ValueError):
    pass


class UnreadableAudio(ValueError):
    pass


@dataclass
class Transcript:
    text: str
    language: str
    duration_seconds: float


class SpeechToText:
    """Loads the Whisper model lazily so the service starts without it."""

    def __init__(self, model_name: str, download_root, max_seconds: int):
        self.model_name = model_name
        self.download_root = download_root
        self.max_seconds = max_seconds
        self._model = None
        self._lock = threading.Lock()

    def model(self):
        with self._lock:
            if self._model is None:
                from faster_whisper import WhisperModel

                self._model = WhisperModel(
                    self.model_name,
                    device="cpu",
                    compute_type="int8",
                    download_root=str(self.download_root),
                )
            return self._model

    def transcribe(self, audio: bytes, language: str | None = None) -> Transcript:
        if language is not None and language not in LANGUAGES:
            raise ValueError("Language must be bn or en")
        from av.error import FFmpegError

        try:
            segments, info = self.model().transcribe(
                io.BytesIO(audio),
                language=language,
                beam_size=5,
                vad_filter=True,
                condition_on_previous_text=False,
            )
        except (FFmpegError, IndexError) as error:  # Undecodable or empty audio stream.
            raise UnreadableAudio("The recording could not be read. Record it again.") from error
        if info.duration > self.max_seconds + 1:
            raise AudioTooLong(f"Voice notes can be at most {self.max_seconds} seconds long.")
        text = " ".join(segment.text.strip() for segment in segments).strip()
        return Transcript(
            text=text, language=info.language, duration_seconds=round(info.duration, 1)
        )


_engine: SpeechToText | None = None
_engine_lock = threading.Lock()


def get_engine() -> SpeechToText:
    global _engine
    with _engine_lock:  # Simultaneous first requests must not load the model twice.
        if _engine is None:
            settings = get_settings()
            _engine = SpeechToText(
                settings.whisper_model,
                settings.whisper_download_root,
                settings.voice_note_max_seconds,
            )
        return _engine
