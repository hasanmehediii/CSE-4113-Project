"""Inputs and output of the 60-minute road forecast (GET /map/predictions?mode=forecast).

Only what was known at the issue time is sent: citizen reports from the four hours before
it, and each road's measured rain if it was observed at or before the issue time. Anything
unknown is left out; the model was trained with such gaps. A weather failure therefore never
blocks a forecast.
"""

import math
from datetime import UTC, datetime, timedelta

from app.services.road_catalog import MAIN_ROADS
from app.services.road_status import (
    BANDS,
    DHAKA,
    HAZARDS,
    community_status,
    level_for,
    weather_status,
)

HORIZON = timedelta(minutes=60)
# Open-Meteo describes the present, so it cannot feed a forecast issued at another time.
NOW_TOLERANCE = timedelta(minutes=10)
# The ML service rejects larger amounts (apps/ml-service/app/api/road_forecast.py).
RAIN_LIMITS = {"rain_mm_1h": 500, "rain_mm_3h": 1500}


def rain_known_at(reading, issued_at: datetime) -> tuple[dict, datetime] | None:
    """A road's rain and its observation time, if it was observed by the issue time and is usable."""
    try:
        observed = datetime.fromisoformat(reading["observed_at"])
        amounts = {key: reading[key] for key in RAIN_LIMITS}
    except (KeyError, TypeError, ValueError):
        return None
    if observed.tzinfo is None:
        observed = observed.replace(tzinfo=DHAKA)  # Open-Meteo answers in Asia/Dhaka local time.
    if observed > issued_at:
        return None  # A newer reading was not known when the forecast was issued.
    for key, value in amounts.items():
        if (
            isinstance(value, bool)
            or not isinstance(value, int | float)
            or not math.isfinite(value)
            or not 0 <= value <= RAIN_LIMITS[key]
        ):
            return None
    return {
        "rain_1h": float(amounts["rain_mm_1h"]),
        "rain_3h": float(amounts["rain_mm_3h"]),
    }, observed


def forecast_inputs(db, issued_at: datetime) -> dict:
    issued = int(issued_at.timestamp())
    community = community_status(db, issued)  # Ignores reports made after the issue time.
    weather = weather_status() if abs(issued_at - datetime.now(UTC)) <= NOW_TOLERANCE else None
    rain = weather["roads"] if weather else {}
    roads = {}
    reported: dict[str, dict[str, dict]] = {}
    rain_times = []
    for road_id in MAIN_ROADS:
        entry = {}
        for hazard in HAZARDS:
            seen = community[road_id][hazard]
            if seen["status"] in ("reported", "clear"):
                entry[hazard] = {
                    "observed": seen["status"] == "reported",
                    "age_hours": round((issued - seen["last_report_at"]) / 3600, 3),
                }
                reported.setdefault(road_id, {})[hazard] = {
                    "status": seen["status"],
                    "last_report_at": seen["last_report_at"],
                }
        known = rain_known_at(rain.get(road_id), issued_at)
        if known:
            entry |= known[0]
            rain_times.append(known[1])
        if entry:
            roads[road_id] = entry
    # "weather" keeps its four values but describes the rain actually sent: a live or stale
    # result whose readings were all newer than the issue time, or unusable, is "not_used".
    status = "not_used" if weather is None else weather["status"]
    if status in ("live", "stale") and not rain_times:
        status = "not_used"
    return {
        "roads": roads,
        "reported": reported,
        "weather": status,
        "weather_provider": weather["status"] if weather else "not_requested",
        "roads_with_rain": len(rain_times),
        "rain_observed_at": max(rain_times).astimezone(DHAKA).isoformat() if rain_times else None,
    }


def _probability(value) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool) and 0 <= value <= 1


def forecast_response(result, issued_at: datetime, inputs: dict) -> dict | None:
    """Validate the ML reply and add levels and the observations used; None when unusable."""
    try:
        target = datetime.fromisoformat(result["target_at"])
        if target != issued_at + HORIZON or result["forecast_horizon_min"] != 60:
            return None
        hazards = result["evaluation"]["hazards"]
        if not all(
            isinstance(hazards[h][key], int | float)
            for h in HAZARDS
            for key in ("brier", "baseline_brier")
        ):
            return None
        version, source = result["model_version"], result["data_source"]
        rows = {row["road_id"]: row for row in result["roads"]}
        if (
            not isinstance(version, str)
            or not isinstance(source, str)
            or set(rows) != set(MAIN_ROADS)
        ):
            return None
        roads = []
        for road_id in MAIN_ROADS:
            row = rows[road_id]
            known = row["status"] == "ok"
            values = {hazard: row[f"{hazard}_probability"] for hazard in HAZARDS}
            if not known and row["status"] != "insufficient_history":
                return None
            if known and not all(_probability(value) for value in values.values()):
                return None
            roads.append(
                {
                    "road_id": road_id,
                    "status": row["status"],
                    **{
                        hazard: {
                            "probability": values[hazard],
                            "level": level_for(hazard, values[hazard]),
                        }
                        if known
                        else {"probability": None, "level": "unknown"}
                        for hazard in HAZARDS
                    },
                    "observations": inputs["reported"].get(road_id, {}),
                }
            )
    except (KeyError, TypeError, ValueError):
        return None
    return {
        "mode": "forecast",
        "issued_at": result["issued_at"],
        "target_at": result["target_at"],
        "timezone": "Asia/Dhaka",
        "forecast_horizon_min": 60,
        "data_source": source,
        "model_version": version,
        "notice": result.get("notice"),
        "evaluation": result["evaluation"],
        "bands": BANDS,
        "inputs": {
            "community_window_hours": 4,
            "roads_with_reports": len(inputs["reported"]),
            "weather": inputs["weather"],
            "weather_provider": inputs["weather_provider"],
            "roads_with_rain": inputs["roads_with_rain"],
            "rain_observed_at": inputs["rain_observed_at"],
        },
        "roads": roads,
    }
