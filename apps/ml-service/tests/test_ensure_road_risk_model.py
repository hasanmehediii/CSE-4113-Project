import joblib
import pytest

from app import ensure_road_risk_model as ensure_module
from app.models.road_features import DATASET_FEATURES
from app.models.road_risk import CATALOG, RoadRiskModel, StaleMappingError


def old_catalog_artifact():
    # Saved before a corridor was added (issue #16): one current road is missing.
    roads = {road["id"]: ["S1"] for road in CATALOG[:-1]}
    return {"format": 2, "features": DATASET_FEATURES, "model": None, "metadata": {},
            "profiles": {"S1": {}}, "road_segments": roads}


def test_model_from_an_older_catalog_is_reported_as_stale(tmp_path):
    path = tmp_path / "road-risk.joblib"
    joblib.dump(old_catalog_artifact(), path)
    with pytest.raises(StaleMappingError):
        RoadRiskModel.load(path)


@pytest.fixture
def fake_load(monkeypatch):
    """Treat files written by the fake trainer as loadable; everything else loads normally."""
    real = RoadRiskModel.load

    def load(path):
        return "model" if path.read_bytes() == b"trained" else real(path)

    monkeypatch.setattr(ensure_module.RoadRiskModel, "load", load)


def fake_trainer(path):
    path.write_bytes(b"trained")


def test_stale_model_is_kept_and_retrained(tmp_path, fake_load):
    path = tmp_path / "road-risk.joblib"
    joblib.dump(old_catalog_artifact(), path)
    assert ensure_module.ensure(path, fake_trainer) == "retrained"
    assert path.read_bytes() == b"trained"
    assert (tmp_path / "road-risk.joblib.stale").is_file()


def test_missing_model_is_trained_and_current_model_is_untouched(tmp_path, fake_load):
    path = tmp_path / "road-risk.joblib"
    assert ensure_module.ensure(path, fake_trainer) == "trained"
    assert ensure_module.ensure(path, lambda _: pytest.fail("must not retrain")) == "loaded"


def test_incompatible_model_is_never_overwritten(tmp_path, fake_load):
    path = tmp_path / "road-risk.joblib"
    joblib.dump({"format": 99, "features": []}, path)
    before = path.read_bytes()
    with pytest.raises(ValueError, match="Incompatible"):
        ensure_module.ensure(path, lambda _: pytest.fail("must not retrain"))
    assert path.read_bytes() == before


def test_failed_retrain_restores_the_original_file(tmp_path, fake_load):
    path = tmp_path / "road-risk.joblib"
    joblib.dump(old_catalog_artifact(), path)
    before = path.read_bytes()

    def broken_trainer(_):
        raise RuntimeError("training failed")

    with pytest.raises(RuntimeError):
        ensure_module.ensure(path, broken_trainer)
    assert path.read_bytes() == before
