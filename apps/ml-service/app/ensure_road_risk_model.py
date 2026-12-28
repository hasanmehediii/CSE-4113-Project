"""Make sure the configured road models can be served before the ML service starts.

Run: python -m app.ensure_road_risk_model

- No artifact: train one from the checked-in data.
- Artifact trained for an older road catalog or segment mapping (for example after a pull
  that added corridors): the service would refuse it and every road prediction would
  return 503. Keep the old file next to it as ``*.stale`` and retrain from the checked-in
  data, printing why.
- Any other load failure (unknown format, unreadable file): leave the file alone and exit
  non-zero, so a deliberately chosen artifact is never replaced.

The 60-minute road-forecast model follows the same rules (its data is the timestamped road
history), but a failure there only prints a warning: the rest of the map works without it.
"""

import subprocess
import sys
from pathlib import Path

from app.core.config import get_settings
from app.models.road_forecast import RoadForecastModel
from app.models.road_risk import RoadRiskModel, StaleMappingError


def train(path: Path) -> None:
    subprocess.run([sys.executable, "-m", "app.train_road_risk", "--output", str(path)], check=True)


def train_forecast(path: Path) -> None:
    subprocess.run(
        [sys.executable, "-m", "app.train_road_forecast", "--output", str(path)], check=True
    )


def ensure(path: Path, trainer=train, model=RoadRiskModel, name: str = "road-risk") -> str:
    """Return what was done: ``loaded``, ``trained`` or ``retrained``."""
    if not path.is_file():
        print(f"No {name} model at {path}. Training from the checked-in data.", flush=True)
        trainer(path)
        model.load(path)
        return "trained"
    try:
        model.load(path)
        return "loaded"
    except StaleMappingError as error:
        stale = path.with_name(path.name + ".stale")
        path.replace(stale)
        print(f"{name.capitalize()} model is out of date: {error}.", flush=True)
        print(f"Kept the old file as {stale} and retraining from the checked-in data.", flush=True)
        try:
            trainer(path)
            model.load(path)
        except BaseException:
            if not path.is_file():
                stale.replace(path)  # Leave the original in place if retraining fails.
            raise
        return "retrained"


def ensure_forecast() -> None:
    path = get_settings().road_forecast_model_path
    try:
        print(
            f"Road-forecast model: {ensure(path, train_forecast, RoadForecastModel, 'road-forecast')} ({path})",
            flush=True,
        )
    except Exception as error:  # noqa: BLE001 - optional feature: report it and start without it.
        print(f"Road-forecast model is not available: {error}", file=sys.stderr)
        print("Retrain explicitly with: uv run python -m app.train_road_forecast", file=sys.stderr)


def main() -> int:
    ensure_forecast()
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
