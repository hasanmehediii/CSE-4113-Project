"""Classification jobs: bounded retries, terminal failures and operator replay."""

import io
import logging
import sys
from http.client import IncompleteRead
from urllib.error import HTTPError

import pytest
import test_civic
from pydantic import ValidationError
from test_civic import account, create_report, sign_in

from app.core.config import Settings
from app.models.civic import Category, Complaint, ComplaintPrediction
from app.workers import classify_reports as worker
from app.workers.classify_reports import Prediction, classify_batch, replay_failed

DESCRIPTION = "Knee-deep water near the private clinic gate."


@pytest.fixture
def civic_env(tmp_path, monkeypatch):
    yield from test_civic.civic_env.__wrapped__(tmp_path, monkeypatch)


@pytest.fixture
def jobs(civic_env, monkeypatch):
    client, factory = civic_env
    sign_in(client, factory, account(factory, "classification-jobs"))
    monkeypatch.setattr(
        worker, "get_settings", lambda: Settings(_env_file=None, classification_max_attempts=3)
    )
    return client, factory


def prediction(category="open_manhole"):
    return Prediction(predicted_category=category, confidence=0.9, model_version="test-model")


def raises(error):
    def predictor(_):
        raise error

    return predictor


def http_error(status):
    return HTTPError("http://ml/classify", status, "error", {}, io.BytesIO(b"{}"))


def malformed(_):
    return Prediction.model_validate_json('{"predicted_category": "open_manhole"}')


def make_due(db, complaint_id):
    job = db.get(ComplaintPrediction, complaint_id)
    job.next_attempt_at = 0
    db.commit()
    return job


@pytest.mark.parametrize(
    "error",
    [TimeoutError("timed out"), http_error(503), http_error(404), IncompleteRead(b"")],
    ids=["timeout", "503", "404", "dropped-connection"],
)
def test_temporary_failure_then_success(jobs, error):
    client, factory = jobs
    target = create_report(client)
    with factory() as db:
        assert classify_batch(db, raises(error)) == 1
        job = make_due(db, target)
        assert (job.status, job.attempts, job.failure_reason) == ("pending", 1, None)
        assert classify_batch(db, lambda _: prediction()) == 1
        assert (job.status, job.predicted_category) == ("ready", "open_manhole")


@pytest.mark.parametrize(
    "predictor, reason",
    [
        (lambda _: prediction("volcano"), "unknown_category"),
        (malformed, "invalid_response"),
        (
            lambda _: Prediction(
                predicted_category="open_manhole", confidence=0.9, model_version="bad\x00version"
            ),
            "invalid_response",
        ),
        (lambda _: prediction("bad\x00category"), "invalid_response"),
        (raises(http_error(422)), "request_rejected"),
    ],
    ids=["unknown-category", "malformed", "nul-version", "nul-category", "rejected"],
)
def test_invalid_results_fail_at_once_and_keep_the_fallback(jobs, caplog, predictor, reason):
    client, factory = jobs
    target = create_report(client, description=DESCRIPTION)
    before = client.get(f"/api/v1/complaints/{target}").json()
    with factory() as db, caplog.at_level(logging.WARNING):
        assert classify_batch(db, predictor) == 1
        job = make_due(db, target)
        assert (job.status, job.attempts, job.failure_reason) == ("failed", 1, reason)
        assert job.predicted_category is None
        assert classify_batch(db, lambda _: pytest.fail("failed jobs must not run")) == 0
        assert db.get(Complaint, target).category_code == "road_flooding"
    assert target in caplog.text and reason in caplog.text
    assert DESCRIPTION not in caplog.text
    after = client.get(f"/api/v1/complaints/{target}").json()
    assert after["classification"] is None
    assert after["priority"] == before["priority"]
    assert after["priority_source"] == before["priority_source"]
    ranked = client.get("/api/v1/complaints?ranked=true").json()
    assert target in str(ranked)


def test_repeated_outages_stop_at_the_limit(jobs):
    client, factory = jobs
    target = create_report(client)
    with factory() as db:
        for attempt in range(1, 4):
            assert classify_batch(db, raises(OSError("down"))) == 1
            job = make_due(db, target)
            assert job.attempts == attempt
            assert job.status == ("failed" if attempt == 3 else "pending")
        assert job.failure_reason == "service_unavailable"
        assert classify_batch(db, raises(OSError("down"))) == 0


def test_failing_job_does_not_block_others_in_the_batch(jobs):
    client, factory = jobs
    bad = create_report(client, description=DESCRIPTION)
    good = create_report(client, latitude=23.80, longitude=90.41)
    with factory() as db:
        classify_batch(
            db, lambda text: prediction("volcano" if text == DESCRIPTION else "open_manhole")
        )
        assert db.get(ComplaintPrediction, bad).status == "failed"
        assert db.get(ComplaintPrediction, good).status == "ready"


def test_replay_after_a_fix_produces_one_valid_prediction(jobs):
    client, factory = jobs
    target = create_report(client)
    other = create_report(client, latitude=23.80, longitude=90.41)
    with factory() as db:
        classify_batch(db, lambda _: prediction("new_category"))
        db.add(Category(code="new_category", label="New", base_priority=80))
        db.commit()
        assert replay_failed(db, [target]) == 1
        job = db.get(ComplaintPrediction, target)
        assert (job.status, job.attempts, job.failure_reason) == ("pending", 0, None)
        assert db.get(ComplaintPrediction, other).status == "failed"
        assert classify_batch(db, lambda _: prediction("new_category")) == 1
        assert (job.status, job.predicted_category) == ("ready", "new_category")
        assert replay_failed(db) == 1  # Only the other failed job; ready results are untouched.
        assert job.status == "ready"
        assert db.query(ComplaintPrediction).filter_by(complaint_id=target).count() == 1


def test_operator_commands_list_and_replay_failed_jobs(jobs, monkeypatch, capsys):
    client, factory = jobs
    target = create_report(client, description=DESCRIPTION)
    monkeypatch.setattr(worker, "session_factory", lambda: factory)
    with factory() as db:
        classify_batch(db, malformed)

    def run(*args):
        monkeypatch.setattr(sys, "argv", ["classify_reports", *args])
        worker.main()
        return capsys.readouterr().out

    listed = run("--list-failed")
    assert target in listed and "invalid_response" in listed and DESCRIPTION not in listed
    assert "Queued 1 " in run("--replay", target)
    assert "0 failed" in run("--list-failed")
    assert "Queued 0 " in run("--replay")


def test_retry_limit_must_be_positive():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, classification_max_attempts=0)
