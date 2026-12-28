from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[4]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=REPO_ROOT / ".env", env_file_encoding="utf-8", extra="ignore", env_prefix="ML_"
    )

    app_name: str = "DubsiBhai ML Service"
    model_path: Path = REPO_ROOT / "apps/ml-service/weights/classifier.joblib"
    road_risk_model_path: Path = REPO_ROOT / "apps/ml-service/weights/road-risk.joblib"
    road_forecast_model_path: Path = REPO_ROOT / "apps/ml-service/weights/road-forecast.joblib"
    # Open-source Whisper speech-to-text (faster-whisper, MIT). "small" handles Bangla and
    # English on CPU; "base" is faster but weaker in Bangla. Downloaded once on first use.
    whisper_model: str = "small"
    whisper_download_root: Path = REPO_ROOT / "apps/ml-service/weights/whisper"
    voice_note_max_seconds: int = 120
    # Recordings buffered and transcribed at once per process; others wait this long, then get 503.
    speech_max_concurrency: int = Field(default=2, ge=1)
    speech_admission_seconds: float = Field(default=2, ge=0, le=30)


@lru_cache
def get_settings() -> Settings:
    return Settings()
