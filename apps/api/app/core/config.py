import ipaddress
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

API_ROOT = Path(__file__).resolve().parents[2]
REPO_ROOT = API_ROOT.parents[1] if len(API_ROOT.parents) > 1 else API_ROOT


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=REPO_ROOT / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    api_cors_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    ml_service_url: str = "http://127.0.0.1:8001"
    # Temporary classifier failures allowed per report before its job is marked failed.
    # The default spans about 11 hours of backoff, enough for an overnight outage.
    classification_max_attempts: int = Field(default=20, ge=1)
    readiness_timeout_seconds: float = Field(default=2.0, gt=0, le=10.0)
    environment: str = "development"
    database_url: str = "postgresql+psycopg://dubsibhai:local-dev-only@127.0.0.1:5432/dubsibhai"
    redis_url: str = "redis://localhost:6379/0"
    mongodb_url: str = "mongodb://localhost:27017/dubsibhai"
    mongodb_database: str = "dubsibhai"
    admin_email: str = ""
    admin_password: str = ""
    admin_name: str = "Mayor"
    media_directory: Path = API_ROOT / "media"
    media_draft_ttl_seconds: int = Field(default=86400, gt=0)
    auth_secret: str = "development-only-change-before-deployment"
    cookie_secure: bool = False
    session_idle_seconds: int = 1800
    session_absolute_seconds: int = 86400
    csrf_seconds: int = 3600
    google_client_id: str = ""
    frontend_url: str = "http://localhost:3000"
    trusted_proxy_cidrs: list[str] = []
    # Active reports per road where each of the map's three complaint colours starts.
    map_complaint_thresholds: list[int] = [1, 3, 6]
    # Admin zero-coverage unavailability alert settings (Asia/Dhaka 06:00-20:00).
    high_demand_window_minutes: int = 120
    high_demand_min_incidents: int = 3
    worker_unavailable_min_minutes: int = 60
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = False
    mail_from: str = "noreply@dubsibhai.local"

    @property
    def session_cookie(self) -> str:
        return "__Host-session" if self.cookie_secure else "session"

    @property
    def csrf_cookie(self) -> str:
        return "__Host-csrf" if self.cookie_secure else "csrf"

    @model_validator(mode="after")
    def validate_security(self):
        frontend = urlsplit(self.frontend_url)
        if (
            frontend.scheme not in {"http", "https"}
            or not frontend.hostname
            or frontend.username
            or frontend.password
            or frontend.query
            or frontend.fragment
            or frontend.path not in {"", "/"}
        ):
            raise ValueError("FRONTEND_URL must be an HTTP(S) origin without credentials or a path")
        if min(self.session_idle_seconds, self.session_absolute_seconds, self.csrf_seconds) <= 0:
            raise ValueError("Auth expiry settings must be positive")
        if self.environment == "production":
            if frontend.scheme != "https":
                raise ValueError("Production requires an HTTPS FRONTEND_URL")
            if (
                not self.cookie_secure
                or len(self.auth_secret) < 32
                or self.auth_secret.startswith("development")
            ):
                raise ValueError("Production requires secure cookies and a random AUTH_SECRET")
            if any(not origin.startswith("https://") for origin in self.api_cors_origins):
                raise ValueError("Production requires explicit HTTPS frontend origins")
            if "local-dev-only" in self.database_url or self.smtp_host == "localhost":
                raise ValueError("Production requires a configured database and mail server")
        thresholds = self.map_complaint_thresholds
        if (
            len(thresholds) != 3
            or thresholds[0] != 1
            or not thresholds[0] < thresholds[1] < thresholds[2]
        ):
            raise ValueError(
                "MAP_COMPLAINT_THRESHOLDS must be three ascending numbers starting at 1"
            )
        if (
            self.high_demand_window_minutes <= 0
            or self.high_demand_min_incidents <= 0
            or self.worker_unavailable_min_minutes <= 0
        ):
            raise ValueError("Worker availability alert settings must be positive integers")
        for cidr in self.trusted_proxy_cidrs:
            ipaddress.ip_network(cidr)
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
