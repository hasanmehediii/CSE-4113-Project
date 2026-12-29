"""Use the existing ML service; category urgency remains an explicit policy.

Temporary failures retry with exponential backoff up to a limit; invalid results fail
at once. Failed jobs stay visible and wait for an operator replay. Model output never
overwrites the citizen's selected category or changes complaint truth/status.
"""

import argparse
import json
import logging
import time
from http.client import HTTPException
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select, update

from app.core.config import get_settings
from app.db.session import session_factory
from app.models.civic import Category, Complaint, ComplaintPrediction, now

logger = logging.getLogger(__name__)
# The ML service refused this exact text; sending it again gives the same answer.
REJECTED_STATUSES = {400, 413, 422}


class InvalidResult(Exception):
    """The classifier answered, but this job cannot succeed without an operator fix."""

    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


class Prediction(BaseModel):
    # PostgreSQL rejects NUL bytes in text fields and would roll back the entire batch.
    predicted_category: str = Field(max_length=40, pattern=r"^[^\x00]*$")
    confidence: float = Field(ge=0, le=1, allow_inf_nan=False)
    model_version: str = Field(min_length=1, max_length=100, pattern=r"^[^\x00]+$")


def predict(text):
    request = Request(
        get_settings().ml_service_url.rstrip("/") + "/classify",
        data=json.dumps({"text": text}).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urlopen(request, timeout=5) as response:
        return Prediction.model_validate_json(response.read(32768))


def classify(db, text, predictor):
    """Return a usable prediction, or raise InvalidResult when retrying cannot help."""
    try:
        result = predictor(text)
    except ValidationError:
        raise InvalidResult("invalid_response") from None
    except HTTPError as error:
        if error.code in REJECTED_STATUSES:
            raise InvalidResult("request_rejected") from None
        raise
    if not db.get(Category, result.predicted_category):
        raise InvalidResult("unknown_category")
    return result


def fail(job, reason):
    job.status, job.failure_reason = "failed", reason
    logger.error(
        "Classification failed for complaint %s after %s attempt(s): %s; replay it after a fix",
        job.complaint_id,
        job.attempts,
        reason,
    )


def classify_batch(db, predictor=predict):
    max_attempts = get_settings().classification_max_attempts
    jobs = db.scalars(
        select(ComplaintPrediction)
        .where(
            ComplaintPrediction.status == "pending", ComplaintPrediction.next_attempt_at <= now()
        )
        .order_by(ComplaintPrediction.next_attempt_at)
        .limit(5)
        .with_for_update(skip_locked=True)
    ).all()
    for job in jobs:
        job.attempts += 1
        row = db.get(Complaint, job.complaint_id)
        try:
            result = classify(db, row.description, predictor)
        except InvalidResult as error:
            fail(job, error.reason)
        except (OSError, HTTPException, ValueError):
            if job.attempts >= max_attempts:
                fail(job, "service_unavailable")
                continue
            job.next_attempt_at = now() + min(3600, 5 * 2 ** min(job.attempts, 10))
            logger.warning(
                "Classification unavailable for complaint %s; retaining category fallback", row.id
            )
        else:
            job.predicted_category, job.confidence, job.model_version = (
                result.predicted_category,
                result.confidence,
                result.model_version,
            )
            job.status, job.classified_at = "ready", now()
    db.commit()
    return len(jobs)


def failed_jobs(db):
    return db.scalars(
        select(ComplaintPrediction)
        .where(ComplaintPrediction.status == "failed")
        .order_by(ComplaintPrediction.complaint_id)
    ).all()


def replay_failed(db, complaint_ids=()):
    """Queue failed jobs again with a fresh retry budget; pending and ready jobs are untouched."""
    statement = update(ComplaintPrediction).where(ComplaintPrediction.status == "failed")
    if complaint_ids:
        statement = statement.where(ComplaintPrediction.complaint_id.in_(complaint_ids))
    count = db.execute(
        statement.values(status="pending", attempts=0, next_attempt_at=now(), failure_reason=None)
    ).rowcount
    db.commit()
    return count


def main():
    parser = argparse.ArgumentParser()
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--once", action="store_true", help="process one batch and exit")
    action.add_argument("--list-failed", action="store_true", help="show failed jobs and exit")
    action.add_argument(
        "--replay",
        nargs="*",
        metavar="COMPLAINT_ID",
        help="queue failed jobs again (all of them when no ID is given) and exit",
    )
    args = parser.parse_args()
    if args.list_failed:
        with session_factory()() as db:
            jobs = failed_jobs(db)
            for job in jobs:
                print(f"{job.complaint_id}  {job.failure_reason}  attempts={job.attempts}")
            print(f"{len(jobs)} failed classification jobs")
        return
    if args.replay is not None:
        with session_factory()() as db:
            print(f"Queued {replay_failed(db, args.replay)} failed classification jobs")
        return
    while True:
        try:
            with session_factory()() as db:
                count = classify_batch(db)
            if args.once:
                print(f"Processed {count} classification jobs")
                return
        except Exception:
            if args.once:
                raise
            logger.exception("Classification worker failed; retrying")
        time.sleep(5)


if __name__ == "__main__":
    main()
