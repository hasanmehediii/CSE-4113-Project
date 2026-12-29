import mimetypes
import time
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import select

from app.api.v1.router import router
from app.core.config import get_settings
from app.core.dependencies import Database
from app.core.rate_limit import get_limiter
from app.core.readiness import readiness_response
from app.core.security import digest
from app.models.civic import MediaUpload
from app.models.user import AuthSession, User
from app.services.media_service import MEDIA_FILENAME_RE, is_referenced_media

settings = get_settings()
app = FastAPI(
    title="DubsiBhai API",
    description="Core application for urban waterlogging and drainage management in Dhaka.",
    version="0.1.0",
)
app.state.limiter = get_limiter()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.api_cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-CSRF-Token"],
)
app.include_router(router)
# Serve recorded voice notes as audio so browsers can play them.
for extension, media_type in (
    (".webm", "audio/webm"),
    (".ogg", "audio/ogg"),
    (".m4a", "audio/mp4"),
    (".wav", "audio/wav"),
):
    mimetypes.add_type(media_type, extension)


def _optional_authenticated_user(request: Request, db: Database) -> User | None:
    current_settings = get_settings()
    token = request.cookies.get(current_settings.session_cookie, "")
    if not token:
        return None
    ts = int(time.time())
    session = db.scalar(select(AuthSession).where(AuthSession.token_hash == digest(token)))
    if (
        not session
        or session.revoked
        or session.expires_at <= ts
        or (session.last_seen_at + current_settings.session_idle_seconds <= ts)
    ):
        return None
    user = db.get(User, session.user_id)
    if not user or not user.is_active:
        return None
    return user


@app.get("/media/{filename}", include_in_schema=False)
def serve_media(filename: str, request: Request, db: Database) -> FileResponse:
    """Serve published report evidence publicly and keep draft uploads private to their uploader."""
    if not MEDIA_FILENAME_RE.fullmatch(filename):
        raise HTTPException(404, "Media not found")

    upload = db.get(MediaUpload, filename)
    headers: dict[str, str] = {}
    if upload is not None:
        if upload.published_at is None:
            user = _optional_authenticated_user(request, db)
            if user is None:
                raise HTTPException(401, "Authentication required")
            if user.id != upload.owner_id:
                raise HTTPException(403, "Draft media is private to its uploader")
            headers["Cache-Control"] = "private, no-store"
    elif not is_referenced_media(db, f"/media/{filename}"):
        raise HTTPException(404, "Media not found")

    path = get_settings().media_directory / filename
    if not path.is_file():
        raise HTTPException(404, "Media not found")
    media_type, _ = mimetypes.guess_type(path.name)
    return FileResponse(path, media_type=media_type, headers=headers)


@app.middleware("http")
async def auth_response_headers(request, call_next):
    response = await call_next(request)
    if request.url.path.startswith(
        ("/api/v1/auth", "/api/v1/admin", "/api/v1/me", "/api/v1/workers", "/api/v1/notifications")
    ):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.get("/health", tags=["Health"])
def health() -> dict[str, str]:
    """Process liveness only; use /ready for PostgreSQL and Redis dependency checks."""
    return {"status": "ok", "service": "dubsibhai-api"}


@app.get("/ready", tags=["Health"])
def ready(request: Request) -> JSONResponse:
    """Readiness probe verifying PostgreSQL and Redis connectivity within short deadlines."""
    return readiness_response(request)


@app.get("/", include_in_schema=False)
def root() -> FileResponse:
    """Browser-friendly service overview; health and API routes still return JSON."""
    return FileResponse(Path(__file__).parent / "static" / "index.html", media_type="text/html")
