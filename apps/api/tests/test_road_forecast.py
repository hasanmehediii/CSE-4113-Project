"""Issue #21: live updates that expire, complaint counts per road, and the 60-minute forecast."""

import io
import json
import time
from datetime import UTC, datetime, timedelta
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
from app.services import road_forecast
from app.services import road_status as rs
from app.services.road_catalog import MAIN_ROADS

MIRPUR = "dhaka-mirpur-central"
SUPPORTED = {
    "dhaka-airport-north",
    "dhaka-airport-south",
    "dhaka-mirpur-north",
    MIRPUR,
    "dhaka-mirpur-south",
}


def dhaka_minute(moment: datetime) -> str:
    """Open-Meteo's `current.time`: Asia/Dhaka wall time to the minute, without an offset."""
    return moment.astimezone(rs.DHAKA).strftime("%Y-%m-%dT%H:%M")


def open_meteo(observed_at: str, rain_1h=2.0, rain_3h=9.0):
    return lambda: {
        "roads": {
            road: {"rain_mm_1h": rain_1h, "rain_mm_3h": rain_3h, "observed_at": observed_at}
            for road in MAIN_ROADS
        },
        "city": None,
    }


@pytest.fixture
def env(tmp_path, monkeypatch):
    monkeypatch.setattr(
        rs,
        "_fetch_open_meteo",
        open_meteo(dhaka_minute(datetime.now(rs.DHAKA) - timedelta(minutes=15))),
    )
    yield from test_road_status.status_env.__wrapped__(tmp_path, monkeypatch)


def road_row(client, road_id=ROAD):
    return next(
        row for row in client.get("/api/v1/map/roads?main_only=true").json() if row["id"] == road_id
    )


# --- Live updates -----------------------------------------------------------------------


def test_update_then_clear_update_then_expiry_on_both_live_views(env):
    client, factory = env
    blank = road_row(client)
    assert blank["last_observed_at"] is None and blank["observation_expires_at"] is None
    problem = report(client, factory, ROAD, "road_flooding", kind="road_update", age_seconds=120)
    assert road_row(client)["condition"] == "bad"
    assert statuses(client)[1][ROAD]["community"]["waterlogging"]["status"] == "reported"
    clear = report(
        client, factory, ROAD, "road_flooding", kind="road_update", condition="good", age_seconds=60
    )
    row = road_row(client)
    assert (row["condition"], row["condition_source"]) == ("good", "observation")
    assert row["observation_expires_at"] == row["last_observed_at"] + 4 * 3600
    assert statuses(client)[1][ROAD]["community"]["waterlogging"]["status"] == "clear"

    with factory() as db:  # Both observations pass the four-hour window.
        for report_id, age in ((problem, 60), (clear, 1)):
            db.execute(
                update(Complaint)
                .where(Complaint.id == report_id)
                .values(created_at=Complaint.created_at - 4 * 3600 - age)
            )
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
    assert (row["open_reports"], row["open_complaints"], row["condition_source"]) == (
        8,
        1,
        "complaints",
    )
    other = road_row(client, "dhaka-gulshan")
    assert (other["open_reports"], other["open_complaints"]) == (0, 0)
    with factory() as db:
        db.execute(
            update(Complaint)
            .where((Complaint.id == first_id) | (Complaint.incident_id == first_id))
            .values(status="resolved")
        )
        db.commit()
    row = road_row(client)
    assert (row["open_reports"], row["open_complaints"]) == (0, 0)


def test_complaint_scale_is_configurable_and_validated(env, monkeypatch):
    client, _ = env
    scale = client.get("/api/v1/map/complaint-scale").json()
    assert scale["thresholds"] == [1, 3, 6]
    assert scale["ranges"] == [
        {"min": 0, "max": 0},
        {"min": 1, "max": 2},
        {"min": 3, "max": 5},
        {"min": 6, "max": None},
    ]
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
    body = {
        "issued_at": issued.isoformat(),
        "target_at": (issued + timedelta(hours=1)).isoformat(),
        "forecast_horizon_min": 60,
        "data_source": "synthetic",
        "model_version": "road-forecast-test",
        "notice": "Simulated",
        "evaluation": {
            "hazards": {hazard: {"brier": 0.1, "baseline_brier": 0.2} for hazard in rs.HAZARDS}
        },
        "roads": [
            {
                "road_id": road,
                "status": "ok",
                "traffic_probability": 0.7,
                "waterlogging_probability": 0.12,
            }
            if road in SUPPORTED
            else {
                "road_id": road,
                "status": "insufficient_history",
                "traffic_probability": None,
                "waterlogging_probability": None,
            }
            for road in MAIN_ROADS
        ],
    }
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
    report(
        client,
        factory,
        MIRPUR,
        "road_flooding",
        kind="road_update",
        condition="good",
        age_seconds=600,
    )
    report(
        client, factory, ROAD, "traffic_jam", kind="road_update", age_seconds=5 * 3600
    )  # expired
    response = forecast(client)
    assert response.status_code == 200, response.text
    body, (url, sent) = response.json(), ml[0]
    assert url.endswith("/road-forecast/predict")
    inputs = sent["roads"][MIRPUR]
    assert inputs["traffic"] == {"observed": True, "age_hours": pytest.approx(1.5, abs=0.01)}
    assert inputs["waterlogging"]["observed"] is False
    assert (inputs["rain_1h"], inputs["rain_3h"]) == (2.0, 9.0)
    assert "traffic" not in sent["roads"][ROAD]
    assert datetime.fromisoformat(body["target_at"]) - datetime.fromisoformat(
        body["issued_at"]
    ) == timedelta(hours=1)
    assert body["data_source"] == "synthetic" and body["model_version"] == "road-forecast-test"
    assert body["inputs"] == {
        "community_window_hours": 4,
        "roads_with_reports": 1,
        "weather": "live",
        "weather_provider": "live",
        "roads_with_rain": len(MAIN_ROADS),
        "rain_observed_at": body["inputs"]["rain_observed_at"],
    }
    assert datetime.fromisoformat(body["inputs"]["rain_observed_at"]) <= datetime.fromisoformat(
        body["issued_at"]
    )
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


# --- Issue #41: rain must have been observed by the issue time ---------------------------


def issue_minutes_ago(minutes: int) -> datetime:
    return datetime.now(rs.DHAKA).replace(second=0, microsecond=0) - timedelta(minutes=minutes)


def test_a_reading_newer_than_the_issue_time_is_left_out_but_reports_are_used(env, ml, monkeypatch):
    client, factory = env
    issued = issue_minutes_ago(5)  # inside the ten-minute window, so the weather is fetched
    monkeypatch.setattr(
        rs, "_fetch_open_meteo", open_meteo(dhaka_minute(issued + timedelta(minutes=1)), 30.0, 60.0)
    )
    report(client, factory, MIRPUR, "traffic_jam", kind="road_update", age_seconds=3600)
    response = forecast(client, at=issued.isoformat())
    assert response.status_code == 200, response.text
    sent = ml[0][1]["roads"]
    assert set(sent) == {MIRPUR} and sent[MIRPUR]["traffic"]["observed"] is True
    assert "rain_1h" not in sent[MIRPUR] and "rain_3h" not in sent[MIRPUR]
    inputs = response.json()["inputs"]
    assert (inputs["weather"], inputs["weather_provider"]) == ("not_used", "live")
    assert (
        inputs["roads_with_rain"],
        inputs["rain_observed_at"],
        inputs["roads_with_reports"],
    ) == (0, None, 1)


def test_a_reading_observed_exactly_at_the_issue_time_is_used(env, ml, monkeypatch):
    client, _ = env
    issued = issue_minutes_ago(5)
    monkeypatch.setattr(rs, "_fetch_open_meteo", open_meteo(dhaka_minute(issued), 4.5, 12.0))
    # The issue time is sent in UTC; the provider's offset-free time is read as Dhaka time.
    response = forecast(client, at=issued.astimezone(UTC).isoformat())
    assert response.status_code == 200, response.text
    sent = ml[0][1]["roads"]
    assert set(sent) == set(MAIN_ROADS)
    assert all((entry["rain_1h"], entry["rain_3h"]) == (4.5, 12.0) for entry in sent.values())
    inputs = response.json()["inputs"]
    assert (inputs["weather"], inputs["roads_with_rain"]) == ("live", len(MAIN_ROADS))
    assert datetime.fromisoformat(inputs["rain_observed_at"]) == issued
    assert inputs["rain_observed_at"].endswith("+06:00")


def test_a_cached_reading_known_at_the_issue_time_is_used_when_the_provider_fails(
    env, ml, monkeypatch
):
    client, _ = env
    issued = issue_minutes_ago(2)
    observed = dhaka_minute(issued - timedelta(minutes=20))
    rs._weather_cache.update(
        value={
            "fetched_at": "earlier",
            "city": None,
            "roads": {
                road: {"rain_mm_1h": 1.5, "rain_mm_3h": 6.0, "observed_at": observed}
                for road in MAIN_ROADS
            },
        },
        at=time.time() - 20 * 60,
    )  # past the 10-minute refresh, inside the 1-hour stale limit

    def down():
        raise URLError("offline")

    monkeypatch.setattr(rs, "_fetch_open_meteo", down)
    response = forecast(client, at=issued.isoformat())
    assert response.status_code == 200, response.text
    assert ml[0][1]["roads"][MIRPUR] == {"rain_1h": 1.5, "rain_3h": 6.0}
    inputs = response.json()["inputs"]
    assert (inputs["weather"], inputs["weather_provider"], inputs["roads_with_rain"]) == (
        "stale",
        "stale",
        len(MAIN_ROADS),
    )
    assert (
        inputs["rain_observed_at"]
        == datetime.fromisoformat(observed).replace(tzinfo=rs.DHAKA).isoformat()
    )


def test_an_unavailable_reading_leaves_rain_out_and_keeps_reports(env, ml, monkeypatch):
    client, factory = env

    def down():
        raise URLError("offline")

    monkeypatch.setattr(rs, "_fetch_open_meteo", down)
    report(client, factory, MIRPUR, "road_flooding", kind="road_update", age_seconds=600)
    response = forecast(client, at=issue_minutes_ago(1).isoformat())
    assert response.status_code == 200, response.text
    assert ml[0][1]["roads"] == {
        MIRPUR: {"waterlogging": {"observed": True, "age_hours": pytest.approx(0.15, abs=0.02)}}
    }
    inputs = response.json()["inputs"]
    assert (inputs["weather"], inputs["weather_provider"]) == ("unavailable", "unavailable")
    assert (
        inputs["roads_with_rain"],
        inputs["rain_observed_at"],
        inputs["roads_with_reports"],
    ) == (0, None, 1)


@pytest.mark.parametrize(
    "reading",
    [
        None,
        {},
        {"rain_mm_1h": 1.0, "rain_mm_3h": 2.0},
        {"rain_mm_1h": 1.0, "rain_mm_3h": 2.0, "observed_at": "x"},
        {"rain_mm_1h": None, "rain_mm_3h": 2.0, "observed_at": "2026-07-13T17:00"},
        {"rain_mm_1h": -1.0, "rain_mm_3h": 2.0, "observed_at": "2026-07-13T17:00"},
        {"rain_mm_1h": 1.0, "rain_mm_3h": float("nan"), "observed_at": "2026-07-13T17:00"},
        {"rain_mm_1h": True, "rain_mm_3h": 2.0, "observed_at": "2026-07-13T17:00"},
        {"rain_mm_1h": 1.0, "rain_mm_3h": 2.0, "observed_at": "2026-07-13T17:31"},
    ],
)
def test_missing_unusable_or_newer_readings_are_rejected(reading):
    assert (
        road_forecast.rain_known_at(reading, datetime.fromisoformat("2026-07-13T17:30:00+06:00"))
        is None
    )


def test_offsets_are_respected_and_the_boundary_is_inclusive():
    issued = datetime.fromisoformat("2026-07-13T17:30:00+06:00")
    reading = {"rain_mm_1h": 0, "rain_mm_3h": 3, "observed_at": "2026-07-13T17:30"}
    assert road_forecast.rain_known_at(reading, issued) == (
        {"rain_1h": 0.0, "rain_3h": 3.0},
        issued,
    )
    # 11:31 UTC is 17:31 in Dhaka: one minute after the issue time.
    assert (
        road_forecast.rain_known_at({**reading, "observed_at": "2026-07-13T11:31:00+00:00"}, issued)
        is None
    )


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


@pytest.mark.parametrize(
    "changes",
    [
        {"target_at": "2020-01-01T00:00:00+06:00"},
        {"forecast_horizon_min": 30},
        {"evaluation": {}},
        {"roads": []},
        {"roads": None},
        {"model_version": None},
        {
            "roads": [
                {
                    "road_id": road,
                    "status": "ok",
                    "traffic_probability": 1.2,
                    "waterlogging_probability": 0,
                }
                for road in MAIN_ROADS
            ]
        },
        {
            "roads": [
                {
                    "road_id": road,
                    "status": "guess",
                    "traffic_probability": 0,
                    "waterlogging_probability": 0,
                }
                for road in MAIN_ROADS
            ]
        },
    ],
)
def test_unusable_forecasts_are_rejected(env, monkeypatch, changes):
    client, _ = env
    monkeypatch.setattr(
        "app.api.v1.map.urlopen",
        lambda request, timeout: io.BytesIO(
            json.dumps(ml_reply(json.loads(request.data)["issued_at"], **changes)).encode()
        ),
    )
    assert forecast(client).status_code == 502


def test_forecast_parameters(env, ml):
    client, _ = env
    assert forecast(client, forecast_horizon_min=30).status_code == 422
    assert forecast(client, at="2026-07-13T18:00:00").status_code == 422
    assert client.get("/api/v1/map/predictions").status_code == 422  # a scenario needs a time
    assert client.get("/api/v1/map/predictions?mode=live").status_code == 422
    assert ml == []
