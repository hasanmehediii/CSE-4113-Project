"""Inputs and output of the 60-minute road forecast (GET /map/predictions?mode=forecast).

Only what was known at the issue time is sent: citizen reports from the four hours before
it, and measured rain when the forecast is issued now. Anything unknown is left out; the
model was trained with such gaps. A weather failure therefore never blocks a forecast.
"""
from datetime import UTC, datetime, timedelta

from app.services.road_catalog import MAIN_ROADS
from app.services.road_status import BANDS, HAZARDS, community_status, level_for, weather_status

HORIZON = timedelta(minutes=60)
# Open-Meteo describes the present, so it cannot feed a forecast issued at another time.
NOW_TOLERANCE = timedelta(minutes=10)


def forecast_inputs(db, issued_at: datetime) -> dict:
    issued = int(issued_at.timestamp())
    community = community_status(db, issued)  # Ignores reports made after the issue time.
    weather = weather_status() if abs(issued_at - datetime.now(UTC)) <= NOW_TOLERANCE else None
    rain = weather["roads"] if weather else {}
    roads, reported = {}, {}
    for road_id in MAIN_ROADS:
        entry = {}
        for hazard in HAZARDS:
            seen = community[road_id][hazard]
            if seen["status"] in ("reported", "clear"):
                entry[hazard] = {"observed": seen["status"] == "reported",
                                 "age_hours": round((issued - seen["last_report_at"]) / 3600, 3)}
                reported.setdefault(road_id, {})[hazard] = {
                    "status": seen["status"], "last_report_at": seen["last_report_at"]}
        if road_id in rain:
            entry |= {"rain_1h": rain[road_id]["rain_mm_1h"], "rain_3h": rain[road_id]["rain_mm_3h"]}
        if entry:
            roads[road_id] = entry
    return {"roads": roads, "reported": reported, "weather": weather["status"] if weather else "not_used"}


def _probability(value) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool) and 0 <= value <= 1


def forecast_response(result, issued_at: datetime, inputs: dict) -> dict | None:
    """Validate the ML reply and add levels and the observations used; None when unusable."""
    try:
        target = datetime.fromisoformat(result["target_at"])
        if target != issued_at + HORIZON or result["forecast_horizon_min"] != 60:
            return None
        hazards = result["evaluation"]["hazards"]
        if not all(isinstance(hazards[h][key], int | float) for h in HAZARDS for key in ("brier", "baseline_brier")):
            return None
        version, source = result["model_version"], result["data_source"]
        rows = {row["road_id"]: row for row in result["roads"]}
        if not isinstance(version, str) or not isinstance(source, str) or set(rows) != set(MAIN_ROADS):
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
            roads.append({
                "road_id": road_id, "status": row["status"],
                **{hazard: {"probability": values[hazard], "level": level_for(hazard, values[hazard])}
                   if known else {"probability": None, "level": "unknown"} for hazard in HAZARDS},
                "observations": inputs["reported"].get(road_id, {}),
            })
    except (KeyError, TypeError, ValueError):
        return None
    return {
        "mode": "forecast", "issued_at": result["issued_at"], "target_at": result["target_at"],
        "timezone": "Asia/Dhaka", "forecast_horizon_min": 60, "data_source": source, "model_version": version,
        "notice": result.get("notice"), "evaluation": result["evaluation"], "bands": BANDS,
        "inputs": {"community_window_hours": 4, "roads_with_reports": len(inputs["reported"]),
                   "weather": inputs["weather"]},
        "roads": roads,
    }
