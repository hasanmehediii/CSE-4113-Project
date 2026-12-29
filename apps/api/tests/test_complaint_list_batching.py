"""Regression tests for batched complaint list serialization (issue #44)."""

import pytest
from sqlalchemy import event, select

from app.models.civic import (
    Assignment,
    Complaint,
    ComplaintImage,
    ComplaintPrediction,
    ComplaintVote,
    ModerationCase,
)
from app.services import civic_service
from tests import test_civic


@pytest.fixture()
def batch_env(tmp_path, monkeypatch):
    yield from test_civic.civic_env.__wrapped__(tmp_path, monkeypatch)


def _count_queries(engine, fn):
    statements = []

    def before_cursor_execute(conn, cursor, statement, parameters, context, executemany):
        statements.append(statement)

    event.listen(engine, "before_cursor_execute", before_cursor_execute)
    try:
        result = fn()
        return result, len(statements)
    finally:
        event.remove(engine, "before_cursor_execute", before_cursor_execute)


def test_complaint_list_batches_related_queries_and_preserves_fields(batch_env):
    client, factory = batch_env
    author_a = test_civic.account(factory, "batch-author-a")
    author_b = test_civic.account(factory, "batch-author-b")
    author_c = test_civic.account(factory, "batch-author-c")
    voter_1 = test_civic.account(factory, "batch-voter-1")
    voter_2 = test_civic.account(factory, "batch-voter-2")
    worker = test_civic.account(factory, "batch-worker", "worker")

    with factory() as db:
        # Incident 0: shared by 3 reports (root + 2 witnesses) from 3 different authors with distinct photos,
        # verified, citizen like + worker confirmation + witness self-vote (must be excluded),
        # and ready ML prediction with confidence >= 0.6 overriding priority.
        shared_root = Complaint(
            author_id=author_a,
            category_code="blocked_drain",
            kind="complaint",
            title="Shared root drain blockage",
            description="Water and trash blocking the main lane.",
            address="Dhanmondi Road 12",
            latitude=23.751,
            longitude=90.375,
            status="open",
            verified_at=1_750_000_500,
            created_at=1_750_000_100,
            updated_at=1_750_000_900,
        )
        db.add(shared_root)
        db.flush()
        db.add(ComplaintImage(complaint_id=shared_root.id, url="https://example.com/root-a.jpg"))

        witness_b = Complaint(
            author_id=author_b,
            incident_id=shared_root.id,
            category_code="blocked_drain",
            kind="complaint",
            title="Witness B photo",
            description="Still flooded from the north side.",
            address="Dhanmondi Road 12",
            latitude=23.7511,
            longitude=90.3751,
            status="open",
            created_at=1_750_000_200,
            updated_at=1_750_000_200,
        )
        witness_c = Complaint(
            author_id=author_c,
            incident_id=shared_root.id,
            category_code="blocked_drain",
            kind="complaint",
            title="Witness C photo",
            description="Confirmed near the corner shop.",
            address="Dhanmondi Road 12",
            latitude=23.7512,
            longitude=90.3752,
            status="open",
            created_at=1_750_000_300,
            updated_at=1_750_000_300,
        )
        db.add_all([witness_b, witness_c])
        db.flush()
        db.add_all(
            [
                ComplaintImage(complaint_id=witness_b.id, url="https://example.com/witness-b.jpg"),
                ComplaintImage(complaint_id=witness_c.id, url="https://example.com/witness-c1.jpg"),
                ComplaintImage(complaint_id=witness_c.id, url="https://example.com/witness-c2.jpg"),
            ]
        )
        db.add_all(
            [
                # Independent citizen like + dislike + approved worker confirmation.
                ComplaintVote(complaint_id=shared_root.id, user_id=voter_1, value=1),
                ComplaintVote(complaint_id=shared_root.id, user_id=voter_2, value=-1),
                ComplaintVote(complaint_id=shared_root.id, user_id=worker, value=1),
                # Witness self-vote must NOT count toward likes.
                ComplaintVote(complaint_id=shared_root.id, user_id=author_b, value=1),
            ]
        )
        db.add(
            ComplaintPrediction(
                complaint_id=shared_root.id,
                predicted_category="road_flooding",
                confidence=0.92,
                model_version="v1-test",
                status="ready",
            )
        )

        # Incident 1: unverified and under moderation review.
        reviewed_root = Complaint(
            author_id=author_b,
            category_code="blocked_drain",
            kind="complaint",
            title="Unverified report under review",
            description="Reported flooding pending moderation review.",
            address="Mirpur Road 4",
            latitude=23.78,
            longitude=90.36,
            status="open",
            created_at=1_750_000_400,
            updated_at=1_750_000_850,
        )
        db.add(reviewed_root)
        db.flush()
        db.add(ComplaintImage(complaint_id=reviewed_root.id, url="https://example.com/review.jpg"))
        db.add(
            ModerationCase(
                complaint_id=reviewed_root.id,
                subject_user_id=author_b,
                source_key=f"disliked:{reviewed_root.id}",
                kind="disliked_report",
                status="open",
            )
        )

        # Create 28 more distinct incidents so a full 30-item page can be measured.
        for idx in range(28):
            row = Complaint(
                author_id=author_a if idx % 2 == 0 else author_c,
                category_code="blocked_drain",
                kind="complaint",
                title=f"Bulk incident {idx}",
                description="Standing water on residential lane.",
                address=f"Sector {idx}",
                latitude=23.70 + idx * 0.002,
                longitude=90.35 + idx * 0.002,
                status="open",
                created_at=1_750_000_000 + idx,
                updated_at=1_750_000_000 + idx,
            )
            db.add(row)
            db.flush()
            db.add(ComplaintImage(complaint_id=row.id, url=f"https://example.com/bulk-{idx}.jpg"))

        db.commit()
        shared_root_id = shared_root.id
        witness_b_id = witness_b.id
        witness_c_id = witness_c.id
        reviewed_root_id = reviewed_root.id

    engine = factory.kw["bind"]

    # Compare query counts across small (3) and full (30) pages for default, all_reports, and ranked.
    small_resp, small_queries = _count_queries(
        engine, lambda: client.get("/api/v1/complaints?limit=3")
    )
    full_resp, full_queries = _count_queries(
        engine, lambda: client.get("/api/v1/complaints?limit=30")
    )
    all_resp, all_queries = _count_queries(
        engine, lambda: client.get("/api/v1/complaints?limit=30&all_reports=true")
    )
    ranked_small_resp, ranked_small_queries = _count_queries(
        engine, lambda: client.get("/api/v1/complaints?limit=3&ranked=true")
    )
    ranked_full_resp, ranked_full_queries = _count_queries(
        engine, lambda: client.get("/api/v1/complaints?limit=30&ranked=true")
    )

    assert small_resp.status_code == 200 and len(small_resp.json()) == 3
    assert full_resp.status_code == 200 and len(full_resp.json()) == 30
    assert all_resp.status_code == 200 and len(all_resp.json()) == 30
    assert ranked_small_resp.status_code == 200 and len(ranked_small_resp.json()) == 3
    # The unverified incident under moderation review is excluded from ranked urgency results.
    assert ranked_full_resp.status_code == 200 and len(ranked_full_resp.json()) == 29
    assert reviewed_root_id not in {item["id"] for item in ranked_full_resp.json()}

    # Query count must stay constant (O(1)) regardless of page size (3 vs 30).
    assert full_queries == small_queries
    assert full_queries <= 12
    assert all_queries <= 12
    assert ranked_full_queries == ranked_small_queries

    # Verify ranked responses still include urgency metadata.
    assert all("urgency" in item for item in ranked_full_resp.json())

    # Verify all_reports=true preserves per-report authors/photos AND shared incident-level metadata.
    by_id = {item["id"]: item for item in all_resp.json()}
    root_item = by_id[shared_root_id]
    wb_item = by_id[witness_b_id]
    wc_item = by_id[witness_c_id]
    review_item = by_id[reviewed_root_id]

    assert root_item["images"] == ["https://example.com/root-a.jpg"]
    assert wb_item["images"] == ["https://example.com/witness-b.jpg"]
    assert set(wc_item["images"]) == {
        "https://example.com/witness-c1.jpg",
        "https://example.com/witness-c2.jpg",
    }

    # Each report keeps its own author name, while sharing incident-level counts, votes,
    # verification, and ML classification/priority.
    assert len({root_item["author_name"], wb_item["author_name"], wc_item["author_name"]}) == 3
    for item in (root_item, wb_item, wc_item):
        assert item["incident_id"] == shared_root_id
        assert item["incident_report_count"] == 3
        assert item["incident_reporter_count"] == 3
        assert item["likes"] == 1
        assert item["dislikes"] == 1
        assert item["worker_confirmations"] == 1
        assert item["verified"] is True
        assert item["under_review"] is False
        assert item["priority_source"] == "ml_category_rules"
        assert item["classification"] == {
            "category": "road_flooding",
            "confidence": 0.92,
            "model_version": "v1-test",
        }

    assert review_item["verified"] is False
    assert review_item["under_review"] is True
    assert review_item["priority_source"] == "category_rules"
    assert review_item["images"] == ["https://example.com/review.jpg"]

    # The batched serializer must agree with the single-report serializer field for field.
    def comparable(item):
        return {**item, "images": sorted(item["images"])}

    with factory() as db:
        rows = db.scalars(select(Complaint).order_by(Complaint.id)).all()
        assert len(rows) == 32
        batched = [comparable(item) for item in civic_service.public_complaints(db, rows)]
        assert batched == [comparable(civic_service.public_complaint(db, row)) for row in rows]

    # The author's own list and both worker queue modes use the same batching.
    with factory() as db:
        for idx, row in enumerate(rows):
            if row.incident_id is None:
                db.add(
                    Assignment(
                        complaint_id=row.id,
                        worker_id=worker,
                        assigned_by=author_a,
                        source="admin",
                        status="active" if idx % 2 else "completed",
                    )
                )
        db.commit()
    for user_id, path in (
        (author_a, "/api/v1/me/complaints?"),
        (worker, "/api/v1/workers/assignments?status=active&"),
        (worker, "/api/v1/workers/assignments?status=completed&"),
    ):
        test_civic.sign_in(client, factory, user_id)
        small, small_count = _count_queries(engine, lambda p=path: client.get(f"{p}limit=2"))
        full, full_count = _count_queries(engine, lambda p=path: client.get(f"{p}limit=30"))
        assert small.status_code == full.status_code == 200
        assert len(small.json()) == 2 and len(full.json()) > 10
        assert full.json()[:2] == small.json()
        assert full_count == small_count
