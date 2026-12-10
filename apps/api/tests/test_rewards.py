import time

import pytest
from sqlalchemy import update

from app.models.civic import PointEntry
from app.models.user import User
from tests import test_civic


@pytest.fixture()
def rewards_env(tmp_path, monkeypatch):
    yield from test_civic.civic_env.__wrapped__(tmp_path, monkeypatch)


def test_leaderboard_monthly_all_time_badges_and_anti_abuse(rewards_env):
    client, factory = rewards_env
    reporter = test_civic.account(factory, "lb-reporter")
    witness = test_civic.account(factory, "lb-witness")
    blocked = test_civic.account(factory, "lb-blocked")
    mayor = test_civic.account(factory, "lb-mayor", "admin")
    worker = test_civic.account(factory, "lb-worker", "worker")

    # Seed historical (last-year) points for reporter so all-time != monthly.
    old_ts = int(time.time()) - 86400 * 60
    with factory() as db:
        db.add(
            PointEntry(
                user_id=reporter,
                delta=10,
                reason="report_verified",
                source_key="seed:old-reporter",
                created_at=old_ts,
            )
        )
        db.add(
            PointEntry(
                user_id=blocked,
                delta=50,
                reason="report_verified",
                source_key="seed:blocked-citizen",
            )
        )
        db.execute(update(User).where(User.id == blocked).values(is_active=False))
        db.commit()

    # Reporter submits complaint; witness joins; 5 citizens confirm => reporter, witness, and confirmers earn once.
    test_civic.sign_in(client, factory, reporter)
    cid = client.post(
        "/api/v1/complaints",
        headers=test_civic.headers(client),
        json={
            "title": "Waterlogged lane near Dhanmondi 27",
            "description": "Knee-deep water blocking morning traffic on the road.",
            "address": "Dhanmondi 27",
            "category_code": "road_flooding",
            "latitude": 23.7561,
            "longitude": 90.3752,
        },
    ).json()["id"]

    test_civic.sign_in(client, factory, witness)
    joined = client.post(
        "/api/v1/complaints",
        headers=test_civic.headers(client),
        json={
            "title": "Same waterlogging at Dhanmondi 27",
            "description": "Confirmed flooding blocking the entire junction.",
            "address": "Dhanmondi 27",
            "category_code": "road_flooding",
            "latitude": 23.7561,
            "longitude": 90.3752,
            "incident_id": cid,
        },
    )
    assert joined.status_code == 201

    confirmers = []
    for idx in range(5):
        uid = test_civic.account(factory, f"lb-conf-{idx}")
        confirmers.append(uid)
        test_civic.sign_in(client, factory, uid)
        assert (
            client.put(
                f"/api/v1/complaints/{cid}/vote",
                headers=test_civic.headers(client),
                json={"value": 1},
            ).status_code
            == 200
        )

    # Anti-abuse: re-voting (dislike then like) must NOT award duplicate confirmation points.
    test_civic.sign_in(client, factory, confirmers[0])
    assert (
        client.put(
            f"/api/v1/complaints/{cid}/vote",
            headers=test_civic.headers(client),
            json={"value": -1},
        ).status_code
        == 200
    )
    assert (
        client.put(
            f"/api/v1/complaints/{cid}/vote",
            headers=test_civic.headers(client),
            json={"value": 1},
        ).status_code
        == 200
    )
    assert client.get("/api/v1/me/points").json()["balance"] == 1

    # Assign, complete, and resolve => 5 resolution verifiers earn +1 each.
    test_civic.sign_in(client, factory, mayor)
    assert (
        client.post(
            f"/api/v1/admin/complaints/{cid}/assign",
            headers=test_civic.headers(client),
            json={"worker_id": worker},
        ).status_code
        == 201
    )
    test_civic.sign_in(client, factory, worker)
    rid = client.post(
        f"/api/v1/complaints/{cid}/resolutions",
        headers=test_civic.headers(client),
        json={"comment": "Pumped water and cleared drain mouth."},
    ).json()["id"]

    for uid in confirmers:
        test_civic.sign_in(client, factory, uid)
        assert (
            client.put(
                f"/api/v1/resolutions/{rid}/vote",
                headers=test_civic.headers(client),
                json={"value": 1},
            ).status_code
            == 200
        )

    # Verify reporter personal points parity with /me/points and /me/rewards.
    test_civic.sign_in(client, factory, reporter)
    me_points = client.get("/api/v1/me/points").json()
    me_rewards = client.get("/api/v1/me/rewards").json()
    assert me_points["balance"] == 11
    assert me_rewards["balance"] == me_points["balance"]
    assert me_rewards["monthly_points"] == 1
    assert me_rewards["all_time_rank"] == 1
    earned_codes = {b["code"] for b in me_rewards["badges"] if b["earned"]}
    assert "first_verified" in earned_codes
    assert "neighborhood_guardian" in earned_codes
    assert me_rewards["next_badge"] is not None

    # All-time leaderboard: blocked user excluded, reporter is #1, pagination works.
    all_time = client.get("/api/v1/leaderboard?period=all_time&limit=2&offset=0").json()
    assert all_time["items"][0]["user_id"] == reporter
    assert all_time["items"][0]["points"] == 11
    assert all(item["user_id"] != blocked for item in all_time["items"])
    assert len(all_time["items"]) == 2
    assert all_time["total"] >= 7

    page2 = client.get("/api/v1/leaderboard?period=all_time&limit=2&offset=2").json()
    assert page2["items"][0]["rank"] == 3

    # Monthly leaderboard: confirmers (2 pts this month) outrank reporter (1 pt this month).
    monthly = client.get("/api/v1/leaderboard?period=monthly&limit=10").json()
    assert monthly["items"][0]["points"] == 2
    assert monthly["items"][0]["user_id"] in confirmers

    # Mayor analytics includes rewards_analytics.
    test_civic.sign_in(client, factory, mayor)
    analytics = client.get("/api/v1/admin/analytics").json()
    ra = analytics["rewards_analytics"]
    assert ra["blocked_accounts_excluded"] >= 1
    assert ra["active_ranked_citizens"] >= 7
    assert ra["all_time_leaders"][0]["id"] == reporter
    assert ra["by_reason"]["report_confirmation"] == 5
    assert ra["by_reason"]["resolution_verification"] == 5
