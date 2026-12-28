"""A busy ML service must not cost the citizen their recording (real HTTP 503, not a mock)."""

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from types import SimpleNamespace

import pytest
import test_civic
from test_civic import account, create_report, headers, sign_in

from app.api.v1 import media

RECORDING = b"\x1a\x45\xdf\xa3" + b"\x00" * (2 * 1024 * 1024)


@pytest.fixture
def civic_env(tmp_path, monkeypatch):
    yield from test_civic.civic_env.__wrapped__(tmp_path, monkeypatch)


@pytest.fixture
def busy_ml():
    class Busy(BaseHTTPRequestHandler):
        def do_POST(self):
            self.rfile.read(int(self.headers["Content-Length"]))
            body = json.dumps({"detail": "Speech-to-text is busy. Try again shortly."}).encode()
            self.send_response(503)
            self.send_header("Retry-After", "10")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Busy)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}"
    server.shutdown()
    server.server_close()


def test_recording_is_kept_and_reportable_when_transcription_is_overloaded(
    civic_env, busy_ml, monkeypatch, tmp_path
):
    client, factory = civic_env
    sign_in(client, factory, account(factory, "voice-overload"))
    settings = SimpleNamespace(ml_service_url=busy_ml, media_directory=tmp_path)
    monkeypatch.setattr(media, "get_settings", lambda: settings)
    response = client.post(
        "/api/v1/media/voice?language=bn",
        headers=headers(client),
        files={"file": ("note.webm", RECORDING, "audio/webm")},
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["transcript"] is None
    assert body["transcription_error"] == media.TRANSCRIPTION_UNAVAILABLE
    assert (tmp_path / body["url"].removeprefix("/media/")).read_bytes() == RECORDING
    report = create_report(client, description="", voice_note=body["url"])
    assert client.get(f"/api/v1/complaints/{report}").json()["voice_note"] == body["url"]
