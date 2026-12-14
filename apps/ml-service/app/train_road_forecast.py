"""Train and evaluate the 60-minute road forecast on timestamped synthetic history.

Run: python -m app.train_road_forecast [--output weights/road-forecast.joblib]

Hours whose target falls before --split train the model; later hours are held out and
compared with a road-by-hour average. The evaluated model is the one that is saved.
"""
import argparse
import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path

import joblib
import numpy as np
import sklearn
from sklearn.ensemble import HistGradientBoostingClassifier

from app.core.config import get_settings
from app.models import road_forecast as forecast

SEED = 42
SPLIT = "2025-01-01T00:00:00+06:00"
# Citizens report on some hours only, and weather can be down; train with the same gaps.
OBSERVED_SHARE = 0.5
RAIN_SHARE = 0.8
NOTICE = "Trained on simulated history. Not observed Dhaka traffic or flooding, and not a verified forecast."


def build_rows(times, rain, labels, seed: int = SEED):
    """One row per road and issue hour t: inputs up to t, label at t + 1 hour."""
    rng = np.random.default_rng(seed)
    window = forecast.OBSERVATION_HOURS
    issue = np.arange(window - 1, len(times) - 1)
    calendar = np.array([forecast.calendar_features(times[t + 1]) for t in issue])
    rain_3h = np.convolve(rain, np.ones(3))[: len(rain)]
    blocks, targets, hours = [], [], []
    for index, states in enumerate(labels.values()):
        observed = []
        for hazard in range(len(forecast.HAZARDS)):
            age = rng.integers(0, window, len(issue))
            seen = rng.random(len(issue)) < OBSERVED_SHARE
            observed += [np.where(seen, states[issue - age, hazard], np.nan), np.where(seen, age, np.nan)]
        known = rng.random(len(issue)) < RAIN_SHARE
        blocks.append(np.column_stack([calendar, np.full(len(issue), index), *observed,
                                       np.where(known, rain[issue], np.nan), np.where(known, rain_3h[issue], np.nan)]))
        targets.append(states[issue + 1])
        hours.append(issue + 1)
    return np.vstack(blocks), np.vstack(targets), np.concatenate(hours)


def brier(probability, actual) -> float:
    return float(np.mean((probability - actual) ** 2))


def train(split: datetime):
    times, rain, labels, history_hash = forecast.read_history()
    matrix, targets, hours = build_rows(times, rain, labels)
    before = np.array([time < split for time in times])
    training = before[hours]
    testing = ~training
    if not training.any() or not testing.any():
        raise ValueError("The split must leave hours on both sides")
    road = matrix[:, forecast.FEATURES.index("road")].astype(int)
    hour = np.array([time.hour for time in times])[hours]
    first_observation = forecast.FEATURES.index("traffic_observed")
    calendar_only = matrix[testing].copy()
    calendar_only[:, first_observation:] = np.nan
    models, hazards = {}, {}
    for column, hazard in enumerate(forecast.HAZARDS):
        actual = targets[:, column]
        model = HistGradientBoostingClassifier(
            max_iter=120, learning_rate=0.06, max_leaf_nodes=15, min_samples_leaf=60,
            l2_regularization=1.0, early_stopping=False, random_state=SEED,
        ).fit(matrix[training], actual[training])
        averages = np.zeros((len(labels), 24))
        for r in range(len(labels)):
            for h in range(24):
                averages[r, h] = actual[training & (road == r) & (hour == h)].mean()
        scores = {
            "brier": brier(model.predict_proba(matrix[testing])[:, 1], actual[testing]),
            "baseline_brier": brier(averages[road[testing], hour[testing]], actual[testing]),
            "brier_without_observations_or_rain": brier(model.predict_proba(calendar_only)[:, 1], actual[testing]),
        }
        models[hazard] = model
        hazards[hazard] = {**{key: round(value, 4) for key, value in scores.items()},
                           "improvement": round(1 - scores["brier"] / scores["baseline_brier"], 4),
                           "training_positives": int(actual[training].sum()),
                           "test_positives": int(actual[testing].sum())}
    recipe = history_hash + hashlib.sha256(
        Path(__file__).read_text("utf-8").encode() + Path(forecast.__file__).read_text("utf-8").encode()).hexdigest()
    evaluation = {
        "method": "train on earlier hours, test on later hours",
        "metric": "Brier score (lower is better)", "baseline": "average for the same road and hour",
        "train_period": [times[hours[training].min()].isoformat(), times[hours[training].max()].isoformat()],
        "test_period": [times[hours[testing].min()].isoformat(), times[hours[testing].max()].isoformat()],
        "training_samples": int(training.sum()), "test_samples": int(testing.sum()), "hazards": hazards,
    }
    metadata = {
        "model_version": "road-forecast-60m-v1-" + hashlib.sha256((recipe + split.isoformat()).encode()).hexdigest()[:12],
        "trained_at": datetime.now(UTC).isoformat(), "data_source": "synthetic", "notice": NOTICE,
        "history_file": forecast.HISTORY.name, "history_sha256": history_hash,
        "horizon_minutes": forecast.HORIZON_MINUTES, "roads": list(labels), "features": forecast.FEATURES,
        "observed_share": OBSERVED_SHARE, "rain_share": RAIN_SHARE, "seed": SEED,
        "sklearn_version": sklearn.__version__, "evaluation": evaluation,
    }
    return {"format": forecast.FORMAT, "features": forecast.FEATURES, "roads": list(labels),
            "models": models, "metadata": metadata}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--output", type=Path, default=get_settings().road_forecast_model_path)
    parser.add_argument("--split", type=datetime.fromisoformat, default=datetime.fromisoformat(SPLIT),
                        help="first held-out Dhaka hour, with offset")
    args = parser.parse_args()
    if args.split.tzinfo is None:
        parser.error("--split needs a UTC offset, such as +06:00")
    artifact = train(args.split)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    temporary = args.output.with_name(args.output.name + ".tmp")
    joblib.dump(artifact, temporary)
    temporary.replace(args.output)  # A failed run never replaces a working model.
    args.output.with_suffix(".report.json").write_text(
        json.dumps(artifact["metadata"], indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(artifact["metadata"]["evaluation"], indent=2))
    print(f"Saved {artifact['metadata']['model_version']} to {args.output}")


if __name__ == "__main__":
    main()
