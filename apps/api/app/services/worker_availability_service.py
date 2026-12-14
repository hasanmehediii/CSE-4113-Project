"""Track explicit worker availability transitions and evaluate daytime zero-coverage alerts."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.civic import (
    Assignment,
    Complaint,
    WorkerApplication,
    WorkerAvailability,
    now,
)
from app.models.user import User

DHAKA_TZ = ZoneInfo("Asia/Dhaka")
DAY_START_HOUR = 6
DAY_END_HOUR = 20


def record_availability(
    db: Session,
    user_id: str,
    available: bool,
    *,
    at: int | None = None,
) -> WorkerAvailability:
    """Persist explicit availability transitions without restarting an ongoing opt-out."""
    ts = now() if at is None else at
    row = db.scalar(
        select(WorkerAvailability)
        .where(WorkerAvailability.user_id == user_id)
        .with_for_update()
    )
    if row is None:
        row = WorkerAvailability(
            user_id=user_id,
            is_available=available,
            unavailable_since=None if available else ts,
            updated_at=ts,
        )
        db.add(row)
        return row
    if available:
        row.is_available = True
        row.unavailable_since = None
    else:
        # Preserve the start of an already-open unavailable interval on repeated opt-outs
        # or GPS refreshes while unavailable.
        if row.is_available or row.unavailable_since is None:
            row.unavailable_since = ts
        row.is_available = False
    row.updated_at = ts
    return row


def _active_unassigned_backlog(db: Session, current_ts: int, window_minutes: int) -> int:
    """Count distinct unassigned, actionable incidents created in the rolling window."""
    window_start = current_ts - window_minutes * 60
    active_assignment = select(Assignment.id).where(
        Assignment.complaint_id == Complaint.id,
        Assignment.status == "active",
    ).exists()
    return int(
        db.scalar(
            select(func.count())
            .select_from(Complaint)
            .where(
                Complaint.kind == "complaint",
                Complaint.incident_id.is_(None),
                Complaint.status.in_(("open", "disputed")),
                ~active_assignment,
                Complaint.created_at >= window_start,
                Complaint.created_at <= current_ts,
            )
        )
        or 0
    )


def evaluate_unavailable_alert(
    db: Session,
    *,
    at: int | None = None,
) -> dict[str, Any]:
    """Evaluate the mayor's daytime zero-coverage unavailability alert in Asia/Dhaka."""
    settings = get_settings()
    current_ts = now() if at is None else at
    demand_window_minutes = settings.high_demand_window_minutes
    demand_threshold = settings.high_demand_min_incidents
    min_unavailable_minutes = settings.worker_unavailable_min_minutes

    dhaka_now = datetime.fromtimestamp(current_ts, tz=UTC).astimezone(DHAKA_TZ)
    within_operating_hours = DAY_START_HOUR <= dhaka_now.hour < DAY_END_HOUR
    day_start_dt = dhaka_now.replace(hour=DAY_START_HOUR, minute=0, second=0, microsecond=0)
    day_start_ts = int(day_start_dt.astimezone(UTC).timestamp())

    backlog_count = _active_unassigned_backlog(db, current_ts, demand_window_minutes)
    high_demand = backlog_count >= demand_threshold

    roster = db.execute(
        select(User.id, User.name, WorkerAvailability)
        .join(WorkerApplication, WorkerApplication.user_id == User.id)
        .outerjoin(WorkerAvailability, WorkerAvailability.user_id == User.id)
        .where(
            User.is_active.is_(True),
            User.role == "worker",
            WorkerApplication.status == "approved",
        )
    ).all()

    approved_worker_count = len(roster)
    explicitly_unavailable = [
        (uid, name, avail)
        for uid, name, avail in roster
        if avail is not None and avail.is_available is False and avail.unavailable_since is not None
    ]
    explicitly_unavailable_count = len(explicitly_unavailable)
    all_workers_unavailable = (
        approved_worker_count > 0 and explicitly_unavailable_count == approved_worker_count
    )

    workers: list[dict[str, Any]] = []
    if not within_operating_hours:
        reason = "outside_hours"
    elif approved_worker_count == 0:
        reason = "no_approved_workers"
    elif not all_workers_unavailable:
        reason = "coverage_available"
    elif not high_demand:
        reason = "below_demand_threshold"
    else:
        for uid, name, avail in explicitly_unavailable:
            counted_from = max(day_start_ts, avail.unavailable_since)
            counted_minutes = max(0, (current_ts - counted_from) // 60)
            if counted_minutes >= min_unavailable_minutes:
                workers.append(
                    {
                        "user_id": uid,
                        "name": name,
                        "unavailable_since": avail.unavailable_since,
                        "counted_from": counted_from,
                        "counted_minutes": counted_minutes,
                    }
                )
        workers.sort(
            key=lambda item: (
                -item["counted_minutes"],
                item["unavailable_since"],
                item["name"].lower(),
                item["user_id"],
            )
        )
        reason = "alert_active" if workers else "below_duration_threshold"

    return {
        "alert_active": bool(workers),
        "reason": reason,
        "evaluated_at": current_ts,
        "timezone": "Asia/Dhaka",
        "window_start_hour": DAY_START_HOUR,
        "window_end_hour": DAY_END_HOUR,
        "within_operating_hours": within_operating_hours,
        "backlog_count": backlog_count,
        "demand_threshold": demand_threshold,
        "demand_window_minutes": demand_window_minutes,
        "min_unavailable_minutes": min_unavailable_minutes,
        "high_demand": high_demand,
        "approved_worker_count": approved_worker_count,
        "explicitly_unavailable_count": explicitly_unavailable_count,
        "all_workers_unavailable": all_workers_unavailable,
        "workers": workers,
    }
