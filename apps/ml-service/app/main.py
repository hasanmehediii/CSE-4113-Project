import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse

from app.api.classify import router as classify_router
from app.api.health import router
from app.api.road_forecast import router as road_forecast_router
from app.api.road_risk import router as road_risk_router
from app.api.speech import router as speech_router
from app.api.urgency import router as urgency_router
from app.core.config import get_settings
from app.core.diagnostics import describe_load_failure
from app.models.classifier import ComplaintClassifier
from app.models.road_forecast import RoadForecastModel
from app.models.road_risk import RoadRiskModel
from app.models.urgency import train_urgency_model


def load_model(application: FastAPI, kind: str, loader, path: Path) -> None:
    """Load one artifact; keep the other model and liveness independent of failures."""
    setattr(application.state, kind, None)
    setattr(application.state, f"{kind}_error", None)
    try:
        setattr(application.state, kind, loader(path))
    except Exception as error:
        detail = describe_load_failure(kind, path, error)
        setattr(application.state, f"{kind}_error", detail)
        logging.getLogger(__name__).exception(detail)


@asynccontextmanager
async def lifespan(application: FastAPI):
    settings = get_settings()
    application.state.speech_slots = asyncio.Semaphore(settings.speech_max_concurrency)
    load_model(application, "road_risk", RoadRiskModel.load, settings.road_risk_model_path)
    load_model(
        application, "road_forecast", RoadForecastModel.load, settings.road_forecast_model_path
    )
    load_model(application, "classifier", ComplaintClassifier.load, settings.model_path)
    application.state.urgency = None
    try:
        application.state.urgency = train_urgency_model()
    except Exception:
        logging.getLogger(__name__).exception("Could not train the demo urgency model")
    yield
    application.state.classifier = None
    application.state.road_risk = None
    application.state.road_forecast = None
    application.state.urgency = None


app = FastAPI(
    title=get_settings().app_name,
    description="Internal complaint classification and synthetic Dhaka road-risk inference.",
    version="0.1.0",
    lifespan=lifespan,
)
app.include_router(router)
app.include_router(classify_router)
app.include_router(road_risk_router)
app.include_router(road_forecast_router)
app.include_router(speech_router)
app.include_router(urgency_router)


@app.get("/", include_in_schema=False)
def root() -> FileResponse:
    """Browser-friendly model overview and classification playground."""
    return FileResponse(Path(__file__).parent / "static" / "index.html", media_type="text/html")
