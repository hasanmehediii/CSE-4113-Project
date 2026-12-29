from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.models.urgency import MODEL_VERSION, UrgencyJob

router = APIRouter(prefix="/urgency", tags=["Urgency"])


class UrgencyBatch(BaseModel):
    jobs: list[UrgencyJob] = Field(min_length=1, max_length=256)


@router.post("/predict")
def predict(batch: UrgencyBatch, request: Request):
    model = getattr(request.app.state, "urgency", None)
    if model is None:
        raise HTTPException(503, "Urgency model unavailable")
    probabilities = model.predict_proba([job.features() for job in batch.jobs])[:, 1].tolist()
    return {"probabilities": probabilities, "model_version": MODEL_VERSION}
