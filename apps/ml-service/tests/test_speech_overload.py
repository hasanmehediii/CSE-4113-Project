"""Voice transcription under load: bounded slots, prompt 503s and streamed size limits."""

import asyncio
import threading
import time

import httpx
import pytest
from pydantic import ValidationError

from app.api import speech
from app.core.config import Settings
from app.main import app
from app.models import speech as speech_model
from app.models.speech import Transcript, get_engine

URL = "/speech/transcribe"


class SlowEngine:
    """Blocks inside transcribe until released and records how many calls overlap."""

    model_name = "slow"

    def __init__(self):
        self.release = threading.Event()
        self.lock = threading.Lock()
        self.active = self.peak = self.calls = 0
        self.error = None

    def transcribe(self, audio, language=None):
        with self.lock:
            self.calls += 1
            self.active += 1
            self.peak = max(self.peak, self.active)
        try:
            assert self.release.wait(10)
            if self.error:
                raise self.error
            return Transcript("ok", "en", 1.0)
        finally:
            with self.lock:
                self.active -= 1


@pytest.fixture
def engine(monkeypatch):
    slow = SlowEngine()
    app.dependency_overrides[get_engine] = lambda: slow
    monkeypatch.setattr(
        speech, "get_settings", lambda: Settings(_env_file=None, speech_admission_seconds=0.2)
    )
    yield slow
    slow.release.set()
    app.dependency_overrides.clear()


def run(scenario, slots=2):
    async def main():
        app.state.speech_slots = asyncio.Semaphore(slots)
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://ml") as client:
            return await scenario(client)

    return asyncio.run(main())


async def until(condition):
    async with asyncio.timeout(5):
        while not condition():
            await asyncio.sleep(0.01)


def test_burst_is_limited_and_overflow_is_rejected_quickly(engine):
    async def scenario(client):
        running = [asyncio.create_task(client.post(URL, content=b"audio")) for _ in range(2)]
        await until(lambda: engine.active == 2)
        started = time.perf_counter()
        rejected = await asyncio.gather(*(client.post(URL, content=b"audio") for _ in range(6)))
        elapsed = time.perf_counter() - started
        engine.release.set()
        return rejected, elapsed, await asyncio.gather(*running)

    rejected, elapsed, finished = run(scenario)
    assert [r.status_code for r in rejected] == [503] * 6
    assert all(r.headers["retry-after"] == "10" and "busy" in r.text for r in rejected)
    assert elapsed < 2
    assert [r.status_code for r in finished] == [200, 200]
    assert (engine.peak, engine.calls) == (2, 2)


def test_waiting_caller_gets_a_slot_that_frees_in_time(engine, monkeypatch):
    monkeypatch.setattr(
        speech, "get_settings", lambda: Settings(_env_file=None, speech_admission_seconds=5)
    )

    async def scenario(client):
        tasks = [asyncio.create_task(client.post(URL, content=b"audio")) for _ in range(3)]
        await until(lambda: engine.active == 1)
        engine.release.set()
        return await asyncio.gather(*tasks)

    assert [r.status_code for r in run(scenario, slots=1)] == [200] * 3
    assert engine.peak == 1


def test_slots_recover_after_every_kind_of_error(engine):
    engine.release.set()

    async def scenario(client):
        statuses = []
        for error in (RuntimeError("model crashed"), speech_model.UnreadableAudio("bad"), None):
            engine.error = error
            statuses.append((await client.post(URL, content=b"audio")).status_code)
        statuses.append((await client.post(URL, content=b"")).status_code)
        statuses.append((await client.post(URL, content=b"audio")).status_code)
        return statuses

    assert run(scenario, slots=1) == [503, 422, 200, 422, 200]


def test_oversized_stream_is_refused_before_it_is_fully_read(engine):
    engine.release.set()
    sent = []

    async def endless():
        for _ in range(100):
            sent.append(1)
            yield b"x" * (1024 * 1024)

    async def scenario(client):
        too_large = await client.post(URL, content=endless())
        return too_large, await client.post(URL, content=b"audio")

    too_large, following = run(scenario, slots=1)
    assert too_large.status_code == 413 and following.status_code == 200
    assert len(sent) == 11 and engine.calls == 1


def test_exactly_ten_megabytes_is_accepted(engine):
    engine.release.set()

    async def scenario(client):
        return await client.post(URL, content=b"x" * speech.MAX_AUDIO_BYTES)

    assert run(scenario).status_code == 200


def test_stalled_upload_gives_its_slot_back(engine, monkeypatch):
    engine.release.set()
    monkeypatch.setattr(speech, "BODY_TIMEOUT_SECONDS", 0.1)

    async def stalled():
        yield b"audio"
        await asyncio.sleep(30)

    async def scenario(client):
        slow = await client.post(URL, content=stalled())
        return slow.status_code, (await client.post(URL, content=b"audio")).status_code

    assert run(scenario, slots=1) == (408, 200)


def test_simultaneous_first_requests_share_one_engine(monkeypatch):
    created = []

    class SlowToBuild:
        def __init__(self, *args):
            time.sleep(0.05)
            created.append(self)

    monkeypatch.setattr(speech_model, "_engine", None)
    monkeypatch.setattr(speech_model, "SpeechToText", SlowToBuild)
    threads = [threading.Thread(target=get_engine) for _ in range(5)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert len(created) == 1


@pytest.mark.parametrize(
    "values", [{"speech_max_concurrency": 0}, {"speech_admission_seconds": -1}]
)
def test_limits_must_be_valid(values):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, **values)
