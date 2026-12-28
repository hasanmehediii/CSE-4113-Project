import mimetypes
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import router
from app.core.config import get_settings
from app.core.rate_limit import get_limiter
from app.core.readiness import readiness_response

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
app.mount("/media", StaticFiles(directory=settings.media_directory, check_dir=False), name="media")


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
