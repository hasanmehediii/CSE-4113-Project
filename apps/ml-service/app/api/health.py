from fastapi import APIRouter, Request

from app.core.diagnostics import require_model

router = APIRouter(tags=["Health"])


@router.get("/health")
def health() -> dict[str, str]:
    """Process liveness; /ready checks the trained classifier."""
    return {"status": "ok", "service": "dubsibhai-ml-service"}


@router.get("/ready")
def ready(request: Request) -> dict[str, str]:
    """Ready means the classifier is loaded; road model status is reported, not required."""
    model = require_model(request, "classifier")

    def status(kind: str) -> str:
        if getattr(request.app.state, kind, None) is not None:
            return "loaded"
        return getattr(request.app.state, f"{kind}_error", None) or "unavailable"

    return {
        "status": "ready",
        "model_version": model.metadata["model_version"],
        "road_risk_model": status("road_risk"),
        "road_forecast_model": status("road_forecast"),
    }
