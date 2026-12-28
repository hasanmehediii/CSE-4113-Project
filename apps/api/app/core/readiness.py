"""Bounded readiness probes for essential API dependencies (PostgreSQL and Redis)."""

from __future__ import annotations

from contextlib import suppress

from fastapi import Request
from fastapi.responses import JSONResponse
from redis import Redis
from redis.exceptions import RedisError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import get_settings
from app.db.session import session_factory


def check_database(timeout_seconds: float) -> bool:
    """Return True if the relational database answers SELECT 1 within the deadline."""
    try:
        with session_factory()() as db:
            bind = db.get_bind()
            if bind is not None and bind.dialect.name == "postgresql":
                timeout_ms = max(1, int(timeout_seconds * 1000))
                db.execute(text(f"SET LOCAL statement_timeout = {timeout_ms}"))
            db.execute(text("SELECT 1")).scalar()
        return True
    except (SQLAlchemyError, OSError, TimeoutError):
        return False


def check_redis(request: Request, timeout_seconds: float) -> bool:
    """Return True if Redis responds to PING within the deadline."""
    limiter = getattr(request.app.state, "limiter", None)
    existing_client = getattr(limiter, "redis", None)
    if existing_client is not None and hasattr(existing_client, "ping"):
        try:
            return bool(existing_client.ping())
        except (RedisError, OSError, TimeoutError):
            return False

    client = None
    try:
        client = Redis.from_url(
            get_settings().redis_url,
            socket_connect_timeout=timeout_seconds,
            socket_timeout=timeout_seconds,
        )
        return bool(client.ping())
    except (RedisError, OSError, TimeoutError):
        return False
    finally:
        if client is not None:
            with suppress(RedisError, OSError):
                client.close()


def readiness_response(request: Request) -> JSONResponse:
    """Evaluate essential dependencies and return 200 when ready or 503 otherwise.

    Connection URLs, credentials, and exception details are never exposed in responses.
    """
    timeout_seconds = get_settings().readiness_timeout_seconds
    db_ok = check_database(timeout_seconds)
    redis_ok = check_redis(request, timeout_seconds)
    ready = db_ok and redis_ok
    payload = {
        "status": "ready" if ready else "not_ready",
        "service": "dubsibhai-api",
        "checks": {
            "database": "ok" if db_ok else "unavailable",
            "redis": "ok" if redis_ok else "unavailable",
        },
    }
    return JSONResponse(
        status_code=200 if ready else 503,
        content=payload,
        headers={"Cache-Control": "no-store"},
    )
