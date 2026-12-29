"""60-minute traffic and waterlogging forecast for roads with timestamped history.

Features are limited to what is known when a forecast is issued: the Dhaka-local target
hour, weekday and season, the road, the latest citizen observation of each hazard in the
last four hours, and the rain that already fell. Missing observations stay missing; the
trees were trained with gaps. The history is synthetic, and so is every result.
"""

import csv
import hashlib
import io
import json
import math
from datetime import datetime, timedelta, timezone
from itertools import pairwise
from pathlib import Path

import joblib
import numpy as np

from app.models.road_risk import StaleMappingError

REPO_ROOT = Path(__file__).resolve().parents[4]
HISTORY = REPO_ROOT / "packages/data/dhaka-road-history-hourly.csv"
CATALOG = REPO_ROOT / "packages/data/dhaka-main-roads.json"
DHAKA = timezone(timedelta(hours=6), name="Asia/Dhaka")
HORIZON_MINUTES = 60
OBSERVATION_HOURS = 4
HAZARDS = ("traffic", "waterlogging")
FEATURES = [
    "target_hour_sin",
    "target_hour_cos",
    "weekday",
    "is_friday_saturday",
    "season",
    "road",
    "traffic_observed",
    "traffic_age_h",
    "waterlogging_observed",
    "waterlogging_age_h",
    "rain_1h_mm",
    "rain_3h_mm",
]
# Same calendar as scripts/generate-road-history.py.
SEASONS = {12: 0, 1: 0, 2: 0, 3: 1, 4: 1, 5: 1, 6: 2, 7: 2, 8: 2, 9: 2, 10: 3, 11: 3}
FORMAT = 1


class StaleHistoryError(StaleMappingError):
    """The artifact was trained on a different timestamped history."""


def read_history(
    path: Path = HISTORY,
) -> tuple[list[datetime], np.ndarray, dict[str, np.ndarray], str]:
    """Return times, rain, road -> [hour, hazard] labels, and the content hash."""
    text = path.read_text("utf-8")  # Universal newlines keep the hash equal on every OS.
    rows = list(csv.DictReader(io.StringIO(text)))
    times = [datetime.fromisoformat(row["at"]) for row in rows]
    if any(later - earlier != timedelta(hours=1) for earlier, later in pairwise(times)):
        raise ValueError("Road history must contain consecutive hours")
    roads = list(dict.fromkeys(column.rsplit(".", 1)[0] for column in rows[0] if "." in column))
    labels = {
        road: np.array([[int(row[f"{road}.{hazard}"]) for hazard in HAZARDS] for row in rows])
        for road in roads
    }
    return (
        times,
        np.array([float(row["rain_mm"]) for row in rows]),
        labels,
        hashlib.sha256(text.encode()).hexdigest(),
    )


def calendar_features(target: datetime) -> list[float]:
    local = target.astimezone(DHAKA)
    # The history is hourly, so each target belongs to its Dhaka clock hour.
    return [
        math.sin(local.hour * math.pi / 12),
        math.cos(local.hour * math.pi / 12),
        local.weekday(),
        int(local.weekday() in (4, 5)),
        SEASONS[local.month],
    ]


class RoadForecastModel:
    def __init__(self, artifact: dict):
        if artifact.get("format") != FORMAT or artifact.get("features") != FEATURES:
            raise ValueError("Incompatible road-forecast artifact; retrain")
        self.models = artifact["models"]
        self.metadata = artifact["metadata"]
        self.roads = artifact["roads"]
        self.catalog = [road["id"] for road in json.loads(CATALOG.read_text("utf-8"))]
        current = hashlib.sha256(HISTORY.read_text("utf-8").encode()).hexdigest()
        if self.metadata["history_sha256"] != current:
            raise StaleHistoryError(f"Artifact was trained on a different {HISTORY.name}; retrain")

    @classmethod
    def load(cls, path: Path):
        return cls(joblib.load(path))

    def predict(self, issued_at: datetime, inputs: dict[str, dict]) -> dict:
        """`inputs[road]` may hold `traffic`/`waterlogging` {observed, age_hours} and rain_1h/rain_3h."""
        target = issued_at + timedelta(minutes=HORIZON_MINUTES)
        calendar = calendar_features(target)
        matrix = []
        for index, road in enumerate(self.roads):
            given = inputs.get(road, {})
            observed: list[float] = []
            for hazard in HAZARDS:
                report = given.get(hazard)
                # Training ages are whole hours, 0 to 3.
                observed += (
                    [float(report["observed"]), math.floor(report["age_hours"])]
                    if report and 0 <= report["age_hours"] < OBSERVATION_HOURS
                    else [math.nan, math.nan]
                )
            rain = [
                math.nan if given.get(key) is None else given[key] for key in ("rain_1h", "rain_3h")
            ]
            matrix.append([*calendar, index, *observed, *rain])
        values = {
            hazard: self.models[hazard].predict_proba(np.array(matrix, dtype=float))[:, 1]
            for hazard in HAZARDS
        }
        roads = []
        for road in self.catalog:
            known = road in self.roads
            road_index = self.roads.index(road) if known else None
            roads.append(
                {
                    "road_id": road,
                    "status": "ok" if known else "insufficient_history",
                    **{
                        f"{hazard}_probability": round(float(values[hazard][road_index]), 4)
                        if road_index is not None
                        else None
                        for hazard in HAZARDS
                    },
                }
            )
        return {
            "issued_at": issued_at.astimezone(DHAKA).isoformat(),
            "target_at": target.astimezone(DHAKA).isoformat(),
            "timezone": "Asia/Dhaka",
            "forecast_horizon_min": HORIZON_MINUTES,
            "data_source": self.metadata["data_source"],
            "model_version": self.metadata["model_version"],
            "notice": self.metadata["notice"],
            "evaluation": self.metadata["evaluation"],
            "roads": roads,
        }
