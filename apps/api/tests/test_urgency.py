import io
import json
from urllib.error import URLError

import pytest
import test_civic
from test_civic import account, headers, payload, sign_in

from app.models.civic import Assignment, Complaint, ModerationCase, now
from app.models.user import User
from app.services import urgency
from app.services.road_catalog import seed_main_roads

ROAD = "dhaka-airport-north"
RANKED = "/api/v1/complaints?status=unsolved&ranked=true"
ASSIGNED = "/api/v1/workers/assignments?status=active"


@pytest.fixture
def civic_env(tmp_path, monkeypatch):
    yield from test_civic.civic_env.__wrapped__(tmp_path, monkeypatch)


def report(db, author, *, incident=None, worker=None, seconds_ago=0, **fields):
    row = Complaint(
        author_id=author,
        incident_id=incident.id if incident else None,
        created_at=now() - seconds_ago,
        **payload(**fields),
    )
    db.add(row)
    db.flush()
    if worker:
        db.add(Assignment(complaint_id=row.id, worker_id=worker, source="admin", status="active"))
    return row


def unavailable(*args, **kwargs):
    raise URLError("ML offline")


def test_distinct_witnesses_rank_one_incident_and_share_map_eligibility(civic_env, monkeypatch):
    client, factory = civic_env
    monkeypatch.setattr("app.services.urgency.urlopen", unavailable)
    residents = [account(factory, f"urgency-resident-{i}") for i in range(13)]
    with factory() as db:
        seed_main_roads(db)
        burst = report(db, residents[0], road_id=ROAD)
        for resident in residents[1:10]:
            report(db, resident, incident=burst, road_id=ROAD)
        repeated = report(db, residents[10], category_code="road_flooding")
        for _ in range(9):
            report(db, residents[10], incident=repeated)
        report(db, residents[11], road_id=ROAD, status="resolved")
        report(db, residents[11], road_id=ROAD, status="false")
        report(db, residents[11], road_id=ROAD, kind="road_update")
        under_review = report(db, residents[11], road_id=ROAD)
        db.add(
            ModerationCase(
                complaint_id=under_review.id,
                subject_user_id=residents[11],
                kind="disliked_report",
                status="open",
                source_key=f"review:{under_review.id}",
            )
        )
        report(db, residents[0], road_id=ROAD, incident=under_review)
        report(db, residents[12], road_id=ROAD, incident=burst)
        db.get(User, residents[12]).is_active = False
        burst_id, repeated_id = burst.id, repeated.id
        db.commit()

    response = client.get(RANKED + "&all_reports=true")
    assert response.status_code == 200, response.text
    rows = response.json()
    assert [row["id"] for row in rows] == [burst_id, repeated_id]
    burst_urgency, repeated_urgency = [row["urgency"] for row in rows]
    assert burst_urgency["band"] == "emergency"
    assert {"code": "incident_reporters", "count": 10} in burst_urgency["reasons"]
    assert {"code": "recent_road_reporters", "count": 10, "minutes": 30} in burst_urgency["reasons"]
    assert repeated_urgency == {
        "score": 85,
        "band": "routine",
        "source": "rules",
        "reasons": [{"code": "reported_category"}],
    }
    road = next(road for road in client.get("/api/v1/map/roads").json() if road["id"] == ROAD)
    assert (road["open_complaints"], road["open_reports"]) == (1, 10)


def test_old_emergency_first_on_both_queues_and_worker_history_preserved(civic_env, monkeypatch):
    client, factory = civic_env
    monkeypatch.setattr("app.services.urgency.urlopen", unavailable)
    author = account(factory, "urgency-author")
    worker = account(factory, "urgency-worker", "worker")
    other = account(factory, "urgency-other-worker", "worker")
    with factory() as db:
        emergency = report(
            db,
            author,
            worker=worker,
            status="assigned",
            seconds_ago=86400,
            category_code="open_manhole",
        )
        foreign = report(db, author, worker=other, status="assigned", category_code="open_manhole")
        older_routine = report(db, author, worker=worker, status="assigned", seconds_ago=600)
        tied = [
            report(db, author, worker=worker, status="assigned", seconds_ago=300) for _ in range(34)
        ]
        for row in tied:
            row.created_at = older_routine.created_at + 300
        expected = [emergency.id, older_routine.id, *sorted(row.id for row in tied)]
        finished = report(db, author, status="resolved")
        db.add(
            Assignment(
                complaint_id=finished.id,
                worker_id=worker,
                status="completed",
                source="admin",
                completed_at=now(),
            )
        )
        emergency_id, foreign_id, finished_id = emergency.id, foreign.id, finished.id
        db.commit()
    sign_in(client, factory, worker)
    for endpoint, get_id in (
        (ASSIGNED, lambda row: row["complaint"]["id"]),
        (RANKED, lambda row: row["id"]),
    ):
        pages = client.get(endpoint).json() + client.get(endpoint + "&offset=30").json()
        assert get_id(pages[0]) == emergency_id
        assert [get_id(row) for row in pages if get_id(row) != foreign_id] == expected
        filtered = client.get(endpoint + "&category=open_manhole").json()
        assert len(filtered) == (1 if endpoint == ASSIGNED else 2)
        assert len(client.get(endpoint + "&category=other").json()) == 0
    assert foreign_id not in [row["complaint"]["id"] for row in client.get(ASSIGNED).json()]
    assert (
        client.get("/api/v1/workers/assignments?status=completed").json()[0]["complaint"]["id"]
        == finished_id
    )

    assert (
        client.post(
            f"/api/v1/complaints/{emergency_id}/resolutions",
            headers=headers(client),
            json={"comment": "Crews have secured the manhole and replaced the cover"},
        ).status_code
        == 201
    )
    assert emergency_id not in [row["complaint"]["id"] for row in client.get(ASSIGNED).json()]
    with factory() as db:
        db.get(Complaint, emergency_id).status = "resolved"
        db.get(Complaint, foreign_id).status = "false"
        db.commit()
    assert not client.get(RANKED + "&category=open_manhole").json()


def test_separate_incidents_from_one_reporter_do_not_create_a_road_emergency(
    civic_env, monkeypatch
):
    client, factory = civic_env
    monkeypatch.setattr("app.services.urgency.urlopen", unavailable)
    author = account(factory, "urgency-repeat-author")
    witness = account(factory, "urgency-independent-author")
    with factory() as db:
        seed_main_roads(db)
        jobs = [report(db, author, road_id=ROAD) for _ in range(6)]
        job_id = jobs[0].id
        db.commit()

    rows = client.get(RANKED).json()
    assert len(rows) == 6
    assert all(row["urgency"]["band"] == "routine" for row in rows)
    road = next(road for road in client.get("/api/v1/map/roads").json() if road["id"] == ROAD)
    assert (road["open_complaints"], road["open_reports"]) == (6, 6)

    with factory() as db:
        report(db, witness, road_id=ROAD)
        db.commit()
    job = next(row for row in client.get(RANKED).json() if row["id"] == job_id)
    assert {"code": "other_open_incidents", "count": 1} in job["urgency"]["reasons"]
    assert job["urgency"]["band"] == "routine"


def test_active_assignment_remains_visible_after_five_dislikes(civic_env, monkeypatch):
    client, factory = civic_env
    jobs = []

    def predict(request, timeout):
        batch = json.loads(request.data)["jobs"]
        jobs.extend(batch)
        return io.BytesIO(json.dumps({"probabilities": [0.0] * len(batch)}).encode())

    monkeypatch.setattr(urgency, "urlopen", predict)
    author = account(factory, "moderation-author")
    worker = account(factory, "moderation-worker", "worker")
    other = account(factory, "moderation-independent-author")
    with factory() as db:
        seed_main_roads(db)
        reviewed = report(
            db, author, worker=worker, status="assigned", road_id=ROAD, category_code="open_manhole"
        ).id
        routine = report(db, other, worker=worker, status="assigned", road_id=ROAD).id
        db.commit()

    sign_in(client, factory, worker)
    before = client.get(ASSIGNED).json()
    assert before[0]["complaint"]["id"] == reviewed
    assert before[0]["complaint"]["urgency"]["band"] == "emergency"
    for index in range(5):
        sign_in(client, factory, account(factory, f"moderation-voter-{index}"))
        vote = client.put(
            f"/api/v1/complaints/{reviewed}/vote", headers=headers(client), json={"value": -1}
        )
        assert vote.status_code == 200, vote.text

    sign_in(client, factory, worker)
    jobs.clear()
    after = client.get(ASSIGNED + "&limit=1").json()
    assert after[0]["complaint"]["id"] == routine
    assignment = client.get(ASSIGNED + "&limit=1&offset=1").json()[0]
    assert assignment["id"] == before[0]["id"] and assignment["status"] == "active"
    assert assignment["complaint"]["under_review"] is True
    assert "urgency" not in assignment["complaint"]
    assert len(jobs) == 2
    assert all(
        job["severity"] == 85
        and job["recent_road_reporters"] == 1
        and job["other_open_incidents"] == 0
        for job in jobs
    )
    assert [row["id"] for row in client.get(RANKED).json()] == [routine]
    response = client.post(
        f"/api/v1/complaints/{reviewed}/resolutions",
        headers=headers(client),
        json={"comment": "Replaced the damaged manhole cover."},
    )
    assert response.status_code == 201, response.text
    assert [row["complaint"]["id"] for row in client.get(ASSIGNED).json()] == [routine]


def test_explicit_resolved_filter_keeps_legacy_category_ordering(civic_env, monkeypatch):
    client, factory = civic_env
    monkeypatch.setattr("app.services.urgency.urlopen", unavailable)
    author = account(factory, "urgency-completed-author")
    with factory() as db:
        routine = report(db, author, status="resolved", seconds_ago=30)
        severe = report(db, author, status="resolved", category_code="open_manhole", seconds_ago=60)
        expected = [severe.id, routine.id]
        report(db, author)
        db.commit()

    rows = client.get("/api/v1/complaints?status=resolved&ranked=true").json()
    assert [row["id"] for row in rows] == expected
    assert all("urgency" not in row for row in rows)


def test_response_arriving_after_the_ml_deadline_is_discarded(monkeypatch):
    class SlowReply(io.BytesIO):
        def read(self, size):
            monkeypatch.setattr(urgency, "monotonic", lambda: 1.01)
            return super().read(size)

    monkeypatch.setattr(urgency, "monotonic", lambda: 0.0)
    monkeypatch.setattr(
        urgency, "urlopen", lambda *args, **kwargs: SlowReply(b'{"probabilities": [0.95]}')
    )
    job = urgency.UrgencyFeatures(85, 1, 0, 0, False, 0)
    assert urgency.model_probabilities([job]) is None


@pytest.mark.parametrize(
    "reply, source",
    [
        ({"probabilities": [0.95]}, "rules_and_demo_model"),
        ({"probabilities": ["bad"]}, "rules"),
        ({}, "rules"),
    ],
)
def test_model_adjusts_in_band_and_malformed_response_falls_back(
    civic_env, monkeypatch, reply, source
):
    client, factory = civic_env
    author = account(factory, "urgency-model-author")
    with factory() as db:
        report(db, author)
        db.commit()

    def predict(request, timeout):
        assert request.full_url.endswith("/urgency/predict")
        assert json.loads(request.data)["jobs"][0]["severity"] == 85
        assert 0 < timeout <= 1
        return io.BytesIO(json.dumps(reply).encode())

    monkeypatch.setattr("app.services.urgency.urlopen", predict)
    row = client.get(RANKED).json()[0]["urgency"]
    assert row["source"] == source and row["band"] == "routine"
    assert row["score"] == (93 if source == "rules_and_demo_model" else 85)
