from threading import Event

from fastapi.testclient import TestClient
from redis.exceptions import ConnectionError as RedisConnectionError
from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import sessionmaker

from app.core import readiness
from app.core.config import get_settings
from app.main import app

client = TestClient(app)


class _FakeRedis:
    def __init__(
        self, *, healthy: bool = True, error_msg: str = "redis://secret-host:6379/0 refused"
    ):
        self.healthy = healthy
        self.error_msg = error_msg

    def ping(self) -> bool:
        if not self.healthy:
            raise RedisConnectionError(self.error_msg)
        return True


class _FakeLimiter:
    def __init__(self, redis_client):
        self.redis = redis_client


def test_health_routes():
    for path in ("/health", "/api/v1/health"):
        response = client.get(path)
        assert response.status_code == 200
        assert response.json() == {"status": "ok", "service": "dubsibhai-api"}


def test_ready_routes_succeed_fail_and_recover_without_leaking_details(monkeypatch):
    engine = create_engine("sqlite:///:memory:")
    healthy_factory = sessionmaker(engine, expire_on_commit=False)

    class _FailingSession:
        def __enter__(self):
            raise OperationalError(
                "SELECT 1",
                {},
                Exception("postgresql://dubsibhai:super-secret@db.internal:5432/dubsibhai"),
            )

        def __exit__(self, exc_type, exc, tb):
            return False

    fake_redis = _FakeRedis(healthy=True)
    monkeypatch.setattr(app.state, "limiter", _FakeLimiter(fake_redis))
    monkeypatch.setattr(readiness, "session_factory", lambda: healthy_factory)

    # 1. Both PostgreSQL and Redis healthy -> 200 ready on both /ready and /api/v1/ready.
    for path in ("/ready", "/api/v1/ready"):
        response = client.get(path)
        assert response.status_code == 200
        assert response.headers.get("cache-control") == "no-store"
        assert response.json() == {
            "status": "ready",
            "service": "dubsibhai-api",
            "checks": {"database": "ok", "redis": "ok"},
        }

    # 2. Disconnect database -> /ready returns 503 without leaking DSN/password; /health stays 200.
    monkeypatch.setattr(readiness, "session_factory", lambda: _FailingSession)
    for path in ("/ready", "/api/v1/ready"):
        response = client.get(path)
        assert response.status_code == 503
        assert response.json() == {
            "status": "not_ready",
            "service": "dubsibhai-api",
            "checks": {"database": "unavailable", "redis": "ok"},
        }
        assert "super-secret" not in response.text
        assert "db.internal" not in response.text
    assert client.get("/health").status_code == 200

    # 3. Reconnect database, disconnect Redis -> /ready returns 503 without leaking Redis host; /health stays 200.
    monkeypatch.setattr(readiness, "session_factory", lambda: healthy_factory)
    fake_redis.healthy = False
    for path in ("/ready", "/api/v1/ready"):
        response = client.get(path)
        assert response.status_code == 503
        assert response.json() == {
            "status": "not_ready",
            "service": "dubsibhai-api",
            "checks": {"database": "ok", "redis": "unavailable"},
        }
        assert "secret-host" not in response.text
        assert "6379" not in response.text
    assert client.get("/health").status_code == 200

    # 4. Reconnect Redis -> /ready recovers to 200.
    fake_redis.healthy = True
    response = client.get("/ready")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ready",
        "service": "dubsibhai-api",
        "checks": {"database": "ok", "redis": "ok"},
    }
    engine.dispose()


def test_ready_bounds_stalled_connections_and_recovers(monkeypatch):
    release = Event()
    monkeypatch.setattr(get_settings(), "readiness_timeout_seconds", 0.2)
    monkeypatch.setattr(readiness, "check_database", lambda timeout: release.wait(3))
    monkeypatch.setattr(readiness, "check_redis", lambda request, timeout: True)
    try:
        response = client.get("/ready")
        assert response.status_code == 503
        assert response.json()["checks"] == {"database": "unavailable", "redis": "ok"}
        assert client.get("/health").status_code == 200
    finally:
        release.set()
    readiness._pending["database"].result(timeout=1)
    assert client.get("/ready").status_code == 200


def test_openapi():
    response = client.get("/openapi.json")
    assert response.status_code == 200
    assert response.json()["info"]["title"] == "DubsiBhai API"


def test_cors_allows_local_frontend():
    response = client.options(
        "/api/v1/health",
        headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET"},
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_cors_rejects_unknown_origin():
    response = client.options(
        "/api/v1/health",
        headers={"Origin": "https://untrusted.example", "Access-Control-Request-Method": "GET"},
    )
    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers
