from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import update

from app.api.v1 import community as community_api
from app.models.civic import Complaint, WorkerAvailability, WorkerLocation
from app.services import worker_availability_service as avail_service
from tests import test_civic

DHAKA = ZoneInfo("Asia/Dhaka")


def dhaka_ts(year: int, month: int, day: int, hour: int, minute: int = 0) -> int:
    return int(datetime(year, month, day, hour, minute, tzinfo=DHAKA).astimezone(UTC).timestamp())


@pytest.fixture()
def avail_env(tmp_path, monkeypatch):
    yield from test_civic.civic_env.__wrapped__(tmp_path, monkeypatch)


def _set_clock(monkeypatch, ts: int):
    monkeypatch.setattr(community_api, "now", lambda: ts)
    monkeypatch.setattr(avail_service, "now", lambda: ts)


def _create_incidents(
    factory, author_id: str, count: int, created_at: int, *, grouped: bool = False
):
    with factory() as db:
        root_id = None
        for idx in range(count):
            row = Complaint(
                author_id=author_id,
                incident_id=root_id if (grouped and root_id) else None,
                category_code="blocked_drain",
                kind="complaint",
                title=f"Incident {idx}",
                description="Standing water on the street after rain.",
                address="Dhanmondi 12",
                latitude=23.751,
                longitude=90.375,
                status="open",
                created_at=created_at,
                updated_at=created_at,
            )
            db.add(row)
            db.flush()
            if root_id is None:
                root_id = row.id
        db.commit()


def test_role_checks_and_empty_roster(avail_env, monkeypatch):
    client, factory = avail_env
    citizen = test_civic.account(factory, "wa-cit")
    mayor = test_civic.account(factory, "wa-mayor", "admin")
    _set_clock(monkeypatch, dhaka_ts(2026, 12, 14, 10, 0))

    assert client.get("/api/v1/admin/worker-availability-alert").status_code == 401

    test_civic.sign_in(client, factory, citizen)
    assert client.get("/api/v1/admin/worker-availability-alert").status_code == 403

    # Empty approved worker roster is treated separately.
    test_civic.sign_in(client, factory, mayor)
    res = client.get("/api/v1/admin/worker-availability-alert")
    assert res.status_code == 200
    body = res.json()
    assert body["alert_active"] is False
    assert body["reason"] == "no_approved_workers"
    assert body["approved_worker_count"] == 0

    # Approved worker also cannot read the admin alert.
    worker = test_civic.account(factory, "wa-worker", "worker")
    test_civic.sign_in(client, factory, worker)
    assert client.get("/api/v1/admin/worker-availability-alert").status_code == 403


def test_daytime_boundaries_0815_0845_overnight_and_reset(avail_env, monkeypatch):
    client, factory = avail_env
    citizen = test_civic.account(factory, "wa-cit2")
    mayor = test_civic.account(factory, "wa-mayor2", "admin")
    worker_a = test_civic.account(factory, "wa-a", "worker")
    worker_b = test_civic.account(factory, "wa-b", "worker")

    # Worker A opts out at 08:15 without any WorkerLocation row.
    _set_clock(monkeypatch, dhaka_ts(2026, 12, 14, 8, 15))
    test_civic.sign_in(client, factory, worker_a)
    assert (
        client.patch(
            "/api/v1/workers/availability",
            headers=test_civic.headers(client),
            json={"available": False},
        ).status_code
        == 200
    )

    # Repeated unavailable updates & GPS refresh while unavailable at 08:30 must NOT restart A's timer.
    _set_clock(monkeypatch, dhaka_ts(2026, 12, 14, 8, 30))
    assert (
        client.patch(
            "/api/v1/workers/availability",
            headers=test_civic.headers(client),
            json={"available": False},
        ).status_code
        == 200
    )
    assert (
        client.put(
            "/api/v1/workers/location",
            headers=test_civic.headers(client),
            json={"latitude": 23.751, "longitude": 90.375, "available": False},
        ).status_code
        == 200
    )
    with factory() as db:
        assert db.get(WorkerAvailability, worker_a).unavailable_since == dhaka_ts(
            2026, 12, 14, 8, 15
        )

    # Worker B opts out at 08:45.
    _set_clock(monkeypatch, dhaka_ts(2026, 12, 14, 8, 45))
    test_civic.sign_in(client, factory, worker_b)
    assert (
        client.patch(
            "/api/v1/workers/availability",
            headers=test_civic.headers(client),
            json={"available": False},
        ).status_code
        == 200
    )

    # Create 3 distinct unassigned incidents at 09:00 (meets default high_demand_min_incidents=3).
    _create_incidents(factory, citizen, 3, dhaka_ts(2026, 12, 14, 9, 0))

    test_civic.sign_in(client, factory, mayor)

    # At 09:14 -> A is at 59 min (absent), B is at 29 min (absent).
    _set_clock(monkeypatch, dhaka_ts(2026, 12, 14, 9, 14))
    res = client.get("/api/v1/admin/worker-availability-alert").json()
    assert res["alert_active"] is False
    assert res["reason"] == "below_duration_threshold"
    assert res["workers"] == []

    # At 09:15 -> A is at 60 min (listed), B is at 30 min (still absent).
    _set_clock(monkeypatch, dhaka_ts(2026, 12, 14, 9, 15))
    res = client.get("/api/v1/admin/worker-availability-alert").json()
    assert res["alert_active"] is True
    assert [(w["user_id"], w["counted_minutes"]) for w in res["workers"]] == [(worker_a, 60)]

    # At 09:45 -> A is at 90 min, B is at 60 min (sorted longest first).
    _set_clock(monkeypatch, dhaka_ts(2026, 12, 14, 9, 45))
    res = client.get("/api/v1/admin/worker-availability-alert").json()
    assert res["alert_active"] is True
    assert [(w["user_id"], w["counted_minutes"]) for w in res["workers"]] == [
        (worker_a, 90),
        (worker_b, 60),
    ]

    # Switching Worker B back to available clears the alert and resets B's timer.
    test_civic.sign_in(client, factory, worker_b)
    assert (
        client.put(
            "/api/v1/workers/location",
            headers=test_civic.headers(client),
            json={"latitude": 23.751, "longitude": 90.375, "available": True},
        ).status_code
        == 200
    )
    test_civic.sign_in(client, factory, mayor)
    cleared = client.get("/api/v1/admin/worker-availability-alert").json()
    assert cleared["alert_active"] is False
    assert cleared["reason"] == "coverage_available"

    # At 20:00 Dhaka (end of operating window) -> no alert even if everyone is unavailable.
    test_civic.sign_in(client, factory, worker_b)
    _set_clock(monkeypatch, dhaka_ts(2026, 12, 14, 18, 0))
    assert (
        client.patch(
            "/api/v1/workers/availability",
            headers=test_civic.headers(client),
            json={"available": False},
        ).status_code
        == 200
    )
    _create_incidents(factory, citizen, 3, dhaka_ts(2026, 12, 14, 19, 30))
    test_civic.sign_in(client, factory, mayor)
    _set_clock(monkeypatch, dhaka_ts(2026, 12, 14, 20, 0))
    at_20 = client.get("/api/v1/admin/worker-availability-alert").json()
    assert at_20["alert_active"] is False
    assert at_20["reason"] == "outside_hours"

    # Next day: overnight opt-out does NOT carry overnight minutes.
    # At 05:59 -> outside hours; at 06:59 -> 59 min (absent); at 07:00 -> 60 min (qualifies!).
    _create_incidents(factory, citizen, 3, dhaka_ts(2026, 12, 15, 6, 10))
    _set_clock(monkeypatch, dhaka_ts(2026, 12, 15, 5, 59))
    assert client.get("/api/v1/admin/worker-availability-alert").json()["reason"] == "outside_hours"

    _set_clock(monkeypatch, dhaka_ts(2026, 12, 15, 6, 59))
    at_0659 = client.get("/api/v1/admin/worker-availability-alert").json()
    assert at_0659["alert_active"] is False
    assert at_0659["reason"] == "below_duration_threshold"

    _set_clock(monkeypatch, dhaka_ts(2026, 12, 15, 7, 0))
    at_0700 = client.get("/api/v1/admin/worker-availability-alert").json()
    assert at_0700["alert_active"] is True
    assert {w["user_id"] for w in at_0700["workers"]} == {worker_a, worker_b}
    assert all(w["counted_minutes"] == 60 for w in at_0700["workers"])


def test_demand_threshold_grouped_reports_and_stale_gps(avail_env, monkeypatch):
    client, factory = avail_env
    citizen = test_civic.account(factory, "wa-cit3")
    mayor = test_civic.account(factory, "wa-mayor3", "admin")
    worker_a = test_civic.account(factory, "wa-stale-a", "worker")
    worker_b = test_civic.account(factory, "wa-stale-b", "worker")

    # Worker A opts out at 08:00; Worker B shares GPS at 08:00 (available=True) and lets GPS go stale.
    _set_clock(monkeypatch, dhaka_ts(2026, 12, 14, 8, 0))
    test_civic.sign_in(client, factory, worker_a)
    assert (
        client.patch(
            "/api/v1/workers/availability",
            headers=test_civic.headers(client),
            json={"available": False},
        ).status_code
        == 200
    )
    test_civic.sign_in(client, factory, worker_b)
    assert (
        client.put(
            "/api/v1/workers/location",
            headers=test_civic.headers(client),
            json={"latitude": 23.751, "longitude": 90.375, "available": True},
        ).status_code
        == 200
    )

    # At 10:00 (B's GPS is 2 hours stale, > 15 min), 3 distinct incidents exist:
    # Stale GPS alone does NOT count as explicit unavailability!
    _create_incidents(factory, citizen, 3, dhaka_ts(2026, 12, 14, 9, 30))
    _set_clock(monkeypatch, dhaka_ts(2026, 12, 14, 10, 0))
    test_civic.sign_in(client, factory, mayor)
    stale_check = client.get("/api/v1/admin/worker-availability-alert").json()
    assert stale_check["alert_active"] is False
    assert stale_check["reason"] == "coverage_available"

    # Now make Worker B explicitly unavailable at 08:00, and test grouped reports vs threshold.
    with factory() as db:
        db.execute(
            update(WorkerLocation).where(WorkerLocation.user_id == worker_b).values(available=False)
        )
        db.execute(
            update(WorkerAvailability)
            .where(WorkerAvailability.user_id == worker_b)
            .values(is_available=False, unavailable_since=dhaka_ts(2026, 12, 14, 8, 0))
        )
        # Clear previous incidents; add 5 grouped reports (1 incident) + 1 separate incident = 2 total (< 3).
        db.query(Complaint).delete()
        db.commit()

    _create_incidents(factory, citizen, 5, dhaka_ts(2026, 12, 14, 9, 30), grouped=True)
    _create_incidents(factory, citizen, 1, dhaka_ts(2026, 12, 14, 9, 35), grouped=False)

    below = client.get("/api/v1/admin/worker-availability-alert").json()
    assert below["backlog_count"] == 2
    assert below["high_demand"] is False
    assert below["alert_active"] is False
    assert below["reason"] == "below_demand_threshold"

    # Adding 1 more distinct incident hits threshold (3) -> alert activates.
    _create_incidents(factory, citizen, 1, dhaka_ts(2026, 12, 14, 9, 40), grouped=False)
    at_threshold = client.get("/api/v1/admin/worker-availability-alert").json()
    assert at_threshold["backlog_count"] == 3
    assert at_threshold["high_demand"] is True
    assert at_threshold["alert_active"] is True
    assert len(at_threshold["workers"]) == 2
