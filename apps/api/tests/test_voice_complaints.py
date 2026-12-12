"""Voice notes are transcribed by the ML service; report photos must come from the in-app camera."""
import io
import json
from urllib.error import HTTPError, URLError

import pytest
import test_civic
from test_civic import account, create_report, headers, payload, sign_in

from app.api.v1 import media

WEBM = b"\x1a\x45\xdf\xa3" + b"\x00" * 64
MP4 = b"\x00\x00\x00\x20ftypM4A " + b"\x00" * 64


@pytest.fixture
def civic_env(tmp_path, monkeypatch):
    yield from test_civic.civic_env.__wrapped__(tmp_path, monkeypatch)


@pytest.fixture
def citizen(civic_env):
    client, factory = civic_env
    sign_in(client, factory, account(factory, "voice-citizen"))
    return client


def upload(client, content, name="note.webm", language="bn"):
    return client.post(f"/api/v1/media/voice?language={language}", headers=headers(client),
                       files={"file": (name, content, "audio/webm")})


def test_voice_note_is_stored_transcribed_and_attached_to_a_report(citizen, monkeypatch, tmp_path):
    calls = []

    def fake_transcribe(content, language):
        calls.append((content, language))
        return {"text": " রাস্তায় হাঁটু পানি জমে আছে ", "language": "bn"}

    monkeypatch.setattr(media, "transcribe", fake_transcribe)
    response = upload(citizen, WEBM)
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["transcript"] == "রাস্তায় হাঁটু পানি জমে আছে" and body["language"] == "bn"
    assert body["transcription_error"] is None
    assert body["url"].startswith("/media/") and body["url"].endswith(".webm")
    assert (tmp_path / body["url"].removeprefix("/media/")).read_bytes() == WEBM
    assert calls == [(WEBM, "bn")]
    report = create_report(citizen, description=body["transcript"], voice_note=body["url"])
    saved = citizen.get(f"/api/v1/complaints/{report}").json()
    assert saved["voice_note"] == body["url"] and saved["description"] == body["transcript"]


def test_safari_recordings_are_accepted_and_kept_when_transcription_is_down(citizen, monkeypatch):
    def unreachable(content, language):
        raise URLError("connection refused")

    monkeypatch.setattr(media, "transcribe", unreachable)
    response = upload(citizen, MP4, "note.m4a", "en")
    assert response.status_code == 201
    body = response.json()
    assert body["url"].endswith(".m4a") and body["transcript"] is None
    assert body["transcription_error"] == media.TRANSCRIPTION_UNAVAILABLE
    # The user did not type anything: the recording alone is enough to file the report.
    report = create_report(citizen, description="", voice_note=body["url"])
    assert citizen.get(f"/api/v1/complaints/{report}").json()["description"] == "Voice note attached."


def test_unreadable_or_too_long_recordings_must_be_recorded_again(citizen, monkeypatch, tmp_path):
    def rejected(content, language):
        detail = json.dumps({"detail": "Voice notes can be at most 120 seconds long."}).encode()
        raise HTTPError("http://ml/speech/transcribe", 422, "Unprocessable", {}, io.BytesIO(detail))

    monkeypatch.setattr(media, "transcribe", rejected)
    response = upload(citizen, WEBM)
    assert response.status_code == 422
    assert response.json()["detail"] == "Voice notes can be at most 120 seconds long."
    assert not list(tmp_path.iterdir())  # Nothing is kept for a rejected recording.


def test_voice_upload_rejects_non_audio_oversized_files_and_anonymous_users(civic_env, monkeypatch):
    client, factory = civic_env
    monkeypatch.setattr(media, "transcribe", lambda content, language: pytest.fail("not audio"))
    assert client.post("/api/v1/media/voice", headers=headers(client),
                       files={"file": ("a.webm", WEBM, "audio/webm")}).status_code == 401
    sign_in(client, factory, account(factory, "voice-uploader"))
    assert upload(client, b"<svg></svg>", "a.svg").status_code == 422
    assert upload(client, b"\x1a\x45\xdf\xa3" + b"\x00" * (10 * 1024 * 1024)).status_code == 413
    assert upload(client, WEBM, language="fr").status_code == 422


@pytest.mark.parametrize("overrides, message", [
    ({"images": ["https://example.com/old-photo.jpg"]}, "in-app camera"),
    ({"images": ["/media/../../etc/passwd"]}, "in-app camera"),
    ({"voice_note": "https://example.com/note.webm"}, "Record the voice note in the app"),
    ({"voice_note": "/media/11111111111111111111111111111111.jpg"}, "Record the voice note in the app"),
    ({"description": "short"}, "at least 10 characters or attach a voice note"),
    ({"description": ""}, "at least 10 characters or attach a voice note"),
], ids=["image-link", "path-traversal", "voice-link", "voice-not-audio", "short", "empty"])
def test_reports_reject_linked_photos_foreign_voice_notes_and_missing_descriptions(citizen, overrides, message):
    response = citizen.post("/api/v1/complaints", headers=headers(citizen), json=payload(**overrides))
    assert response.status_code == 422
    assert message in json.dumps(response.json())


def test_camera_photo_uploads_are_accepted_on_reports(citizen):
    photo = citizen.post("/api/v1/media", headers=headers(citizen),
                         files={"file": ("camera.jpg", b"\xff\xd8\xff\xe0JPEG", "image/jpeg")})
    assert photo.status_code == 201
    report = create_report(citizen, images=[photo.json()["url"]])
    assert citizen.get(f"/api/v1/complaints/{report}").json()["images"] == [photo.json()["url"]]
