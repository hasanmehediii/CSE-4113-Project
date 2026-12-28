"""Explainable queue scores and a bounded call to the optional ML service."""

import json
from dataclasses import asdict, dataclass
from http.client import HTTPException
from math import isfinite
from time import monotonic
from urllib.request import Request, urlopen

RECENT_MINUTES = 30
EMERGENCY_SCORE = 100
SEVERE_CATEGORY = 90
MODEL_THRESHOLD = 0.65
MODEL_BATCH_SIZE = 256
MODEL_TIMEOUT_SECONDS = 1.0


@dataclass(frozen=True)
class UrgencyFeatures:
    severity: int
    reporters: int
    recent_road_reporters: int
    other_open_incidents: int
    verified: bool
    waiting_hours: int


def score_urgency(features, probability=None):
    score = features.severity
    reasons = []
    if features.severity >= SEVERE_CATEGORY:
        score = max(score, EMERGENCY_SCORE)
        reasons.append({"code": "severe_category"})
    if features.recent_road_reporters > 1:
        score += min(features.recent_road_reporters - 1, 8) * 3
        reasons.append(
            {
                "code": "recent_road_reporters",
                "count": features.recent_road_reporters,
                "minutes": RECENT_MINUTES,
            }
        )
    if features.reporters > 1:
        score += min(features.reporters - 1, 8) * 5
        reasons.append({"code": "incident_reporters", "count": features.reporters})
    if features.other_open_incidents:
        score += min(features.other_open_incidents, 5) * 3
        reasons.append({"code": "other_open_incidents", "count": features.other_open_incidents})
    if features.verified:
        score += 8
        reasons.append({"code": "verified"})
    if features.waiting_hours >= 2:
        score += min(features.waiting_hours // 2, 12)
        reasons.append({"code": "waiting_hours", "count": features.waiting_hours})
    if not reasons:
        reasons.append({"code": "reported_category"})
    source = "rules"
    if probability is not None and probability >= MODEL_THRESHOLD:
        # A model trained on demo labels can help order jobs within a band.
        # It cannot promote a job to emergency or demote an emergency.
        bonus = round(probability * 8)
        if score < EMERGENCY_SCORE:
            bonus = min(bonus, EMERGENCY_SCORE - 1 - score)
        if bonus:
            score += bonus
            source = "rules_and_demo_model"
    return {
        "score": score,
        "band": "emergency" if score >= EMERGENCY_SCORE else "routine",
        "reasons": reasons,
        "source": source,
    }


def model_probabilities(features):
    from app.core.config import get_settings

    url = get_settings().ml_service_url.rstrip("/") + "/urgency/predict"
    deadline = monotonic() + MODEL_TIMEOUT_SECONDS
    predictions = []
    try:
        for start in range(0, len(features), MODEL_BATCH_SIZE):
            batch = features[start : start + MODEL_BATCH_SIZE]
            remaining = deadline - monotonic()
            if remaining <= 0:
                return None
            request = Request(
                url,
                data=json.dumps({"jobs": [asdict(item) for item in batch]}).encode(),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urlopen(request, timeout=remaining) as response:
                body = response.read(32768)
            if monotonic() >= deadline:
                return None
            values = json.loads(body)["probabilities"]
            if (
                not isinstance(values, list)
                or len(values) != len(batch)
                or any(
                    type(value) not in (int, float) or not 0 <= value <= 1 or not isfinite(value)
                    for value in values
                )
            ):
                return None
            predictions.extend(values)
    except (OSError, HTTPException, ValueError, KeyError, TypeError):
        return None
    return predictions


def rank_candidates(candidates, limit, offset):
    scored = [(row, features) for row, features in candidates if features is not None]
    probabilities = model_probabilities([features for _, features in scored]) if scored else None
    ranked = [
        (row, score_urgency(features, probabilities[index] if probabilities is not None else None))
        for index, (row, features) in enumerate(scored)
    ]
    ranked.sort(key=lambda item: (-item[1]["score"], item[0].created_at, item[0].id))
    unscored = sorted(
        (row for row, features in candidates if features is None),
        key=lambda row: (row.created_at, row.id),
    )
    ranked.extend((row, None) for row in unscored)
    return ranked[offset : offset + limit]
