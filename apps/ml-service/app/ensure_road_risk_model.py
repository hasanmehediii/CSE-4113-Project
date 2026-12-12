"""Make sure the configured road-risk model can be served before the ML service starts.

Run: python -m app.ensure_road_risk_model

- No artifact: train one from the checked-in data.
- Artifact trained for an older road catalog or segment mapping (for example after a pull
  that added corridors): the service would refuse it and every road prediction would
  return 503. Keep the old file next to it as ``*.stale`` and retrain from the checked-in
  data, printing why.
- Any other load failure (unknown format, unreadable file): leave the file alone and exit
  non-zero, so a deliberately chosen artifact is never replaced.
"""
import subprocess
import sys
from pathlib import Path

from app.core.config import get_settings
from app.models.road_risk import RoadRiskModel, StaleMappingError


def train(path: Path) -> None:
    subprocess.run([sys.executable, "-m", "app.train_road_risk", "--output", str(path)], check=True)


def ensure(path: Path, trainer=train) -> str:
    """Return what was done: ``loaded``, ``trained`` or ``retrained``."""
    if not path.is_file():
        print(f"No road-risk model at {path}. Training from the checked-in data.", flush=True)
        trainer(path)
        RoadRiskModel.load(path)
        return "trained"
    try:
        RoadRiskModel.load(path)
        return "loaded"
    except StaleMappingError as error:
        stale = path.with_name(path.name + ".stale")
        path.replace(stale)
        print(f"Road-risk model is out of date: {error}.", flush=True)
        print(f"Kept the old file as {stale} and retraining from the checked-in data.", flush=True)
        try:
            trainer(path)
            RoadRiskModel.load(path)
        except BaseException:
            if not path.is_file():
                stale.replace(path)  # Leave the original in place if retraining fails.
            raise
        return "retrained"


def main() -> int:
    path = get_settings().road_risk_model_path
    try:
        print(f"Road-risk model: {ensure(path)} ({path})", flush=True)
    except subprocess.CalledProcessError:
        print("Road-risk model training failed. Check the training output above.", file=sys.stderr)
        return 1
    except Exception as error:  # noqa: BLE001 - any load failure is reported, never overwritten.
        print(f"Existing road-risk model could not be loaded: {error}", file=sys.stderr)
        print("Retrain explicitly with: uv run python -m app.train_road_risk", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
