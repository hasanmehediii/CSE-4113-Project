import json

import pytest

from tests import test_civic


@pytest.fixture()
def notif_env(tmp_path, monkeypatch):
    yield from test_civic.civic_env.__wrapped__(tmp_path, monkeypatch)


def test_complaint_lifecycle_notifications_and_privacy(notif_env):
    client, factory = notif_env
    citizen = test_civic.account(factory, "notif-citizen")
    other = test_civic.account(factory, "notif-other")
    mayor = test_civic.account(factory, "notif-mayor", "admin")
    worker = test_civic.account(factory, "notif-worker", "worker")

    # Unauthenticated access is rejected for REST and SSE.
    assert client.get("/api/v1/me/notifications").status_code == 401
    assert client.get("/api/v1/me/notifications/stream?once=true").status_code == 401

    # 1. Submitted
    test_civic.sign_in(client, factory, citizen)
    created = client.post(
        "/api/v1/complaints",
        headers=test_civic.headers(client),
        json={
            "title": "Blocked culvert at Mirpur 10",
            "description": "Standing water is blocking pedestrians and rickshaws.",
            "address": "Mirpur 10 roundabout",
            "category_code": "blocked_drain",
            "latitude": 23.8069,
            "longitude": 90.3687,
        },
    )
    assert created.status_code == 201
    cid = created.json()["id"]

    listing = client.get("/api/v1/me/notifications").json()
    assert listing["unread_count"] == 1
    assert listing["total"] == 1
    first = listing["items"][0]
    assert first["type"] == "submitted"
    assert first["account_id"] == citizen
    assert first["complaint_id"] == cid
    assert first["title_en"] and first["title_bn"]
    assert first["text_en"] and first["text_bn"]
    assert first["read"] is False

    # SSE snapshot works for the authenticated account.
    sse = client.get("/api/v1/me/notifications/stream?once=true")
    assert sse.status_code == 200
    assert "text/event-stream" in sse.headers["content-type"]
    assert "event: snapshot" in sse.text
    data_line = next(line for line in sse.text.splitlines() if line.startswith("data: "))
    assert json.loads(data_line.removeprefix("data: "))["unread_count"] == 1

    # Privacy: another citizen cannot see or mark the notification read.
    test_civic.sign_in(client, factory, other)
    assert client.get("/api/v1/me/notifications").json()["total"] == 0
    assert (
        client.patch(
            f"/api/v1/me/notifications/{first['id']}/read",
            headers=test_civic.headers(client),
        ).status_code
        == 404
    )

    # 2. Assigned
    test_civic.sign_in(client, factory, mayor)
    assert (
        client.post(
            f"/api/v1/admin/complaints/{cid}/assign",
            headers=test_civic.headers(client),
            json={"worker_id": worker},
        ).status_code
        == 201
    )

    # 3. In progress (worker marks started; non-assigned worker rejected)
    test_civic.sign_in(client, factory, worker)
    assert (
        client.post(
            f"/api/v1/complaints/{cid}/in-progress",
            headers=test_civic.headers(client),
        ).status_code
        == 200
    )

    # 4. Completed
    resolution = client.post(
        f"/api/v1/complaints/{cid}/resolutions",
        headers=test_civic.headers(client),
        json={"comment": "Cleared silt and restored drainage flow."},
    )
    assert resolution.status_code == 201
    rid = resolution.json()["id"]

    # 5. Resolved (5 citizen confirmations)
    for idx in range(5):
        voter = test_civic.account(factory, f"notif-confirm-{idx}")
        test_civic.sign_in(client, factory, voter)
        assert (
            client.put(
                f"/api/v1/resolutions/{rid}/vote",
                headers=test_civic.headers(client),
                json={"value": 1},
            ).status_code
            == 200
        )

    test_civic.sign_in(client, factory, citizen)
    all_notifs = client.get("/api/v1/me/notifications?limit=20").json()
    types = {item["type"] for item in all_notifs["items"]}
    assert {"submitted", "assigned", "in_progress", "completed", "resolved"} <= types
    assert all_notifs["unread_count"] == 5

    # Mark one read, then mark all read.
    marked = client.patch(
        f"/api/v1/me/notifications/{first['id']}/read",
        headers=test_civic.headers(client),
    )
    assert marked.status_code == 200
    assert marked.json()["notification"]["read"] is True
    assert marked.json()["unread_count"] == 4

    unread_only = client.get("/api/v1/me/notifications?unread_only=true").json()
    assert unread_only["total"] == 4

    cleared = client.post("/api/v1/me/notifications/read-all", headers=test_civic.headers(client))
    assert cleared.status_code == 200
    assert cleared.json() == {"updated": 4, "unread_count": 0}


def test_rejected_and_reopened_notifications(notif_env):
    client, factory = notif_env
    citizen = test_civic.account(factory, "rej-citizen")
    mayor = test_civic.account(factory, "rej-mayor", "admin")

    test_civic.sign_in(client, factory, citizen)
    cid = client.post(
        "/api/v1/complaints",
        headers=test_civic.headers(client),
        json={
            "title": "Reported drain clog near Kalabagan",
            "description": "Water collecting near the bus stop entrance.",
            "address": "Kalabagan bus stand",
            "category_code": "blocked_drain",
            "latitude": 23.7495,
            "longitude": 90.3819,
        },
    ).json()["id"]

    # 5 citizen dislikes + 2 worker false reports => rejected notification
    for idx in range(5):
        voter = test_civic.account(factory, f"rej-dislike-{idx}")
        test_civic.sign_in(client, factory, voter)
        assert (
            client.put(
                f"/api/v1/complaints/{cid}/vote",
                headers=test_civic.headers(client),
                json={"value": -1},
            ).status_code
            == 200
        )
    for idx in range(2):
        worker = test_civic.account(factory, f"rej-worker-{idx}", "worker")
        test_civic.sign_in(client, factory, worker)
        assert (
            client.post(
                f"/api/v1/complaints/{cid}/false-reports",
                headers=test_civic.headers(client),
                json={
                    "comment": "Site is completely clear",
                    "image_url": f"https://example.com/clear-{idx}.jpg",
                },
            ).status_code
            == 201
        )

    # Mayor dismisses false case => reopened notification
    test_civic.sign_in(client, factory, mayor)
    cases = client.get("/api/v1/admin/moderation").json()
    case_id = next(c["id"] for c in cases if c["complaint_id"] == cid)
    assert (
        client.post(
            f"/api/v1/admin/moderation/{case_id}/review",
            headers=test_civic.headers(client),
            json={"status": "dismissed", "note": "Verified on follow-up inspection"},
        ).status_code
        == 200
    )

    test_civic.sign_in(client, factory, citizen)
    items = client.get("/api/v1/me/notifications").json()["items"]
    types = {item["type"] for item in items}
    assert {"submitted", "rejected", "reopened"} <= types
