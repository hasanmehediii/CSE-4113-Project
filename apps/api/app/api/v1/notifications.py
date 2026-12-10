import asyncio
import json

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse

from app.core.dependencies import CurrentUser, Database, require_csrf
from app.services import notification_service as service

router = APIRouter(
    prefix="/me/notifications",
    tags=["Notifications"],
    dependencies=[Depends(require_csrf)],
)


@router.get("")
def notifications(
    user: CurrentUser,
    db: Database,
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    unread_only: bool = False,
):
    return service.list_notifications(
        db,
        user.id,
        limit=limit,
        offset=offset,
        unread_only=unread_only,
    )


@router.patch("/{notification_id}/read")
def mark_read(notification_id: str, user: CurrentUser, db: Database):
    return service.mark_notification_read(db, user.id, notification_id)


@router.post("/read-all")
def mark_all_read(user: CurrentUser, db: Database):
    return service.mark_all_notifications_read(db, user.id)


@router.get("/stream")
async def stream(
    request: Request,
    user: CurrentUser,
    db: Database,
    once: bool = Query(default=False, include_in_schema=False),
):
    initial = {
        "unread_count": service.unread_count(db, user.id),
        "account_id": user.id,
    }
    entry = service.broker.subscribe(user.id)
    _, queue = entry

    async def events():
        try:
            yield f"event: snapshot\ndata: {json.dumps(initial)}\n\n"
            if once:
                return
            while True:
                if await request.is_disconnected():
                    break
                try:
                    payload = await asyncio.wait_for(queue.get(), timeout=20.0)
                    yield f"event: notification\ndata: {json.dumps(payload)}\n\n"
                except TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            service.broker.unsubscribe(user.id, entry)

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-store",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
