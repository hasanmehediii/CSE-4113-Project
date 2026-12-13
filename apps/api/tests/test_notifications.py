import pytest
from sqlalchemy import func, select

from app.core.config import get_settings
from app.core.security import digest
from app.models.civic import Notification, now
from app.models.user import AuthSession
from tests import test_civic


@pytest.fixture()
def notif_env(tmp_path, monkeypatch):
    yield from test_civic.civic_env.__wrapped__(tmp_path, monkeypatch)


def _submit(client, factory, user_id, *, title, incident_id=None, separate=False):
    test_civic.sign_in(client, factory, user_id)
    payload = {
        "title": title,
        "description": "Standing water is blocking pedestrians and rickshaws on the road.",
        "address": "Dhanmondi Road 12",
        "category_code": "blocked_drain",
        "latitude": 23.7512,
        "longitude": 90.3754,
    }
    if incident_id:
        payload["incident_id"] = incident_id
    if separate:
        payload["separate_incident"] = True
    response = client.post("/api/v1/complaints", headers=test_civic.headers(client), json=payload)
    assert response.status_code == 201
    return response.json()


def test_assignment_reassignment_completion_and_deduplicated_reporters(notif_env):
    client, factory = notif_env
    citizen1 = test_civic.account(factory, "notif-c1")
    citizen2 = test_civic.account(factory, "notif-c2")
    unrelated = test_civic.account(factory, "notif-unrelated")
    mayor = test_civic.account(factory, "notif-mayor", "admin")
    worker_a = test_civic.account(factory, "notif-wa", "worker")
    worker_b = test_civic.account(factory, "notif-wb", "worker")

    # Unauthenticated access is rejected.
    assert client.get("/api/v1/notifications").status_code == 401

    # Citizen 1 submits two reports into the same incident; citizen 2 submits one grouped report.
    root = _submit(client, factory, citizen1, title="Blocked drain near Dhanmondi 12", separate=True)
    _submit(client, factory, citizen1, title="Second report by same citizen", incident_id=root["id"])
    _submit(client, factory, citizen2, title="Corroborating witness report", incident_id=root["id"])
    cid = root["id"]

    # Step 1: Mayor assigns to worker A -> only worker A receives `assigned`.
    test_civic.sign_in(client, factory, mayor)
    assert (
        client.post(
            f"/api/v1/admin/complaints/{cid}/assign",
            headers=test_civic.headers(client),
            json={"worker_id": worker_a},
        ).status_code
        == 201
    )

    test_civic.sign_in(client, factory, worker_a)
    inbox_a = client.get("/api/v1/notifications").json()
    assert inbox_a["unread_count"] == 1
    assert inbox_a["total"] == 1
    assert inbox_a["limit"] == 20 and inbox_a["offset"] == 0
    assert [(i["event_kind"], i["complaint_id"], i["read_at"]) for i in inbox_a["items"]] == [
        ("assigned", cid, None)
    ]

    # Step 2: Rejected reassignment (same worker) produces zero notifications.
    test_civic.sign_in(client, factory, mayor)
    assert (
        client.post(
            f"/api/v1/admin/complaints/{cid}/assign",
            headers=test_civic.headers(client),
            json={"worker_id": worker_a, "reassign": True},
        ).status_code
        == 409
    )
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(Notification)) == 1

    # Step 3: Reassign from worker A to worker B -> B gets `reassigned_to`, A gets `reassigned_away`.
    assert (
        client.post(
            f"/api/v1/admin/complaints/{cid}/assign",
            headers=test_civic.headers(client),
            json={"worker_id": worker_b, "reassign": True},
        ).status_code
        == 201
    )

    test_civic.sign_in(client, factory, worker_a)
    inbox_a = client.get("/api/v1/notifications?limit=1&offset=0").json()
    assert inbox_a["unread_count"] == 2
    assert inbox_a["total"] == 2
    assert len(inbox_a["items"]) == 1
    assert inbox_a["items"][0]["event_kind"] == "reassigned_away"
    page2_a = client.get("/api/v1/notifications?limit=1&offset=1").json()
    assert page2_a["unread_count"] == 2  # Account-wide unread count across pages
    assert page2_a["items"][0]["event_kind"] == "assigned"

    test_civic.sign_in(client, factory, worker_b)
    inbox_b = client.get("/api/v1/notifications").json()
    assert inbox_b["unread_count"] == 1
    assert [(i["event_kind"], i["complaint_id"]) for i in inbox_b["items"]] == [
        ("reassigned_to", cid)
    ]

    # Step 4: Rejected completion by outgoing worker A produces zero notifications.
    test_civic.sign_in(client, factory, worker_a)
    assert (
        client.post(
            f"/api/v1/complaints/{cid}/resolutions",
            headers=test_civic.headers(client),
            json={"comment": "Not assigned anymore"},
        ).status_code
        == 403
    )
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(Notification)) == 3

    # Step 5: Worker B submits completion -> citizen 1 (2 reports) gets ONE notification; citizen 2 gets ONE.
    test_civic.sign_in(client, factory, worker_b)
    assert (
        client.post(
            f"/api/v1/complaints/{cid}/resolutions",
            headers=test_civic.headers(client),
            json={"comment": "Cleared the blocked drain and verified flow."},
        ).status_code
        == 201
    )

    for reporter_id in (citizen1, citizen2):
        test_civic.sign_in(client, factory, reporter_id)
        inbox = client.get("/api/v1/notifications").json()
        assert inbox["total"] == 1
        assert inbox["unread_count"] == 1
        assert inbox["items"][0]["event_kind"] == "completion_submitted"
        assert inbox["items"][0]["complaint_id"] == cid
        assert inbox["items"][0]["read_at"] is None

    # Privacy: unrelated account has empty inbox and cannot mark citizen1's notification read.
    test_civic.sign_in(client, factory, citizen1)
    c1_notif_id = client.get("/api/v1/notifications").json()["items"][0]["id"]

    test_civic.sign_in(client, factory, unrelated)
    assert client.get("/api/v1/notifications").json()["total"] == 0
    assert (
        client.patch(
            f"/api/v1/notifications/{c1_notif_id}/read",
            headers=test_civic.headers(client),
        ).status_code
        == 404
    )

    # CSRF protection on mark-read.
    test_civic.sign_in(client, factory, citizen1)
    assert client.patch(f"/api/v1/notifications/{c1_notif_id}/read").status_code == 403

    # Mark-read is idempotent and survives sign-out / fresh sign-in.
    first_read = client.patch(
        f"/api/v1/notifications/{c1_notif_id}/read",
        headers=test_civic.headers(client),
    )
    assert first_read.status_code == 200
    read_ts = first_read.json()["read_at"]
    assert isinstance(read_ts, int) and read_ts > 0
    assert client.get("/api/v1/notifications").json()["unread_count"] == 0

    second_read = client.patch(
        f"/api/v1/notifications/{c1_notif_id}/read",
        headers=test_civic.headers(client),
    )
    assert second_read.status_code == 200
    assert second_read.json()["read_at"] == read_ts
    assert client.get("/api/v1/notifications").json()["unread_count"] == 0

    # Sign out (revoking old session) and sign back in with a fresh session: read state persists.
    assert client.post("/api/v1/auth/logout", headers=test_civic.headers(client)).status_code == 200
    assert client.get("/api/v1/notifications").status_code == 401
    fresh_token = "fresh-session-after-logout"
    with factory() as db:
        ts = now()
        db.add(AuthSession(
            user_id=citizen1,
            token_hash=digest(fresh_token),
            created_at=ts,
            last_seen_at=ts,
            expires_at=ts + 3600,
        ))
        db.commit()
    client.cookies.set(get_settings().session_cookie, fresh_token)
    after_relogin = client.get("/api/v1/notifications").json()
    assert after_relogin["unread_count"] == 0
    assert after_relogin["items"][0]["read_at"] == read_ts
