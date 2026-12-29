"""Compare the classifier with and without romanized and mixed-script training data (issue #40).

Run: python -m app.experiment_romanized [--output report.json]

1. Both training CSVs are split into training and development parts (seed 42). Each candidate
   setting in GRID is fitted on the training parts and scored on the development parts only.
2. The setting with the best mean development macro F1 (Bengali and romanized parts weighted
   equally) is refitted on all training rows.
3. The baseline (the pipeline before #40, on the Bengali CSV only) and the candidate are scored once
   on the 84-complaint benchmark, which takes no part in training or in choosing the setting.
"""

import argparse
import json
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import f1_score
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.model_selection import train_test_split

from app.evaluate_classifier import evaluate, read_benchmark
from app.models.classifier import (
    CATEGORIES,
    PIPELINE_SETTINGS,
    ComplaintClassifier,
    PipelineSettings,
    make_pipeline,
)
from app.train import (
    DEFAULT_DATASET,
    ROMANIZED_DATASET,
    benchmark_texts,
    datasets_hash,
    read_dataset,
)

SEED = 42
BENGALI_DEV_SHARE = 0.2
ROMANIZED_DEV_SHARE = 0.3
# The pipeline and data served before issue #40.
BASELINE_SETTINGS: PipelineSettings = {"analyzer": "char", "ngram_range": (2, 5), "C": 1.0}
GRID: list[PipelineSettings] = [
    {"analyzer": analyzer, "ngram_range": ngrams, "C": c}
    for analyzer in ("char", "char_wb")
    for ngrams in ((2, 5), (1, 4))
    for c in (1.0, 4.0)
]
# A training row this similar to a benchmark row (character 2-5-gram cosine) would be a near copy.
NEAR_COPY = 0.8
PLAIN_TAGS = ("standard", "informal")
# The core API uses the predicted category for priority at this confidence or above
# (apps/api/app/services/civic_service.py), so its precision there matters most.
PRIORITY_CONFIDENCE = 0.6


def nearest_benchmark_rows(texts: list[str], benchmark: list[dict]) -> np.ndarray:
    vectorizer = TfidfVectorizer(analyzer="char", ngram_range=(2, 5)).fit(
        texts + [r["text"] for r in benchmark]
    )
    return cosine_similarity(
        vectorizer.transform(texts), vectorizer.transform([r["text"] for r in benchmark])
    )


def check_independent(texts: list[str], benchmark: list[dict]) -> dict:
    """Refuse exact or near copies of benchmark rows in the new training data."""
    if set(texts) & benchmark_texts():
        raise ValueError("Romanized training data shares a text with the benchmark.")
    similarity = nearest_benchmark_rows(texts, benchmark)
    row, column = np.unravel_index(similarity.argmax(), similarity.shape)
    closest = float(similarity[row, column])
    if closest >= NEAR_COPY:
        raise ValueError(
            f"Training text {texts[row]!r} nearly copies benchmark row {benchmark[column]['id']}."
        )
    return {
        "max_similarity": round(closest, 4),
        "closest_benchmark_id": benchmark[column]["id"],
        "threshold": NEAR_COPY,
    }


def split(texts, labels, share):
    return train_test_split(texts, labels, test_size=share, random_state=SEED, stratify=labels)


def macro_f1(model, texts, labels) -> float:
    return round(
        f1_score(
            labels, model.predict(texts), labels=list(CATEGORIES), average="macro", zero_division=0
        ),
        4,
    )


def wrap(pipeline, name: str) -> ComplaintClassifier:
    return ComplaintClassifier(pipeline, {"model_version": name, "data_source": "synthetic"})


def confident(model: ComplaintClassifier, rows: list[dict]) -> dict:
    predictions = [model.predict(row["text"]) for row in rows]
    sure = [
        (p["predicted_category"] == row["category"])
        for p, row in zip(predictions, rows, strict=True)
        if p["confidence"] >= PRIORITY_CONFIDENCE
    ]
    return {
        "threshold": PRIORITY_CONFIDENCE,
        "predictions": len(sure),
        "correct": sum(sure),
        "mean_confidence": round(sum(p["confidence"] for p in predictions) / len(predictions), 4),
    }


def summary(report: dict, rows: list[dict]) -> dict:
    plain = [
        row for row in rows if set(row["tags"]) & set(PLAIN_TAGS) and "mixed" not in row["tags"]
    ]
    bengali_script = [row for row in rows if "romanized" not in row["tags"]]
    wrong = {error["id"] for error in report["errors"]}
    return {
        "macro_f1": report["macro_f1"],
        "accuracy": report["accuracy"],
        "correct": report["examples"] - len(wrong),
        "examples": report["examples"],
        "per_class": report["per_class"],
        "confusion_matrix": report["confusion_matrix"],
        "by_tag": {
            tag: {"correct": s["correct"], "examples": s["examples"]}
            for tag, s in report["by_tag"].items()
        },
        "bengali_script_plain": {
            "correct": sum(row["id"] not in wrong for row in plain),
            "examples": len(plain),
        },
        "bengali_script": {
            "correct": sum(row["id"] not in wrong for row in bengali_script),
            "examples": len(bengali_script),
        },
        "errors": report["errors"],
    }


def run() -> dict:
    bengali, bengali_labels, _ = read_dataset(DEFAULT_DATASET)
    romanized, romanized_labels, romanized_stats = read_dataset(ROMANIZED_DATASET)
    benchmark = read_benchmark()
    independence = check_independent(romanized, benchmark)
    bn_train, bn_dev, bn_train_y, bn_dev_y = split(bengali, bengali_labels, BENGALI_DEV_SHARE)
    ro_train, ro_dev, ro_train_y, ro_dev_y = split(romanized, romanized_labels, ROMANIZED_DEV_SHARE)

    def tune(settings: PipelineSettings, with_romanized: bool) -> dict:
        texts, labels = (
            bn_train + (ro_train if with_romanized else []),
            bn_train_y + (ro_train_y if with_romanized else []),
        )
        model = make_pipeline(**settings).fit(texts, labels)
        bengali_f1, romanized_f1 = (
            macro_f1(model, bn_dev, bn_dev_y),
            macro_f1(model, ro_dev, ro_dev_y),
        )
        return {
            **settings,
            "ngram_range": list(settings["ngram_range"]),
            "bengali_dev_macro_f1": bengali_f1,
            "romanized_dev_macro_f1": romanized_f1,
            "mean_dev_macro_f1": round((bengali_f1 + romanized_f1) / 2, 4),
        }

    baseline_dev = tune(BASELINE_SETTINGS, with_romanized=False)
    grid = [tune(settings, with_romanized=True) for settings in GRID]
    best = max(
        range(len(GRID)), key=lambda index: grid[index]["mean_dev_macro_f1"]
    )  # first wins ties
    chosen = GRID[best]

    baseline = make_pipeline(**BASELINE_SETTINGS).fit(bengali, bengali_labels)
    candidate = make_pipeline(**chosen).fit(bengali + romanized, bengali_labels + romanized_labels)
    # Old settings with the new data: separates the effect of the data from the tuning.
    data_only = make_pipeline(**BASELINE_SETTINGS).fit(
        bengali + romanized, bengali_labels + romanized_labels
    )
    models = {
        name: wrap(model, name)
        for name, model in (
            ("baseline", baseline),
            ("data_only", data_only),
            ("candidate", candidate),
        )
    }
    results = {name: evaluate(model, benchmark) for name, model in models.items()}
    before = {error["id"] for error in results["baseline"]["errors"]}
    after = {error["id"] for error in results["candidate"]["errors"]}
    return {
        "method": __doc__.split("\n\n", 1)[1].strip(),
        "seed": SEED,
        "training_data": {
            "bengali": {
                "file": DEFAULT_DATASET.name,
                "sha256": datasets_hash([DEFAULT_DATASET]),
                "unique_rows": len(bengali),
                "development_rows": len(bn_dev),
            },
            "romanized": {
                "file": ROMANIZED_DATASET.name,
                "sha256": datasets_hash([ROMANIZED_DATASET]),
                "unique_rows": len(romanized),
                "development_rows": len(ro_dev),
                "class_counts": romanized_stats["class_counts"],
            },
        },
        "benchmark_independence": independence,
        "development": {
            "baseline": baseline_dev,
            "grid": grid,
            "chosen": grid[best],
            "served_settings_match": chosen == PIPELINE_SETTINGS,
        },
        "benchmark": {
            "file": "classifier_benchmark_bn.csv",
            "baseline": {
                **summary(results["baseline"], benchmark),
                "priority_confidence": confident(models["baseline"], benchmark),
            },
            "data_only": {
                **summary(results["data_only"], benchmark),
                "priority_confidence": confident(models["data_only"], benchmark),
            },
            "candidate": {
                **summary(results["candidate"], benchmark),
                "priority_confidence": confident(models["candidate"], benchmark),
            },
            "fixed": sorted(before - after),
            "broken": sorted(after - before),
        },
        "limitations": (
            "All training and benchmark text was written by the project team for this purpose, not "
            "collected from residents. 84 benchmark rows and 54 romanized development rows are too "
            "few for precise scores; one benchmark example moves a category's recall by 7 points."
        ),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--output", type=Path, help="also write the report as JSON")
    args = parser.parse_args()
    try:
        report = run()
    except (ValueError, OSError) as error:
        parser.exit(1, f"Experiment failed: {error}\n")
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
        )
    chosen = report["development"]["chosen"]
    print(f"Chosen on development data: {chosen}")
    for name in ("baseline", "data_only", "candidate"):
        result = report["benchmark"][name]
        tags = ", ".join(
            f"{tag} {s['correct']}/{s['examples']}" for tag, s in result["by_tag"].items()
        )
        print(
            f"{name}: macro F1 {result['macro_f1']:.3f}, {result['correct']}/{result['examples']} correct; {tags}"
        )
    print(f"fixed {report['benchmark']['fixed']}")
    print(f"broken {report['benchmark']['broken']}")


if __name__ == "__main__":
    main()
