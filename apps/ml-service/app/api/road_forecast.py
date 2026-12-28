from fastapi import APIRouter, Request
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from app.core.diagnostics import require_model

router = APIRouter(prefix="/road-forecast", tags=["Road forecast"])


class Observation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    observed: bool
    age_hours: float = Field(ge=0, le=24, allow_inf_nan=False)


class RoadInputs(BaseModel):
    """What was known when the forecast was issued; omit anything that was not."""

    model_config = ConfigDict(extra="forbid")
    traffic: Observation | None = None
    waterlogging: Observation | None = None
    rain_1h: float | None = Field(default=None, ge=0, le=500, allow_inf_nan=False)
    rain_3h: float | None = Field(default=None, ge=0, le=1500, allow_inf_nan=False)


class ForecastRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    issued_at: AwareDatetime
    roads: dict[str, RoadInputs] = Field(default_factory=dict, max_length=200)


@router.post("/predict")
def predict(payload: ForecastRequest, request: Request):
    model = require_model(request, "road_forecast")
    return model.predict(
        payload.issued_at, {road: inputs.model_dump() for road, inputs in payload.roads.items()}
    )


@router.get("/model")
def model_info(request: Request):
    return require_model(request, "road_forecast").metadata
