from fastapi.testclient import TestClient

from app.evaluate_urgency import compare
from app.main import app


def test_demo_model_beats_category_ordering_on_held_out_queues():
    queues = compare()
    assert len(queues) == 3
    assert sum(row["model_hits"] for row in queues.values()) == 6
    assert sum(row["category_hits"] for row in queues.values()) == 3
    assert sum(row["rules_hits"] for row in queues.values()) == 6
    assert sum(row["rules_plus_ml_hits"] for row in queues.values()) == 6


def test_urgency_inference_and_unavailability():
    single = {
        "severity": 75,
        "reporters": 1,
        "recent_road_reporters": 1,
        "other_open_incidents": 0,
        "verified": False,
        "waiting_hours": 2,
    }
    burst = dict(single, reporters=8, recent_road_reporters=8, verified=True)
    with TestClient(app) as client:
        endpoint = "/urgency/predict"
        prediction = client.post(endpoint, json={"jobs": [single, burst]})
        assert prediction.status_code == 200, prediction.text
        low, high = prediction.json()["probabilities"]
        assert 0 <= low < high <= 1
        assert prediction.json()["model_version"] == "urgency-demo-logistic-v1"
        assert client.post(endpoint, json={"jobs": []}).status_code == 422
        assert client.post(endpoint, json={"jobs": [dict(single, severity=101)]}).status_code == 422
        app.state.urgency = None
        assert client.post(endpoint, json={"jobs": [single]}).status_code == 503
        assert client.get("/health").status_code == 200
