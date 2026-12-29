import pytest

from app.models.civic import Complaint, ModerationCase, WorkerApplication
from tests import test_civic


@pytest.fixture()
def admin_queue_env(tmp_path, monkeypatch):
    yield from test_civic.civic_env.__wrapped__(tmp_path, monkeypatch)


def test_worker_applications_queue_pagination_is_stable_on_tied_timestamps(admin_queue_env):
    client, factory = admin_queue_env
    mayor = test_civic.account(factory, "queue-mayor-apps", "admin")
    tied_ts = 1_750_000_000

    earlier_uid = test_civic.account(factory, "app-earlier")
    later_uid = test_civic.account(factory, "app-later")
    approved_uid = test_civic.account(factory, "app-approved")
    tied_uids = [test_civic.account(factory, f"app-tied-{idx:02d}") for idx in range(35)]

    with factory() as db:
        db.add(
            WorkerApplication(
                user_id=earlier_uid,
                nid_image_url="https://example.com/nid-earlier.png",
                status="pending",
                submitted_at=tied_ts - 10,
            )
        )
        for uid in tied_uids:
            db.add(
                WorkerApplication(
                    user_id=uid,
                    nid_image_url=f"https://example.com/nid-{uid}.png",
                    status="pending",
                    submitted_at=tied_ts,
                )
            )
        db.add(
            WorkerApplication(
                user_id=later_uid,
                nid_image_url="https://example.com/nid-later.png",
                status="pending",
                submitted_at=tied_ts + 10,
            )
        )
        db.add(
            WorkerApplication(
                user_id=approved_uid,
                nid_image_url="https://example.com/nid-approved.png",
                status="approved",
                submitted_at=tied_ts,
            )
        )
        db.commit()

    test_civic.sign_in(client, factory, mayor)

    def fetch_all_pending():
        page1 = client.get("/api/v1/admin/worker-applications?status=pending&offset=0")
        page2 = client.get("/api/v1/admin/worker-applications?status=pending&offset=30")
        assert page1.status_code == 200 and page2.status_code == 200
        rows1, rows2 = page1.json(), page2.json()
        assert len(rows1) == 30
        assert len(rows2) == 7
        return rows1 + rows2

    first_pass = fetch_all_pending()
    second_pass = fetch_all_pending()
    third_pass = fetch_all_pending()

    expected_order = [earlier_uid, *sorted(tied_uids), later_uid]
    actual_ids = [row["user_id"] for row in first_pass]
    assert len(actual_ids) == len(set(actual_ids)) == 37
    assert actual_ids == expected_order
    assert [row["user_id"] for row in second_pass] == actual_ids
    assert [row["user_id"] for row in third_pass] == actual_ids

    # Response shape and status filter remain preserved.
    assert set(first_pass[0].keys()) == {
        "user_id",
        "name",
        "email",
        "status",
        "has_nid_number",
        "nid_image_url",
        "submitted_at",
    }
    approved = client.get("/api/v1/admin/worker-applications?status=approved&offset=0")
    assert approved.status_code == 200
    assert [row["user_id"] for row in approved.json()] == [approved_uid]


def test_moderation_queue_pagination_is_stable_on_tied_timestamps(admin_queue_env):
    client, factory = admin_queue_env
    mayor = test_civic.account(factory, "queue-mayor-mod", "admin")
    subject = test_civic.account(factory, "mod-subject")
    tied_ts = 1_750_000_000

    with factory() as db:
        complaint = Complaint(
            author_id=subject,
            category_code="blocked_drain",
            kind="complaint",
            title="Standing water at Mirpur 10",
            description="Waterlogging after heavy rain blocking the road.",
            address="Mirpur 10",
            latitude=23.8069,
            longitude=90.3687,
            status="open",
            created_at=tied_ts,
            updated_at=tied_ts,
        )
        db.add(complaint)
        db.flush()

        earlier_case = ModerationCase(
            subject_user_id=subject,
            complaint_id=complaint.id,
            source_key="mod-queue:earlier",
            kind="disliked_report",
            status="open",
            created_at=tied_ts - 10,
        )
        later_case = ModerationCase(
            subject_user_id=subject,
            complaint_id=complaint.id,
            source_key="mod-queue:later",
            kind="disliked_report",
            status="open",
            created_at=tied_ts + 10,
        )
        dismissed_case = ModerationCase(
            subject_user_id=subject,
            complaint_id=complaint.id,
            source_key="mod-queue:dismissed",
            kind="disliked_report",
            status="dismissed",
            created_at=tied_ts,
        )
        tied_cases = [
            ModerationCase(
                subject_user_id=subject,
                complaint_id=complaint.id,
                source_key=f"mod-queue:tied:{idx:02d}",
                kind="disliked_report",
                status="open",
                created_at=tied_ts,
            )
            for idx in range(35)
        ]
        db.add_all([earlier_case, *tied_cases, later_case, dismissed_case])
        db.commit()

        earlier_id = earlier_case.id
        later_id = later_case.id
        dismissed_id = dismissed_case.id
        tied_ids = [case.id for case in tied_cases]

    test_civic.sign_in(client, factory, mayor)

    def fetch_all_open():
        page1 = client.get("/api/v1/admin/moderation?status=open&offset=0")
        page2 = client.get("/api/v1/admin/moderation?status=open&offset=30")
        assert page1.status_code == 200 and page2.status_code == 200
        rows1, rows2 = page1.json(), page2.json()
        assert len(rows1) == 30
        assert len(rows2) == 7
        return rows1 + rows2

    first_pass = fetch_all_open()
    second_pass = fetch_all_open()
    third_pass = fetch_all_open()

    expected_order = [later_id, *sorted(tied_ids, reverse=True), earlier_id]
    actual_ids = [row["id"] for row in first_pass]
    assert len(actual_ids) == len(set(actual_ids)) == 37
    assert actual_ids == expected_order
    assert [row["id"] for row in second_pass] == actual_ids
    assert [row["id"] for row in third_pass] == actual_ids

    # Response shape and status filter remain preserved.
    assert set(first_pass[0].keys()) == {
        "id",
        "subject_user_id",
        "subject_name",
        "complaint_id",
        "kind",
        "status",
        "evidence",
        "votes",
    }
    dismissed = client.get("/api/v1/admin/moderation?status=dismissed&offset=0")
    assert dismissed.status_code == 200
    assert [row["id"] for row in dismissed.json()] == [dismissed_id]
