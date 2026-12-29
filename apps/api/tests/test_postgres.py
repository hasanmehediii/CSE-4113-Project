"""Opt-in real database tests. Creates and drops ONLY randomly named test databases.

RUN_POSTGRES_TESTS=1 uv run pytest tests/test_postgres.py -q
Requires local Docker Postgres and MongoDB. Uses no production/user tables.
"""

import os
import subprocess
import sys
import uuid
from concurrent.futures import ThreadPoolExecutor, wait
from pathlib import Path
from threading import Barrier

import psycopg
import pytest
from psycopg import sql
from pymongo import MongoClient
from sqlalchemy import create_engine, func, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.models.civic import (
    Assignment,
    Complaint,
    ComplaintVote,
    FalseReport,
    ModerationCase,
    Notification,
    OutboxEvent,
    PointEntry,
    WorkerApplication,
    WorkerAvailability,
)
from app.models.user import User
from app.schemas.civic import ComplaintInput, EvidenceInput, ResolutionInput
from app.services import civic_service as service
from app.services.media_service import claim_media_uploads, prune_abandoned_uploads, register_upload
from app.workers.project_events import project_batch

pytestmark = pytest.mark.skipif(
    os.environ.get("RUN_POSTGRES_TESTS") != "1", reason="Opt-in Docker integration tests"
)
ROOT = Path(__file__).resolve().parents[3]
API_ROOT = ROOT / "apps/api"


@pytest.fixture(scope="module")
def databases():
    base = make_url(
        os.environ.get(
            "TEST_POSTGRES_ADMIN_URL",
            "postgresql+psycopg://dubsibhai:local-dev-only@127.0.0.1:5432/postgres",
        )
    )
    names = ["dubsibhai_test_" + uuid.uuid4().hex[:12] for _ in range(2)]
    admin_url = base.set(drivername="postgresql").render_as_string(hide_password=False)
    with psycopg.connect(admin_url, autocommit=True, connect_timeout=5) as admin:
        try:
            for name in names:
                admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
            url = base.set(database=names[0]).render_as_string(hide_password=False)
            env = {**os.environ, "DATABASE_URL": url}
            subprocess.run(
                [sys.executable, "-m", "alembic", "upgrade", "head"],
                env=env,
                cwd=API_ROOT,
                check=True,
                timeout=60,
                capture_output=True,
            )
            snapshot_url = base.set(drivername="postgresql", database=names[1]).render_as_string(
                hide_password=False
            )
            with psycopg.connect(snapshot_url, autocommit=True, connect_timeout=5) as snapshot:
                snapshot.execute((ROOT / "db/schema.sql").read_text(encoding="utf-8"))
            engine = create_engine(url, connect_args={"connect_timeout": 5})
            yield sessionmaker(engine, expire_on_commit=False), snapshot_url
            engine.dispose()
        finally:
            for name in names:
                assert name.startswith("dubsibhai_test_")
                admin.execute(
                    sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(name))
                )


def test_migration_snapshot_indexes_and_spatial_search(databases):
    factory, snapshot_url = databases
    with factory() as db, psycopg.connect(snapshot_url) as snapshot:
        migrated = (
            db.execute(
                text(
                    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
                )
            )
            .scalars()
            .all()
        )
        fresh = [
            r[0]
            for r in snapshot.execute(
                "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
            )
        ]
        assert migrated == fresh
        assert (
            snapshot.execute("SELECT version_num FROM alembic_version").fetchone()[0]
            == "20261228_12"
        )
        indexes = {
            r[0]
            for r in snapshot.execute("SELECT indexname FROM pg_indexes WHERE schemaname='public'")
        }
        assert {
            "ix_complaints_geo",
            "ix_complaints_search",
            "uq_assignment_active",
            "ix_prediction_retry",
            "ix_notifications_user_time",
            "ix_notifications_user_unread",
            "ix_worker_availability_state",
            "ix_media_uploads_unpublished",
        } <= indexes
        author = User(
            name="Geo integration", email="geo-integration@example.com", email_verified=True
        )
        db.add(author)
        db.flush()
        row = service.create_complaint(
            db,
            author,
            ComplaintInput(
                title="Nearby drainage issue",
                description="There is water overflowing on the road.",
                address="Dhanmondi Road 12",
                latitude=23.751,
                longitude=90.375,
                category_code="road_flooding",
            ),
        )
        db.commit()
        assert row.id in [
            r.id for r in service.list_complaints(db, latitude=23.75, longitude=90.375, radius_km=1)
        ]
        assert not service.list_complaints(db, latitude=23.9, longitude=90.55, radius_km=1)


def test_cleanup_skips_draft_being_published(databases, tmp_path, monkeypatch):
    factory, _ = databases
    monkeypatch.setattr(get_settings(), "media_directory", tmp_path)
    filename = f"{uuid.uuid4().hex}.jpg"
    path = tmp_path / filename
    path.write_bytes(b"photo")
    with factory() as publisher, factory() as cleanup:
        user = User(name="Media owner", email="media-owner@example.com", email_verified=True)
        publisher.add(user)
        publisher.flush()
        draft = register_upload(publisher, user.id, filename, "image")
        draft.created_at = 1
        publisher.commit()

        claim_media_uploads(publisher, user.id, [f"/media/{filename}"], kind="image")
        assert prune_abandoned_uploads(cleanup, max_age_seconds=1, current_time=10) == 0
        cleanup.commit()
        publisher.commit()
        assert path.is_file()


def test_concurrent_false_threshold_deducts_once(databases):
    factory, _ = databases
    with factory() as db:
        author = User(
            name="Concurrent author", email="concurrent-author@example.com", email_verified=True
        )
        voters = [
            User(name=f"Citizen {i}", email=f"concurrent-{i}@example.com", email_verified=True)
            for i in range(5)
        ]
        workers = [
            User(
                name=f"Worker {i}",
                email=f"concurrent-worker-{i}@example.com",
                email_verified=True,
                role="worker",
            )
            for i in range(2)
        ]
        db.add_all([author, *voters, *workers])
        db.flush()
        for worker in workers:
            db.add(
                WorkerApplication(user_id=worker.id, status="approved", nid_digest=uuid.uuid4().hex)
            )
        row = service.create_complaint(
            db,
            author,
            ComplaintInput(
                title="Concurrent threshold report",
                separate_incident=True,
                description="A report for concurrent threshold testing.",
                address="Dhanmondi Road 12",
                latitude=23.751,
                longitude=90.375,
                category_code="road_flooding",
            ),
        )
        db.add_all(ComplaintVote(complaint_id=row.id, user_id=v.id, value=-1) for v in voters[:4])
        db.add(
            FalseReport(
                complaint_id=row.id,
                worker_id=workers[0].id,
                image_url="https://example.com/first.jpg",
                comment="First independent evidence",
            )
        )
        db.commit()
        complaint_id, voter_id, worker_id, author_id = (
            row.id,
            voters[4].id,
            workers[1].id,
            author.id,
        )

    def last_vote():
        with factory() as db:
            service.vote_complaint(db, db.get(User, voter_id), complaint_id, -1)
            db.commit()

    def last_evidence():
        with factory() as db:
            service.false_report(
                db,
                db.get(User, worker_id),
                complaint_id,
                EvidenceInput(
                    image_url="https://example.com/second.jpg",
                    comment="Second independent evidence",
                ),
            )
            db.commit()

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(last_vote), pool.submit(last_evidence)]
        for future in futures:
            future.result(timeout=15)
    with factory() as db:
        assert db.get(Complaint, complaint_id).status == "false"
        assert service.balance(db, author_id) == 0
        assert (
            db.scalar(
                select(func.count())
                .select_from(PointEntry)
                .where(PointEntry.source_key == f"false:{complaint_id}")
            )
            == 1
        )
        assert (
            db.scalar(
                select(func.count())
                .select_from(ModerationCase)
                .where(ModerationCase.complaint_id == complaint_id)
            )
            == 1
        )


def test_real_mongo_projection_and_replay(databases):
    factory, _ = databases
    client = MongoClient(
        os.environ.get("TEST_MONGODB_URL", "mongodb://127.0.0.1:27017"),
        serverSelectionTimeoutMS=5000,
    )
    name = "dubsibhai_test_" + uuid.uuid4().hex[:12]
    mongo = client[name]
    try:
        with factory() as db:
            project_batch(db, mongo)
            count = mongo.civic_events.count_documents({})
            assert count > 0
            row = db.scalar(select(OutboxEvent))
            event_id = row.id
            row.delivered_at = None
            db.commit()
            assert project_batch(db, mongo) == 1
            assert mongo.civic_events.count_documents({}) == count
            assert mongo.civic_events.count_documents({"_id": event_id}) == 1
    finally:
        assert name.startswith("dubsibhai_test_")
        client.drop_database(name)
        client.close()


def test_reassignment_releases_active_unique_index_and_preserves_history(databases):
    factory, _ = databases
    with factory() as db:
        author = User(
            name="Reassign author", email="reassign-author@example.com", email_verified=True
        )
        mayor = User(
            name="Reassign mayor",
            email="reassign-mayor@example.com",
            role="admin",
            email_verified=True,
        )
        workers = [
            User(
                name=f"Reassign worker {i}",
                email=f"reassign-worker-{i}@example.com",
                role="worker",
                email_verified=True,
            )
            for i in range(2)
        ]
        db.add_all([author, mayor, *workers])
        db.flush()
        for worker in workers:
            db.add(
                WorkerApplication(user_id=worker.id, status="approved", nid_digest=uuid.uuid4().hex)
            )
        row = service.create_complaint(
            db,
            author,
            ComplaintInput(
                title="Assignment recovery integration",
                description="A blocked drainage complaint.",
                separate_incident=True,
                address="Dhanmondi Road 12",
                latitude=23.751,
                longitude=90.375,
                category_code="road_flooding",
            ),
        )
        service.assign(db, mayor, row.id, workers[0].id)
        db.commit()
        service.assign(db, mayor, row.id, workers[1].id, reassign=True)
        db.commit()
        rows = db.scalars(select(Assignment).where(Assignment.complaint_id == row.id)).all()
        assert {(assignment.worker_id, assignment.status) for assignment in rows} == {
            (workers[0].id, "cancelled"),
            (workers[1].id, "active"),
        }


def test_simultaneous_first_reports_create_one_incident(databases):
    factory, _ = databases
    with factory() as db:
        reporters = [
            User(
                name=f"Concurrent witness {index}",
                email=f"incident-witness-{index}@example.com",
                email_verified=True,
            )
            for index in range(2)
        ]
        db.add_all(reporters)
        db.commit()
        ids = [user.id for user in reporters]
    ready = Barrier(2)

    def report(user_id):
        with factory() as db:
            user = db.get(User, user_id)
            ready.wait(timeout=10)
            row = service.create_complaint(
                db,
                user,
                ComplaintInput(
                    title="Simultaneous blockage report",
                    description="Two citizens saw the same blocked drain.",
                    address="Concurrent incident junction",
                    latitude=23.86,
                    longitude=90.42,
                    category_code="blocked_drain",
                ),
            )
            db.commit()
            return row.id, row.incident_id or row.id

    with ThreadPoolExecutor(max_workers=2) as pool:
        reports = list(pool.map(report, ids))
    assert len({report_id for report_id, _ in reports}) == 2
    assert len({incident_id for _, incident_id in reports}) == 1
    with factory() as db:
        rows = db.scalars(select(Complaint).where(Complaint.author_id.in_(ids))).all()
        assert len(rows) == 2 and sum(row.incident_id is None for row in rows) == 1


def test_snapshot_roundtrip_and_upgrade_keep_legacy_reports_and_photos(databases):
    _, snapshot_url = databases
    env = {
        **os.environ,
        "DATABASE_URL": make_url(snapshot_url)
        .set(drivername="postgresql+psycopg")
        .render_as_string(hide_password=False),
    }

    def migrate(target):
        result = subprocess.run(
            [sys.executable, "-m", "alembic", *target],
            env=env,
            cwd=API_ROOT,
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
        assert result.returncode == 0, result.stderr

    # A fresh snapshot already has the incident column and must not apply it twice.
    migrate(["upgrade", "head"])
    migrate(["downgrade", "20261020_04"])
    author, report, image = (str(uuid.uuid4()) for _ in range(3))
    with psycopg.connect(snapshot_url) as db:
        db.execute(
            "INSERT INTO users (id, email, name, email_verified, is_active, role, created_at) "
            "VALUES (%s, %s, 'Legacy resident', TRUE, TRUE, 'citizen', 1)",
            (author, f"legacy-{author}@example.com"),
        )
        db.execute(
            "INSERT INTO complaints (id, author_id, category_code, kind, title, description, "
            "address, latitude, longitude, condition, status, created_at, updated_at) VALUES "
            "(%s, %s, 'road_flooding', 'complaint', 'Legacy report', 'Original preserved evidence', "
            "'Original location', 23.75, 90.37, 'bad', 'open', 1, 1)",
            (report, author),
        )
        db.execute(
            "INSERT INTO complaint_images (id, complaint_id, url) VALUES (%s, %s, %s)",
            (image, report, "https://example.com/legacy.jpg"),
        )
    migrate(["upgrade", "head"])
    with psycopg.connect(snapshot_url) as db:
        assert db.execute(
            "SELECT incident_id, description FROM complaints WHERE id=%s", (report,)
        ).fetchone() == (None, "Original preserved evidence")
        assert (
            db.execute("SELECT url FROM complaint_images WHERE id=%s", (image,)).fetchone()[0]
            == "https://example.com/legacy.jpg"
        )


def test_current_completion_migration_repairs_legacy_active_work_and_ambiguous_history(databases):
    _, snapshot_url = databases
    env = {
        **os.environ,
        "DATABASE_URL": make_url(snapshot_url)
        .set(drivername="postgresql+psycopg")
        .render_as_string(hide_password=False),
    }

    def migrate(*target):
        result = subprocess.run(
            [sys.executable, "-m", "alembic", *target],
            env=env,
            cwd=API_ROOT,
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
        assert result.returncode == 0, result.stderr

    migrate("downgrade", "20261031_05")
    author, worker, voter = (str(uuid.uuid4()) for _ in range(3))
    groups = {}
    with psycopg.connect(snapshot_url) as db:
        for user_id in (author, worker, voter):
            db.execute(
                "INSERT INTO users (id,email,name,email_verified,is_active,role,created_at) "
                "VALUES (%s,%s,'Migration fixture',TRUE,TRUE,%s,1)",
                (
                    user_id,
                    f"{user_id}@migration.example.com",
                    "worker" if user_id == worker else "citizen",
                ),
            )
        for scenario in ("active", "newest", "tied", "false"):
            report, child = (str(uuid.uuid4()) for _ in range(2))
            status = (
                "false"
                if scenario == "false"
                else "resolved"
                if scenario == "active"
                else "awaiting_confirmation"
            )
            for report_id, parent in ((report, None), (child, report)):
                db.execute(
                    "INSERT INTO complaints (id,author_id,incident_id,category_code,kind,title,description,"
                    "address,latitude,longitude,condition,status,created_at,updated_at) VALUES "
                    "(%s,%s,%s,'road_flooding','complaint','Legacy completion','Preserved legacy evidence',"
                    "'Dhaka',23.75,90.37,'bad',%s,1,1)",
                    (report_id, author, parent, status),
                )
            completions = []
            for index in range(2 if scenario in ("newest", "tied") else 1):
                assignment, resolution = (str(uuid.uuid4()) for _ in range(2))
                timestamp = 1 + index if scenario == "newest" else 1
                db.execute(
                    "INSERT INTO assignments (id,complaint_id,worker_id,source,status,created_at,completed_at) "
                    "VALUES (%s,%s,%s,'admin','completed',%s,%s)",
                    (assignment, report, worker, timestamp, timestamp),
                )
                db.execute(
                    "INSERT INTO resolutions (id,assignment_id,complaint_id,worker_id,comment,status,created_at) "
                    "VALUES (%s,%s,%s,%s,'Original completion','pending',%s)",
                    (resolution, assignment, report, worker, timestamp),
                )
                db.execute(
                    "INSERT INTO resolution_votes (resolution_id,user_id,value,created_at) VALUES (%s,%s,1,1)",
                    (resolution, voter),
                )
                completions.append(resolution)
            if scenario == "active":
                db.execute(
                    "INSERT INTO assignments (id,complaint_id,worker_id,source,status,created_at) "
                    "VALUES (%s,%s,%s,'admin','active',2)",
                    (str(uuid.uuid4()), report, worker),
                )
            groups[scenario] = report, child, completions
    migrate("upgrade", "head")
    with psycopg.connect(snapshot_url) as db:
        for scenario, (report, child, completions) in groups.items():
            expected = {
                "active": "assigned",
                "newest": "awaiting_confirmation",
                "tied": "open",
                "false": "false",
            }[scenario]
            assert db.execute(
                "SELECT status FROM complaints WHERE id IN (%s,%s)", (report, child)
            ).fetchall() == [(expected,), (expected,)]
            rows = dict(
                db.execute(
                    "SELECT id,superseded_at FROM resolutions WHERE complaint_id=%s", (report,)
                )
            )
            assert len(rows) == len(completions)
            assert db.execute(
                "SELECT count(*) FROM resolution_votes WHERE resolution_id = ANY(%s)",
                (completions,),
            ).fetchone()[0] == len(completions)
            if scenario in ("active", "tied"):
                assert all(value is not None for value in rows.values())
            elif scenario == "newest":
                assert rows[completions[0]] is not None and rows[completions[1]] is None
            else:
                assert rows[completions[0]] is None
        assert (
            db.execute(
                "SELECT count(*) FROM assignments WHERE complaint_id=%s AND status='active'",
                (groups["active"][0],),
            ).fetchone()[0]
            == 1
        )
        assert db.execute(
            "SELECT indexname FROM pg_indexes WHERE indexname='uq_resolution_current'"
        ).fetchone()
    engine = create_engine(env["DATABASE_URL"])
    try:
        with sessionmaker(engine, expire_on_commit=False)() as db:
            repaired = service.resolve(
                db,
                db.get(User, worker),
                groups["active"][0],
                ResolutionInput(
                    comment="Replacement finishes the job which the stale vote previously blocked"
                ),
            )
            db.commit()
            assert repaired["superseded"] is False
            assert db.get(Complaint, groups["active"][0]).status == "awaiting_confirmation"
            assert db.get(Complaint, groups["active"][1]).status == "awaiting_confirmation"
    finally:
        engine.dispose()


def test_notifications_deduplication_persistence_and_rollback(databases):
    factory, _ = databases
    with factory() as db:
        citizen1 = User(name="Notif PG c1", email="notif-pg-c1@example.com", email_verified=True)
        citizen2 = User(name="Notif PG c2", email="notif-pg-c2@example.com", email_verified=True)
        mayor = User(
            name="Notif PG mayor",
            email="notif-pg-mayor@example.com",
            role="admin",
            email_verified=True,
        )
        worker_a = User(
            name="Notif PG wa", email="notif-pg-wa@example.com", role="worker", email_verified=True
        )
        worker_b = User(
            name="Notif PG wb", email="notif-pg-wb@example.com", role="worker", email_verified=True
        )
        db.add_all([citizen1, citizen2, mayor, worker_a, worker_b])
        db.flush()
        for worker in (worker_a, worker_b):
            db.add(
                WorkerApplication(user_id=worker.id, status="approved", nid_digest=uuid.uuid4().hex)
            )
        root = service.create_complaint(
            db,
            citizen1,
            ComplaintInput(
                title="PG notification drain",
                description="Standing water in the lane.",
                separate_incident=True,
                address="Dhanmondi 12",
                latitude=23.751,
                longitude=90.375,
                category_code="blocked_drain",
            ),
        )
        service.create_complaint(
            db,
            citizen1,
            ComplaintInput(
                title="PG duplicate citizen report",
                description="Same citizen reporting again.",
                incident_id=root.id,
                address="Dhanmondi 12",
                latitude=23.751,
                longitude=90.375,
                category_code="blocked_drain",
            ),
        )
        service.create_complaint(
            db,
            citizen2,
            ComplaintInput(
                title="PG witness report",
                description="Another citizen confirms blockage.",
                incident_id=root.id,
                address="Dhanmondi 12",
                latitude=23.751,
                longitude=90.375,
                category_code="blocked_drain",
            ),
        )
        db.commit()
        root_id, c1_id, c2_id, m_id, wa_id, wb_id = (
            root.id,
            citizen1.id,
            citizen2.id,
            mayor.id,
            worker_a.id,
            worker_b.id,
        )

    # Rolled-back assignment must persist zero notifications.
    with factory() as db:
        service.assign(db, db.get(User, m_id), root_id, wa_id)
        db.rollback()
    with factory() as db:
        assert (
            db.scalars(select(Notification).where(Notification.complaint_id == root_id)).all() == []
        )

    # Committed assignment -> reassignment -> completion.
    with factory() as db:
        first_assign = service.assign(db, db.get(User, m_id), root_id, wa_id)
        # Retrying the same source_key must deduplicate cleanly.
        assert (
            service.notify(
                db, wa_id, root_id, "assigned", f"assignment:{first_assign['id']}:assigned:{wa_id}"
            )
            is None
        )
        db.commit()

    with factory() as db:
        service.assign(db, db.get(User, m_id), root_id, wb_id, reassign=True)
        db.commit()

    with factory() as db:
        service.resolve(
            db,
            db.get(User, wb_id),
            root_id,
            ResolutionInput(comment="Cleared the blockage on site."),
        )
        db.commit()

    # Verify exact persisted recipients, kinds, and read_at persistence across sessions.
    with factory() as db:
        by_user = {}
        for row in db.scalars(
            select(Notification)
            .where(Notification.complaint_id == root_id)
            .order_by(Notification.created_at.asc(), Notification.id.asc())
        ):
            by_user.setdefault(row.user_id, []).append(row.event_kind)
        assert by_user == {
            wa_id: ["assigned", "reassigned_away"],
            wb_id: ["reassigned_to"],
            c1_id: ["completion_submitted"],
            c2_id: ["completion_submitted"],
        }
        c1_row = db.scalar(
            select(Notification).where(
                Notification.user_id == c1_id, Notification.complaint_id == root_id
            )
        )
        c1_row.read_at = 1765600000
        db.commit()

    with factory() as db:
        persisted = db.scalar(
            select(Notification).where(
                Notification.user_id == c1_id, Notification.complaint_id == root_id
            )
        )
        assert persisted.read_at == 1765600000


def test_worker_availability_persists_without_location_and_survives_restarts(databases):
    from app.services.worker_availability_service import record_availability

    factory, _ = databases
    with factory() as db:
        worker = User(
            name="PG Avail Worker", email="pg-avail@example.com", role="worker", email_verified=True
        )
        db.add(worker)
        db.flush()
        db.add(WorkerApplication(user_id=worker.id, status="approved", nid_digest=uuid.uuid4().hex))
        record_availability(db, worker.id, False, at=1797214500)
        # Repeated opt-out preserves original unavailable_since.
        record_availability(db, worker.id, False, at=1797215400)
        db.commit()
        wid = worker.id

    with factory() as db:
        row = db.get(WorkerAvailability, wid)
        assert row is not None
        assert row.is_available is False
        assert row.unavailable_since == 1797214500
        # Returning to available clears unavailable_since.
        record_availability(db, wid, True, at=1797219000)
        db.commit()

    with factory() as db:
        row = db.get(WorkerAvailability, wid)
        assert row.is_available is True
        assert row.unavailable_since is None


def test_concurrent_first_time_worker_availability_writes_and_alert(databases):
    from datetime import UTC, datetime
    from zoneinfo import ZoneInfo

    from app.api.v1.community import availability as availability_endpoint
    from app.api.v1.community import location as location_endpoint
    from app.schemas.civic import AvailabilityInput, WorkerLocationInput
    from app.services import worker_availability_service as avail_service
    from app.services.worker_availability_service import (
        evaluate_unavailable_alert,
        record_availability,
    )

    dhaka = ZoneInfo("Asia/Dhaka")

    def dhaka_ts(hour: int, minute: int = 0) -> int:
        return int(datetime(2026, 12, 16, hour, minute, tzinfo=dhaka).astimezone(UTC).timestamp())

    factory, _ = databases
    with factory() as db:
        # Ensure only this test's approved worker is active in the roster for alert evaluation.
        for existing in db.scalars(
            select(WorkerApplication).where(WorkerApplication.status == "approved")
        ):
            existing.status = "rejected"
        citizen = User(
            name="PG Concurrent Avail Citizen",
            email="pg-concurrent-avail-cit@example.com",
            email_verified=True,
        )
        worker = User(
            name="PG Concurrent Avail Worker",
            email="pg-concurrent-avail-worker@example.com",
            role="worker",
            email_verified=True,
        )
        db.add_all([citizen, worker])
        db.flush()
        db.add(WorkerApplication(user_id=worker.id, status="approved", nid_digest=uuid.uuid4().hex))
        t_first = dhaka_ts(8, 15)
        t_second = dhaka_ts(8, 20)
        for idx in range(3):
            db.add(
                Complaint(
                    author_id=citizen.id,
                    category_code="blocked_drain",
                    kind="complaint",
                    title=f"Concurrent avail backlog {idx}",
                    description="Standing water blocking pedestrians.",
                    address="Dhanmondi 12",
                    latitude=23.751,
                    longitude=90.375,
                    status="open",
                    created_at=dhaka_ts(9, 0),
                    updated_at=dhaka_ts(9, 0),
                )
            )
        db.commit()
        wid = worker.id

    # Two transactions overlap on the worker's first availability row. The second starts while
    # the first is still uncommitted, so neither can see an existing row to lock. A check-then-
    # insert fails here every time with a duplicate key; the upsert waits and then updates.
    def second_write() -> tuple[bool, int | None]:
        with factory() as db:
            row = record_availability(db, wid, False, at=t_second)
            db.commit()
            return row.is_available, row.unavailable_since

    with ThreadPoolExecutor(max_workers=1) as pool, factory() as first:
        record_availability(first, wid, False, at=t_first)
        first.flush()
        pending = pool.submit(second_write)
        finished, _ = wait([pending], timeout=1)
        assert not finished, "the second write must wait for the first transaction"
        first.commit()
        # The repeated opt-out keeps the first recorded transition time.
        assert pending.result(timeout=15) == (False, t_first)

    with factory() as db:
        rows = db.scalars(select(WorkerAvailability).where(WorkerAvailability.user_id == wid)).all()
        assert len(rows) == 1
        persisted = rows[0]
        assert persisted.is_available is False
        assert persisted.unavailable_since == t_first
        recorded_since = persisted.unavailable_since

        # Subsequent repeated opt-out preserves the recorded unavailable_since timestamp.
        record_availability(db, wid, False, at=dhaka_ts(8, 30))
        db.commit()
        assert db.get(WorkerAvailability, wid).unavailable_since == recorded_since

        # Mayor's zero-coverage alert uses the recorded transition time (60 min after recorded_since).
        alert = evaluate_unavailable_alert(db, at=recorded_since + 60 * 60)
        assert alert["alert_active"] is True
        assert alert["reason"] == "alert_active"
        assert [
            (w["user_id"], w["unavailable_since"], w["counted_minutes"]) for w in alert["workers"]
        ] == [(wid, recorded_since, 60)]

    # Exercise the real API update handlers (PUT /workers/location + PATCH /workers/availability)
    # concurrently on a fresh worker with no prior availability row.
    with factory() as db:
        worker2 = User(
            name="PG Concurrent API Worker",
            email="pg-concurrent-api-worker@example.com",
            role="worker",
            email_verified=True,
        )
        db.add(worker2)
        db.flush()
        db.add(
            WorkerApplication(user_id=worker2.id, status="approved", nid_digest=uuid.uuid4().hex)
        )
        db.commit()
        w2_id = worker2.id

    api_ready = Barrier(2)

    def call_location() -> dict:
        with factory() as db:
            user = db.get(User, w2_id)
            api_ready.wait(timeout=10)
            res = location_endpoint(
                WorkerLocationInput(latitude=23.751, longitude=90.375, available=False),
                user,
                db,
            )
            db.commit()
            return res

    def call_availability() -> dict:
        with factory() as db:
            user = db.get(User, w2_id)
            api_ready.wait(timeout=10)
            res = availability_endpoint(AvailabilityInput(available=False), user, db)
            db.commit()
            return res

    with ThreadPoolExecutor(max_workers=2) as pool:
        f_loc = pool.submit(call_location)
        f_avail = pool.submit(call_availability)
        assert f_loc.result(timeout=15)["message"] == "Location updated"
        assert f_avail.result(timeout=15) == {"available": False}

    # Transitioning back to available clears unavailable_since; opting out again sets a new time.
    with factory() as db:
        rows = db.scalars(
            select(WorkerAvailability).where(WorkerAvailability.user_id == w2_id)
        ).all()
        assert len(rows) == 1
        assert rows[0].is_available is False
        assert rows[0].unavailable_since is not None

        user = db.get(User, w2_id)
        assert availability_endpoint(AvailabilityInput(available=True), user, db) == {
            "available": True
        }
        db.commit()
        refreshed = db.get(WorkerAvailability, w2_id)
        assert refreshed.is_available is True
        assert refreshed.unavailable_since is None

        # Opting out again records a new unavailable_since used by the alert.
        re_opt_out = dhaka_ts(10, 0)
        avail_service.record_availability(db, w2_id, False, at=re_opt_out)
        db.commit()
        assert db.get(WorkerAvailability, w2_id).unavailable_since == re_opt_out
