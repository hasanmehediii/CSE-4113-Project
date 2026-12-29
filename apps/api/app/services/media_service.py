"""Ownership, publication, access control, and safe cleanup for uploaded media files."""

from __future__ import annotations

import re

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.civic import (
    Complaint,
    ComplaintImage,
    FalseReport,
    MediaUpload,
    Resolution,
    ResolutionVote,
    now,
)

MEDIA_FILENAME_RE = re.compile(r"^[a-f0-9]{32}\.(?:jpg|png|webp|webm|ogg|m4a|wav)$")


def extract_media_filename(url: str) -> str | None:
    """Return the validated filename for a local `/media/<name>` URL, or None."""
    if not url.startswith("/media/"):
        return None
    filename = url.removeprefix("/media/")
    if not MEDIA_FILENAME_RE.fullmatch(filename):
        return None
    return filename


def register_upload(db: Session, owner_id: str, filename: str, kind: str) -> MediaUpload:
    """Record a newly uploaded draft file owned by the uploader."""
    row = MediaUpload(
        filename=filename,
        owner_id=owner_id,
        kind=kind,
        created_at=now(),
        published_at=None,
        complaint_id=None,
    )
    db.add(row)
    db.flush()
    return row


def claim_media_uploads(
    db: Session,
    user_id: str,
    urls: list[str],
    *,
    kind: str,
    complaint_id: str | None = None,
) -> None:
    """Verify ownership, kind, and disk presence of local `/media/` attachments and publish them."""
    media_dir = get_settings().media_directory
    timestamp = now()
    for url in urls:
        if not url.startswith("/media/"):
            continue
        filename = extract_media_filename(url)
        if not filename:
            raise HTTPException(422, "Invalid media reference")
        upload = db.scalar(
            select(MediaUpload).where(MediaUpload.filename == filename).with_for_update()
        )
        if upload is None:
            raise HTTPException(422, "Uploaded file was not found; please upload it again")
        if upload.owner_id != user_id:
            raise HTTPException(403, "You can only attach files that you uploaded")
        if upload.kind != kind:
            raise HTTPException(422, "Uploaded file type does not match this field")
        if not (media_dir / filename).is_file():
            raise HTTPException(422, "Uploaded file is no longer available; please upload it again")
        if upload.published_at is None:
            upload.published_at = timestamp
        if complaint_id and upload.complaint_id is None:
            upload.complaint_id = complaint_id


def is_referenced_media(db: Session, url: str) -> bool:
    """Return True if a `/media/...` URL is referenced by any published report or review record."""
    if db.scalar(select(ComplaintImage.id).where(ComplaintImage.url == url).limit(1)):
        return True
    if db.scalar(select(Complaint.id).where(Complaint.voice_note == url).limit(1)):
        return True
    if db.scalar(select(FalseReport.complaint_id).where(FalseReport.image_url == url).limit(1)):
        return True
    if db.scalar(select(Resolution.id).where(Resolution.image_url == url).limit(1)):
        return True
    return bool(
        db.scalar(
            select(ResolutionVote.resolution_id).where(ResolutionVote.image_url == url).limit(1)
        )
    )


def prune_abandoned_uploads(
    db: Session,
    *,
    max_age_seconds: int | None = None,
    current_time: int | None = None,
) -> int:
    """Delete expired unpublished uploads and their files while preserving published evidence."""
    settings = get_settings()
    ttl = settings.media_draft_ttl_seconds if max_age_seconds is None else max_age_seconds
    ts = now() if current_time is None else current_time
    cutoff = ts - ttl

    # A report may be claiming a draft right now. Skip its lock and hold our
    # own locks until commit so no new claim can race with unlinking the file.
    stale = db.scalars(
        select(MediaUpload)
        .where(
            MediaUpload.published_at.is_(None),
            MediaUpload.created_at <= cutoff,
        )
        .with_for_update(skip_locked=True)
    ).all()

    removed = 0
    for upload in stale:
        url = f"/media/{upload.filename}"
        if is_referenced_media(db, url):
            # Defense in depth: never delete a file referenced by existing report evidence.
            upload.published_at = ts
            continue
        db.delete(upload)
        (settings.media_directory / upload.filename).unlink(missing_ok=True)
        removed += 1
    db.flush()
    return removed
