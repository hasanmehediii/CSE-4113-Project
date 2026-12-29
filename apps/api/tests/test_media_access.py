"""Regression tests for draft media privacy, ownership enforcement, publication, and cleanup (issue #58)."""

import pytest

from app.api.v1 import media as media_api
from app.core.config import get_settings
from app.models.civic import Complaint, ComplaintImage, MediaUpload, now
from app.services.media_service import prune_abandoned_uploads
from tests import test_civic

JPEG_BYTES = b"\xff\xd8\xff\xe0draft-photo-payload"
WEBM_BYTES = b"\x1a\x45\xdf\xa3draft-voice-payload"


@pytest.fixture()
def media_env(tmp_path, monkeypatch):
    monkeypatch.setattr(
        media_api,
        "transcribe",
        lambda content, language: {"text": "Mirpur road flooded", "language": "en"},
    )
    yield from test_civic.civic_env.__wrapped__(tmp_path, monkeypatch)


def _upload_photo(client, payload=JPEG_BYTES) -> str:
    resp = client.post(
        "/api/v1/media",
        headers=test_civic.headers(client),
        files={"file": ("photo.jpg", payload, "image/jpeg")},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["url"]


def _upload_voice(client, payload=WEBM_BYTES) -> str:
    resp = client.post(
        "/api/v1/media/voice?language=en",
        headers=test_civic.headers(client),
        files={"file": ("note.webm", payload, "audio/webm")},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["url"]


def test_draft_media_is_private_cross_account_attachment_blocked_and_public_after_publish(
    media_env,
):
    client, factory = media_env
    alice = test_civic.account(factory, "media-alice")
    bob = test_civic.account(factory, "media-bob")

    # Alice uploads a draft photo and a draft voice note.
    test_civic.sign_in(client, factory, alice)
    photo_url = _upload_photo(client)
    voice_url = _upload_voice(client)

    # Alice (uploader) can preview her own draft photo and voice note with private no-store caching.
    own_photo = client.get(photo_url)
    assert own_photo.status_code == 200
    assert own_photo.content == JPEG_BYTES
    assert "no-store" in own_photo.headers.get("cache-control", "")

    own_voice = client.get(voice_url)
    assert own_voice.status_code == 200
    assert own_voice.content == WEBM_BYTES
    assert own_voice.headers.get("content-type", "").startswith("audio/webm")
    assert "no-store" in own_voice.headers.get("cache-control", "")

    # Anonymous client cannot read unpublished photo or voice note.
    client.cookies.clear()
    assert client.get(photo_url).status_code == 401
    assert client.get(voice_url).status_code == 401

    # Second account (Bob) cannot read Alice's unpublished photo or voice note.
    test_civic.sign_in(client, factory, bob)
    assert client.get(photo_url).status_code == 403
    assert client.get(voice_url).status_code == 403

    # Bob cannot attach Alice's photo or voice note to his own complaint.
    cross_photo = client.post(
        "/api/v1/complaints",
        headers=test_civic.headers(client),
        json=test_civic.payload(images=[photo_url]),
    )
    assert cross_photo.status_code == 403

    cross_voice = client.post(
        "/api/v1/complaints",
        headers=test_civic.headers(client),
        json=test_civic.payload(voice_note=voice_url),
    )
    assert cross_voice.status_code == 403

    # Attaching an unknown / non-existent upload is rejected.
    unknown_photo = client.post(
        "/api/v1/complaints",
        headers=test_civic.headers(client),
        json=test_civic.payload(images=["/media/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg"]),
    )
    assert unknown_photo.status_code == 422

    # Alice submits her complaint with both draft files -> both become published in the transaction.
    test_civic.sign_in(client, factory, alice)
    created = client.post(
        "/api/v1/complaints",
        headers=test_civic.headers(client),
        json=test_civic.payload(images=[photo_url], voice_note=voice_url),
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["images"] == [photo_url]
    assert body["voice_note"] == voice_url

    # After publication, anonymous visitors can view the photo and play back the voice note.
    client.cookies.clear()
    pub_photo = client.get(photo_url)
    assert pub_photo.status_code == 200
    assert pub_photo.content == JPEG_BYTES

    pub_voice = client.get(voice_url)
    assert pub_voice.status_code == 200
    assert pub_voice.content == WEBM_BYTES
    assert pub_voice.headers.get("content-type", "").startswith("audio/webm")

    # Second account (Bob) can also view published evidence.
    test_civic.sign_in(client, factory, bob)
    assert client.get(photo_url).status_code == 200
    assert client.get(voice_url).status_code == 200


def test_missing_file_on_disk_rejected_and_cleanup_preserves_published_evidence(media_env):
    client, factory = media_env
    alice = test_civic.account(factory, "media-cleanup-alice")
    media_dir = get_settings().media_directory

    test_civic.sign_in(client, factory, alice)
    missing_url = _upload_photo(client)
    missing_name = missing_url.removeprefix("/media/")
    (media_dir / missing_name).unlink()

    # Attaching a file missing from disk is rejected with 422.
    resp = client.post(
        "/api/v1/complaints",
        headers=test_civic.headers(client),
        json=test_civic.payload(images=[missing_url]),
    )
    assert resp.status_code == 422

    # Upload 3 files: one published, one fresh draft, one expired abandoned draft.
    published_url = _upload_photo(client)
    published_name = published_url.removeprefix("/media/")
    created = client.post(
        "/api/v1/complaints",
        headers=test_civic.headers(client),
        json=test_civic.payload(images=[published_url]),
    )
    assert created.status_code == 201

    fresh_draft_url = _upload_photo(client)
    fresh_draft_name = fresh_draft_url.removeprefix("/media/")

    abandoned_draft_url = _upload_voice(client)
    abandoned_draft_name = abandoned_draft_url.removeprefix("/media/")

    # Seed a legacy referenced photo (no MediaUpload row, as before migration) to confirm it stays public.
    legacy_name = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg"
    (media_dir / legacy_name).write_bytes(JPEG_BYTES)
    base_ts = now()
    with factory() as db:
        legacy_complaint = Complaint(
            author_id=alice,
            category_code="blocked_drain",
            kind="complaint",
            title="Legacy complaint with photo",
            description="Waterlogging photo from before media tracking.",
            address="Dhanmondi 12",
            latitude=23.751,
            longitude=90.375,
            status="open",
            created_at=base_ts - 200_000,
            updated_at=base_ts - 200_000,
        )
        db.add(legacy_complaint)
        db.flush()
        db.add(ComplaintImage(complaint_id=legacy_complaint.id, url=f"/media/{legacy_name}"))

        # Age the abandoned draft and published file beyond the 24h TTL.
        db.get(MediaUpload, abandoned_draft_name).created_at = base_ts - 100_000
        db.get(MediaUpload, published_name).created_at = base_ts - 100_000
        db.commit()

        removed = prune_abandoned_uploads(db, max_age_seconds=86400, current_time=base_ts)
        db.commit()

    assert removed == 1
    assert not (media_dir / abandoned_draft_name).exists()
    assert (media_dir / fresh_draft_name).is_file()
    assert (media_dir / published_name).is_file()
    assert (media_dir / legacy_name).is_file()

    # Published and legacy evidence remain publicly readable; abandoned draft is gone (404).
    client.cookies.clear()
    assert client.get(published_url).status_code == 200
    assert client.get(f"/media/{legacy_name}").status_code == 200
    assert client.get(abandoned_draft_url).status_code == 404
