"""Persistent complaint-status notifications and live SSE pub/sub delivery."""

from __future__ import annotations

import asyncio
import threading
from collections import defaultdict
from typing import Any

from fastapi import HTTPException
from sqlalchemy import event as sa_event
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.models.civic import Complaint, Notification, now
from app.models.user import User

NOTIFICATION_COPY: dict[str, tuple[str, str, str, str]] = {
    "submitted": (
        "Complaint submitted",
        "অভিযোগ জমা হয়েছে",
        "Your report \"{title}\" has been submitted and is now open for review.",
        "আপনার \"{title}\" অভিযোগটি জমা হয়েছে এবং এখন পর্যালোচনার জন্য খোলা আছে।",
    ),
    "assigned": (
        "Worker assigned",
        "কর্মী নিয়োগ করা হয়েছে",
        "A field worker has been assigned to \"{title}\".",
        "\"{title}\" অভিযোগটির জন্য একজন মাঠকর্মী নিয়োগ করা হয়েছে।",
    ),
    "in_progress": (
        "Work in progress",
        "কাজ চলছে",
        "The assigned worker has started working on \"{title}\".",
        "নিয়োগকৃত কর্মী \"{title}\" অভিযোগটির কাজ শুরু করেছেন।",
    ),
    "completed": (
        "Work completed — awaiting confirmation",
        "কাজ শেষ — যাচাইয়ের অপেক্ষায়",
        "Completion has been submitted for \"{title}\". Community confirmation is now open.",
        "\"{title}\" অভিযোগটির কাজ সম্পন্ন হিসেবে জমা দেওয়া হয়েছে। এখন নাগরিক যাচাইয়ের অপেক্ষায় আছে।",
    ),
    "resolved": (
        "Complaint resolved",
        "অভিযোগ সমাধান হয়েছে",
        "Community confirmation is complete and \"{title}\" is now marked resolved.",
        "নাগরিক যাচাই সম্পন্ন হয়েছে এবং \"{title}\" অভিযোগটি সমাধান হয়েছে হিসেবে চিহ্নিত হয়েছে।",
    ),
    "rejected": (
        "Report marked false",
        "অভিযোগ বাতিল করা হয়েছে",
        "\"{title}\" was marked false after review.",
        "পর্যালোচনার পর \"{title}\" অভিযোগটি অসত্য হিসেবে বাতিল করা হয়েছে।",
    ),
    "reopened": (
        "Complaint reopened",
        "অভিযোগ পুনরায় খোলা হয়েছে",
        "\"{title}\" has been reopened for follow-up action.",
        "পরবর্তী পদক্ষেপের জন্য \"{title}\" অভিযোগটি পুনরায় খোলা হয়েছে।",
    ),
}


class NotificationBroker:
    """Thread-safe in-process pub/sub broker for per-account SSE streams."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscribers: dict[str, set[tuple[asyncio.AbstractEventLoop, asyncio.Queue[dict[str, Any]]]]] = (
            defaultdict(set)
        )

    def subscribe(self, user_id: str) -> tuple[asyncio.AbstractEventLoop, asyncio.Queue[dict[str, Any]]]:
        loop = asyncio.get_running_loop()
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=64)
        entry = (loop, queue)
        with self._lock:
            self._subscribers[user_id].add(entry)
        return entry

    def unsubscribe(
        self, user_id: str, entry: tuple[asyncio.AbstractEventLoop, asyncio.Queue[dict[str, Any]]]
    ) -> None:
        with self._lock:
            subs = self._subscribers.get(user_id)
            if subs:
                subs.discard(entry)
                if not subs:
                    self._subscribers.pop(user_id, None)

    def publish(self, user_id: str, payload: dict[str, Any]) -> None:
        with self._lock:
            entries = list(self._subscribers.get(user_id, ()))
        for loop, queue in entries:
            if loop.is_closed():
                continue

            def _enqueue(q: asyncio.Queue[dict[str, Any]] = queue, item: dict[str, Any] = payload) -> None:
                if q.full():
                    try:
                        q.get_nowait()
                    except asyncio.QueueEmpty:
                        pass
                try:
                    q.put_nowait(item)
                except asyncio.QueueFull:
                    pass

            try:
                loop.call_soon_threadsafe(_enqueue)
            except RuntimeError:
                pass


broker = NotificationBroker()


def _trim_title(title: str, limit: int = 80) -> str:
    clean = " ".join(title.split()).strip()
    return clean if len(clean) <= limit else f"{clean[: limit - 1]}…"


def serialize_notification(row: Notification) -> dict[str, Any]:
    return {
        "id": row.id,
        "account_id": row.user_id,
        "complaint_id": row.complaint_id,
        "type": row.notification_type,
        "title": row.title_en,
        "title_en": row.title_en,
        "title_bn": row.title_bn,
        "text_en": row.body_en,
        "text_bn": row.body_bn,
        "read": row.read_at is not None,
        "read_at": row.read_at,
        "created_at": row.created_at,
    }


def _queue_after_commit(db: Session, user_id: str, payload: dict[str, Any]) -> None:
    pending = db.info.setdefault("_pending_notifications", [])
    pending.append((user_id, payload))
    if db.info.get("_notification_hook_installed"):
        return
    db.info["_notification_hook_installed"] = True

    @sa_event.listens_for(db, "after_commit")
    def _flush_after_commit(session: Session) -> None:
        items = session.info.pop("_pending_notifications", [])
        for uid, item in items:
            broker.publish(uid, item)

    @sa_event.listens_for(db, "after_rollback")
    def _clear_after_rollback(session: Session) -> None:
        session.info.pop("_pending_notifications", None)


def notify_complaint_status(
    db: Session,
    complaint: Complaint,
    notification_type: str,
    *,
    recipient_ids: list[str] | None = None,
) -> list[Notification]:
    if notification_type not in NOTIFICATION_COPY:
        raise ValueError(f"Unsupported notification type: {notification_type}")
    root_id = complaint.incident_id or complaint.id
    if recipient_ids is None:
        recipients = list(
            db.scalars(
                select(Complaint.author_id)
                .join(User, User.id == Complaint.author_id)
                .where(
                    or_(Complaint.id == root_id, Complaint.incident_id == root_id),
                    User.is_active.is_(True),
                )
                .distinct()
                .order_by(Complaint.author_id)
            ).all()
        )
    else:
        recipients = list(dict.fromkeys(recipient_ids))
    if not recipients:
        return []
    short_title = _trim_title(complaint.title)
    title_en, title_bn, body_en_tpl, body_bn_tpl = NOTIFICATION_COPY[notification_type]
    body_en = body_en_tpl.format(title=short_title)
    body_bn = body_bn_tpl.format(title=short_title)
    created: list[Notification] = []
    timestamp = now()
    for user_id in recipients:
        row = Notification(
            user_id=user_id,
            complaint_id=root_id,
            notification_type=notification_type,
            title_en=title_en,
            title_bn=title_bn,
            body_en=body_en,
            body_bn=body_bn,
            created_at=timestamp,
        )
        db.add(row)
        created.append(row)
    db.flush()
    for row in created:
        _queue_after_commit(db, row.user_id, serialize_notification(row))
    return created


def unread_count(db: Session, user_id: str) -> int:
    return int(
        db.scalar(
            select(func.count())
            .select_from(Notification)
            .where(Notification.user_id == user_id, Notification.read_at.is_(None))
        )
        or 0
    )


def list_notifications(
    db: Session,
    user_id: str,
    *,
    limit: int = 20,
    offset: int = 0,
    unread_only: bool = False,
) -> dict[str, Any]:
    base = select(Notification).where(Notification.user_id == user_id)
    count_query = select(func.count()).select_from(Notification).where(Notification.user_id == user_id)
    if unread_only:
        base = base.where(Notification.read_at.is_(None))
        count_query = count_query.where(Notification.read_at.is_(None))
    rows = db.scalars(
        base.order_by(Notification.created_at.desc(), Notification.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    total = int(db.scalar(count_query) or 0)
    return {
        "unread_count": unread_count(db, user_id),
        "total": total,
        "items": [serialize_notification(row) for row in rows],
    }


def mark_notification_read(db: Session, user_id: str, notification_id: str) -> dict[str, Any]:
    row = db.scalar(
        select(Notification)
        .where(Notification.id == notification_id, Notification.user_id == user_id)
        .with_for_update()
    )
    if not row:
        raise HTTPException(404, "Notification not found")
    if row.read_at is None:
        row.read_at = now()
        db.flush()
    return {
        "notification": serialize_notification(row),
        "unread_count": unread_count(db, user_id),
    }


def mark_all_notifications_read(db: Session, user_id: str) -> dict[str, Any]:
    timestamp = now()
    result = db.execute(
        update(Notification)
        .where(Notification.user_id == user_id, Notification.read_at.is_(None))
        .values(read_at=timestamp)
    )
    db.flush()
    return {"updated": int(result.rowcount or 0), "unread_count": 0}
