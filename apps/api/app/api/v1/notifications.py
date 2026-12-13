from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select

from app.core.dependencies import CurrentUser, Database, require_csrf
from app.models.civic import Notification, now

router = APIRouter(
    prefix="/notifications",
    tags=["Notifications"],
    dependencies=[Depends(require_csrf)],
)


def _serialize(row: Notification) -> dict:
    return {
        "id": row.id,
        "event_kind": row.event_kind,
        "complaint_id": row.complaint_id,
        "created_at": row.created_at,
        "read_at": row.read_at,
    }


@router.get("")
def list_notifications(
    user: CurrentUser,
    db: Database,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    rows = db.scalars(
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    total = int(
        db.scalar(
            select(func.count())
            .select_from(Notification)
            .where(Notification.user_id == user.id)
        )
        or 0
    )
    unread_count = int(
        db.scalar(
            select(func.count())
            .select_from(Notification)
            .where(Notification.user_id == user.id, Notification.read_at.is_(None))
        )
        or 0
    )
    return {
        "items": [_serialize(row) for row in rows],
        "unread_count": unread_count,
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.patch("/{notification_id}/read")
def mark_read(notification_id: str, user: CurrentUser, db: Database):
    row = db.scalar(
        select(Notification)
        .where(Notification.id == notification_id, Notification.user_id == user.id)
        .with_for_update()
    )
    if not row:
        raise HTTPException(404, "Notification not found")
    if row.read_at is None:
        row.read_at = now()
        db.flush()
    return _serialize(row)
