import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.speech import AudioTooLong, SpeechToText, Transcript, UnreadableAudio, get_engine


class FakeEngine:
    model_name = "fake"

    def __init__(self, result=None, error=None):
        self.result, self.error, self.calls = result, error, []

    def transcribe(self, audio, language=None):
        self.calls.append((audio, language))
        if self.error:
            raise self.error
        return self.result


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def use(engine):
    app.dependency_overrides[get_engine] = lambda: engine
    return engine


def test_transcribes_the_raw_recording_with_the_requested_language(client):
    engine = use(FakeEngine(Transcript("রাস্তায় পানি জমে আছে", "bn", 4.2)))
    response = client.post("/speech/transcribe?language=bn", content=b"OggS-audio",
                           headers={"Content-Type": "audio/ogg"})
    assert response.status_code == 200
    assert response.json() == {"text": "রাস্তায় পানি জমে আছে", "language": "bn",
                               "duration_seconds": 4.2, "engine": "whisper-fake"}
    assert engine.calls == [(b"OggS-audio", "bn")]


@pytest.mark.parametrize("query, body, status", [
    ("", b"", 422),                    # no recording
    ("?language=fr", b"audio", 422),   # only Bangla and English
    ("", b"x" * (10 * 1024 * 1024 + 1), 413),
], ids=["empty", "unsupported-language", "too-large"])
def test_rejects_invalid_requests_before_transcribing(client, query, body, status):
    engine = use(FakeEngine(Transcript("unused", "en", 1)))
    assert client.post("/speech/transcribe" + query, content=body).status_code == status
    assert engine.calls == []


@pytest.mark.parametrize("error, status", [
    (UnreadableAudio("The recording could not be read. Record it again."), 422),
    (AudioTooLong("Voice notes can be at most 120 seconds long."), 422),
    (RuntimeError("model download failed"), 503),
], ids=["unreadable", "too-long", "model-unavailable"])
def test_engine_failures_become_clear_http_errors(client, error, status):
    use(FakeEngine(error=error))
    response = client.post("/speech/transcribe", content=b"audio")
    assert response.status_code == status
    assert str(error) in response.json()["detail"]


class Segment:
    def __init__(self, text):
        self.text = text


class Info:
    def __init__(self, duration, language="en"):
        self.duration, self.language = duration, language


class FakeWhisper:
    def __init__(self, duration):
        self.duration = duration

    def transcribe(self, audio, **options):
        self.options = options
        return iter([Segment(" Water is "), Segment("standing on the road. ")]), Info(self.duration)


def test_engine_joins_segments_and_enforces_the_length_limit(tmp_path):
    engine = SpeechToText("small", tmp_path, max_seconds=120)
    engine._model = FakeWhisper(9.04)
    result = engine.transcribe(b"audio", "en")
    assert result == Transcript("Water is standing on the road.", "en", 9.0)
    assert engine._model.options["language"] == "en"
    engine._model = FakeWhisper(150)
    with pytest.raises(AudioTooLong):
        engine.transcribe(b"audio")


def test_engine_reports_undecodable_audio(tmp_path):
    from av.error import InvalidDataError

    class Broken:
        def transcribe(self, audio, **options):
            raise InvalidDataError(1094995529, "Invalid data found when processing input")

    engine = SpeechToText("small", tmp_path, max_seconds=120)
    engine._model = Broken()
    with pytest.raises(UnreadableAudio):
        engine.transcribe(b"not audio")
