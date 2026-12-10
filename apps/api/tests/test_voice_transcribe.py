import io

import pytest

from app.services import voice_service
from tests import test_civic


@pytest.fixture()
def voice_env(tmp_path, monkeypatch):
    yield from test_civic.civic_env.__wrapped__(tmp_path, monkeypatch)


def test_voice_transcribe_validation_and_fallback(voice_env, monkeypatch):
    client, factory = voice_env
    citizen = test_civic.account(factory, "voice-citizen")

    # Unauthenticated request rejected.
    res = client.post(
        "/api/v1/complaints/transcribe",
        files={"audio": ("clip.webm", io.BytesIO(b"1234"), "audio/webm")},
    )
    assert res.status_code == 403  # CSRF first without session/origin

    test_civic.sign_in(client, factory, citizen)
    hdrs = test_civic.headers(client)

    # Unsupported MIME rejected.
    bad_mime = client.post(
        "/api/v1/complaints/transcribe",
        headers=hdrs,
        files={"audio": ("clip.txt", io.BytesIO(b"hello"), "text/plain")},
    )
    assert bad_mime.status_code == 415

    # Empty audio rejected.
    empty = client.post(
        "/api/v1/complaints/transcribe",
        headers=hdrs,
        files={"audio": ("clip.webm", io.BytesIO(b""), "audio/webm")},
    )
    assert empty.status_code == 422

    # Unconfigured server STT returns clear 501 fallback.
    monkeypatch.delenv("VOICE_TRANSCRIBE_URL", raising=False)
    unconfigured = client.post(
        "/api/v1/complaints/transcribe",
        headers=hdrs,
        files={"audio": ("clip.webm", io.BytesIO(b"RIFFdemo"), "audio/webm")},
    )
    assert unconfigured.status_code == 501
    assert "Chrome or Edge" in unconfigured.json()["detail"]

    # Transcript quality validator rejects empty/noise and accepts valid Bengali text.
    valid = voice_service.validate_transcript("মিরপুর ১০ নম্বরে ড্রেন বন্ধ হয়ে পানি জমেছে।")
    assert "মিরপুর" in valid
    with pytest.raises(Exception) as exc:
        voice_service.validate_transcript("??? !!!")
    assert exc.value.status_code == 422
