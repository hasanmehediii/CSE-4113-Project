"""Issue #21: live updates that expire, complaint counts per road, and the 60-minute forecast."""
import io
import json
from datetime import datetime, timedelta
from urllib.error import URLError

import pytest
import test_civic
import test_road_status
from pydantic import ValidationError
from sqlalchemy import update
from test_road_status import ROAD, report, statuses
from test_urgency import report as add_report

from app.core.config import Settings, get_settings
from app.models.civic import Complaint
from app.services import road_status as rs
from app.services.road_catalog import MAIN_ROADS

MIRPUR = "dhaka-mirpur-central"
SUPPORTED = {"dhaka-airport-north", "dhaka-airport-south", "dhaka-mirpur-north", MIRPUR, "dhaka-mirpur-south"}


@pytest.fixture
def env(tmp_path, monkeypatch):
    monkeypatch.setattr(rs, "_fetch_open_meteo", lambda: {"roads": {
        road: {"rain_mm_1h": 2.0, "rain_mm_3h": 9.0, "observed_at": "x"} for road in MAIN_ROADS}, "city": None})
    yield from test_road_status.status_env.__wrapped__(tmp_path, monkeypatch)


def road_row(client, road_id=ROAD):
    return next(row for row in client.get("/api/v1/map/roads?main_only=true").json() if row["id"] == road_id)


# --- Live updates -----------------------------------------------------------------------

def test_update_then_clear_update_then_expiry_on_both_live_views(env):
    client, factory = env
    blank = road_row(client)
    assert blank["last_observed_at"] is None and blank["observation_expires_at"] is None
    problem = report(client, factory, ROAD, "road_flooding", kind="road_update", age_seconds=120)
    assert road_row(client)["condition"] == "bad"
    assert statuses(client)[1][ROAD]["community"]["waterlogging"]["status"] == "reported"
    clear = report(client, factory, ROAD, "road_flooding", kind="road_update", condition="good", age_seconds=60)
    row = road_row(client)
    assert (row["condition"], row["condition_source"]) == ("good", "observation")
    assert row["observation_expires_at"] == row["last_observed_at"] + 4 * 3600
    assert statuses(client)[1][ROAD]["community"]["waterlogging"]["status"] == "clear"

    with factory() as db:  # Both observations pass the four-hour window.
        for report_id, age in ((problem, 60), (clear, 1)):
            db.execute(update(Complaint).where(Complaint.id == report_id)
                       .values(created_at=Complaint.created_at - 4 * 3600 - age))
        db.commit()
    row = road_row(client)
    assert (row["condition"], row["condition_source"]) == ("unknown", None)
    assert row["last_observed_at"] is not None
    water = statuses(client)[1][ROAD]["community"]["waterlogging"]
    assert (water["status"], water["reports"], water["clear_reports"]) == ("stale", 0, 0)
    assert water["last_report_at"] == row["last_observed_at"]

    with factory() as db:  # After a day there is nothing recent enough to mention.
        db.execute(update(Complaint).values(created_at=Complaint.created_at - 24 * 3600))
        db.commit()
    assert statuses(client)[1][ROAD]["community"]["waterlogging"]["status"] == "none"


# --- Complaint counts -------------------------------------------------------------------

def test_counts_follow_grouping_resolution_and_exclusions(env):
    client, factory = env
    people = [test_civic.account(factory, f"count-person-{i}") for i in range(8)]
    with factory() as db:
        first = add_report(db, people[0], road_id=ROAD)
        for person in people[1:]:
            add_report(db, person, incident=first, road_id=ROAD)
        add_report(db, people[0], road_id=ROAD, kind="road_update")
        add_report(db, people[0], road_id=ROAD, status="false")
        add_report(db, people[0], road_id=ROAD, status="resolved")
        first_id = first.id
        db.commit()
    row = road_row(client)
    # Eight people reporting one blockage is still one repair job.
    assert (row["open_reports"], row["open_complaints"], row["condition_source"]) == (8, 1, "complaints")
    other = road_row(client, "dhaka-gulshan")
    assert (other["open_reports"], other["open_complaints"]) == (0, 0)
    with factory() as db:
        db.execute(update(Complaint).where((Complaint.id == first_id) | (Complaint.incident_id == first_id))
                   .values(status="resolved"))
        db.commit()
    row = road_row(client)
    assert (row["open_reports"], row["open_complaints"]) == (0, 0)


def test_complaint_scale_is_configurable_and_validated(env, monkeypatch):
    client, _ = env
    scale = client.get("/api/v1/map/complaint-scale").json()
    assert scale["thresholds"] == [1, 3, 6]
    assert scale["ranges"] == [{"min": 0, "max": 0}, {"min": 1, "max": 2}, {"min": 3, "max": 5}, {"min": 6, "max": None}]
    assert "grouped" in scale["definition"]
    monkeypatch.setattr(get_settings(), "map_complaint_thresholds", [1, 5, 10])
    assert client.get("/api/v1/map/complaint-scale").json()["ranges"][1] == {"min": 1, "max": 4}
    monkeypatch.setenv("MAP_COMPLAINT_THRESHOLDS", "[1, 4, 9]")
    assert Settings(_env_file=None).map_complaint_thresholds == [1, 4, 9]
    for bad in ("[1, 3]", "[2, 3, 6]", "[1, 6, 3]", "[1, 3, 3]"):
        monkeypatch.setenv("MAP_COMPLAINT_THRESHOLDS", bad)
        with pytest.raises(ValidationError):
            Settings(_env_file=None)


# --- 60-minute forecast -----------------------------------------------------------------

def ml_reply(issued_at, **changes):
    issued = datetime.fromisoformat(issued_at)
    body = {"issued_at": issued.isoformat(), "target_at": (issued + timedelta(hours=1)).isoformat(),
            "forecast_horizon_min": 60, "data_source": "synthetic", "model_version": "road-forecast-test",
            "notice": "Simulated", "evaluation": {"hazards": {
                hazard: {"brier": 0.1, "baseline_brier": 0.2} for hazard in rs.HAZARDS}},
            "roads": [{"road_id": road, "status": "ok", "traffic_probability": 0.7, "waterlogging_probability": 0.12}
                      if road in SUPPORTED else
                      {"road_id": road, "status": "insufficient_history",
                       "traffic_probability": None, "waterlogging_probability": None} for road in MAIN_ROADS]}
    return {**body, **changes}


@pytest.fixture
def ml(monkeypatch):
    sent = []

    def upstream(request, timeout):
        sent.append((request.full_url, json.loads(request.data)))
        return io.BytesIO(json.dumps(ml_reply(sent[-1][1]["issued_at"])).encode())

    monkeypatch.setattr("app.api.v1.map.urlopen", upstream)
    return sent


def forecast(client, **params):
    return client.get("/api/v1/map/predictions", params={"mode": "forecast", **params})


def test_forecast_now_sends_recent_reports_and_rain(env, ml):
    client, factory = env
    report(client, factory, MIRPUR, "traffic_jam", kind="road_update", age_seconds=5400)
    report(client, factory, MIRPUR, "road_flooding", kind="road_update", condition="good", age_seconds=600)
    report(client, factory, ROAD, "traffic_jam", kind="road_update", age_seconds=5 * 3600)  # expired
    response = forecast(client)
    assert response.status_code == 200, response.text
    body, (url, sent) = response.json(), ml[0]
    assert url.endswith("/road-forecast/predict")
    inputs = sent["roads"][MIRPUR]
    assert inputs["traffic"] == {"observed": True, "age_hours": pytest.approx(1.5, abs=0.01)}
    assert inputs["waterlogging"]["observed"] is False
    assert (inputs["rain_1h"], inputs["rain_3h"]) == (2.0, 9.0)
    assert "traffic" not in sent["roads"][ROAD]
    assert datetime.fromisoformat(body["target_at"]) - datetime.fromisoformat(body["issued_at"]) == timedelta(hours=1)
    assert body["data_source"] == "synthetic" and body["model_version"] == "road-forecast-test"
    assert body["inputs"] == {"community_window_hours": 4, "roads_with_reports": 1, "weather": "live"}
    rows = {row["road_id"]: row for row in body["roads"]}
    assert rows[MIRPUR]["traffic"] == {"probability": 0.7, "level": "high"}
    assert rows[MIRPUR]["waterlogging"] == {"probability": 0.12, "level": "moderate"}
    assert rows[MIRPUR]["observations"]["traffic"]["status"] == "reported"
    assert rows["dhaka-gulshan"]["status"] == "insufficient_history"
    assert rows["dhaka-gulshan"]["traffic"] == {"probability": None, "level": "unknown"}


def test_forecast_for_an_earlier_time_ignores_later_reports_and_current_rain(env, ml):
    client, factory = env
    report(client, factory, MIRPUR, "traffic_jam", kind="road_update", age_seconds=600)
    earlier = (datetime.now(rs.DHAKA) - timedelta(hours=2)).isoformat()
    body = forecast(client, at=earlier).json()
    assert ml[0][1]["roads"] == {}
    assert body["inputs"]["weather"] == "not_used" and body["inputs"]["roads_with_reports"] == 0


def test_forecast_works_without_weather(env, ml, monkeypatch):
    client, _ = env

    def down():
        raise URLError("offline")

    monkeypatch.setattr(rs, "_fetch_open_meteo", down)
    response = forecast(client)
    assert response.status_code == 200 and response.json()["inputs"]["weather"] == "unavailable"
    assert ml[0][1]["roads"] == {}


def test_prediction_outage_leaves_live_and_complaint_layers_working(env, monkeypatch):
    client, factory = env

    def down(*args, **kwargs):
        raise URLError("offline")

    monkeypatch.setattr("app.api.v1.map.urlopen", down)
    report(client, factory, ROAD, "road_flooding")
    failure = forecast(client)
    assert failure.status_code == 503 and "not reachable" in failure.json()["detail"]
    assert road_row(client)["open_reports"] == 1
    assert statuses(client)[1][ROAD]["community"]["waterlogging"]["status"] == "reported"
    assert client.get("/api/v1/map/complaint-scale").status_code == 200


@pytest.mark.parametrize("changes", [
    {"target_at": "2020-01-01T00:00:00+06:00"}, {"forecast_horizon_min": 30}, {"evaluation": {}},
    {"roads": []}, {"roads": None}, {"model_version": None},
    {"roads": [{"road_id": road, "status": "ok", "traffic_probability": 1.2, "waterlogging_probability": 0}
               for road in MAIN_ROADS]},
    {"roads": [{"road_id": road, "status": "guess", "traffic_probability": 0, "waterlogging_probability": 0}
               for road in MAIN_ROADS]},
])
def test_unusable_forecasts_are_rejected(env, monkeypatch, changes):
    client, _ = env
    monkeypatch.setattr("app.api.v1.map.urlopen", lambda request, timeout: io.BytesIO(
        json.dumps(ml_reply(json.loads(request.data)["issued_at"], **changes)).encode()))
    assert forecast(client).status_code == 502


def test_forecast_parameters(env, ml):
    client, _ = env
    assert forecast(client, forecast_horizon_min=30).status_code == 422
    assert forecast(client, at="2026-07-13T18:00:00").status_code == 422
    assert client.get("/api/v1/map/predictions").status_code == 422          # a scenario needs a time
    assert client.get("/api/v1/map/predictions?mode=live").status_code == 422
    assert ml == []
