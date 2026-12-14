import json
from datetime import datetime, timedelta

import joblib
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import ensure_road_risk_model as ensure_module
from app import train_road_forecast as training
from app.main import app
from app.models import road_forecast as forecast

ROADS = ["dhaka-airport-north", "dhaka-airport-south",
         "dhaka-mirpur-north", "dhaka-mirpur-central", "dhaka-mirpur-south"]
EVENING = datetime.fromisoformat("2026-07-13T17:30:00+06:00")


@pytest.fixture(scope="module")
def artifact():
    return training.train(datetime.fromisoformat(training.SPLIT))


@pytest.fixture(scope="module")
def model(artifact):
    return forecast.RoadForecastModel(artifact)


def by_road(result):
    return {row["road_id"]: row for row in result["roads"]}


def test_training_rows_use_only_the_past():
    """Changing an hour must never change the inputs of forecasts issued before it."""
    start = datetime.fromisoformat("2025-06-01T00:00:00+06:00")
    times = [start + timedelta(hours=h) for h in range(48)]
    rain = np.arange(48, dtype=float)
    labels = {"road": np.zeros((48, 2), dtype=int)}
    before, _, hours = training.build_rows(times, rain, labels)
    changed_rain, changed = rain.copy(), {"road": labels["road"].copy()}
    changed_rain[20:] += 100
    changed["road"][20:] = 1
    after, targets, _ = training.build_rows(times, changed_rain, changed)
    earlier = hours <= 20  # issued at hour 19 or before
    np.testing.assert_array_equal(before[earlier], after[earlier])
    assert targets[hours == 20].tolist() == [[1, 1]]


def test_split_is_chronological_and_the_model_beats_the_road_by_hour_average(artifact):
    evaluation = artifact["metadata"]["evaluation"]
    assert evaluation["train_period"][1] < evaluation["test_period"][0] == "2025-01-01T00:00:00+06:00"
    assert evaluation["training_samples"] > 40_000 and evaluation["test_samples"] > 40_000
    for hazard in forecast.HAZARDS:
        scores = evaluation["hazards"][hazard]
        assert 0 < scores["brier"] < scores["baseline_brier"]
        assert scores["training_positives"] and scores["test_positives"]


def test_roads_without_history_are_marked_instead_of_guessed(model):
    result = model.predict(EVENING, {})
    rows = by_road(result)
    assert len(rows) == 16
    assert [road for road, row in rows.items() if row["status"] == "ok"] == [r for r in rows if r in ROADS]
    missing = rows["dhaka-gulshan"]
    assert missing["status"] == "insufficient_history"
    assert missing["traffic_probability"] is None and missing["waterlogging_probability"] is None
    assert result["target_at"] == "2026-07-13T18:30:00+06:00" and result["forecast_horizon_min"] == 60
    assert result["data_source"] == "synthetic"


def test_dhaka_time_recent_reports_and_rain_change_the_forecast(model):
    evening = by_road(model.predict(EVENING, {}))
    # 20:30 UTC is 02:30 in Dhaka: the target hour must be read in Dhaka time.
    night = by_road(model.predict(datetime.fromisoformat("2026-07-12T20:30:00+00:00"), {}))
    for road in ("dhaka-airport-north", "dhaka-mirpur-central"):
        assert evening[road]["traffic_probability"] > night[road]["traffic_probability"] + 0.3
    road = "dhaka-mirpur-central"
    flooded = by_road(model.predict(EVENING, {road: {
        "waterlogging": {"observed": True, "age_hours": 0.2}, "rain_1h": 25, "rain_3h": 40}}))
    dry = by_road(model.predict(EVENING, {road: {
        "waterlogging": {"observed": False, "age_hours": 0.2}, "rain_1h": 0, "rain_3h": 0}}))
    assert flooded[road]["waterlogging_probability"] > dry[road]["waterlogging_probability"] + 0.3
    expired = by_road(model.predict(EVENING, {road: {"waterlogging": {"observed": True, "age_hours": 4}}}))
    assert expired[road] == evening[road]


def test_a_changed_history_is_refused_and_retrained(artifact, tmp_path):
    path = tmp_path / "road-forecast.joblib"
    joblib.dump({**artifact, "metadata": {**artifact["metadata"], "history_sha256": "old"}}, path)
    with pytest.raises(forecast.StaleHistoryError):
        forecast.RoadForecastModel.load(path)
    done = ensure_module.ensure(path, lambda target: joblib.dump(artifact, target),
                                forecast.RoadForecastModel, "road-forecast")
    assert done == "retrained" and path.with_name("road-forecast.joblib.stale").is_file()


def test_a_failed_forecast_model_does_not_stop_startup(monkeypatch, tmp_path, capsys):
    path = tmp_path / "road-forecast.joblib"
    path.write_bytes(b"not a model")
    settings = type("S", (), {"road_forecast_model_path": path, "road_risk_model_path": path})()
    monkeypatch.setattr(ensure_module, "get_settings", lambda: settings)
    ensure_module.ensure_forecast()
    assert "not available" in capsys.readouterr().err
    assert path.read_bytes() == b"not a model"


def test_endpoint_serves_and_explains_a_missing_model(model):
    body = {"issued_at": EVENING.isoformat(), "roads": {
        "dhaka-mirpur-central": {"traffic": {"observed": True, "age_hours": 1.5}, "rain_1h": None}}}
    client = TestClient(app)
    previous = getattr(app.state, "road_forecast", None)
    try:
        app.state.road_forecast = model
        response = client.post("/road-forecast/predict", json=body)
        assert response.status_code == 200, response.text
        json.dumps(response.json(), allow_nan=False)
        assert client.get("/road-forecast/model").json()["horizon_minutes"] == 60
        assert client.post("/road-forecast/predict", json={"issued_at": "2026-07-13T17:30:00"}).status_code == 422
        app.state.road_forecast = None
        missing = client.post("/road-forecast/predict", json=body)
        assert missing.status_code == 503 and "app.train_road_forecast" in missing.json()["detail"]
    finally:
        app.state.road_forecast = previous
