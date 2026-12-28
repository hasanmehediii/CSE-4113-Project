"""Evaluate the saved complaint classifier on hand-written Bengali benchmark complaints.

Run: python -m app.evaluate_classifier [--model weights/classifier.joblib] [--output report.json]

The benchmark is written independently of the training templates and is never used for
training or for choosing thresholds: the model's own top category is scored as it is. The
run is refused if the model was trained on the benchmark or shares a text with its training data.
"""

import argparse
import csv
import hashlib
import json
from collections import Counter
from collections.abc import Sequence
from pathlib import Path

from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score

from app.core.config import get_settings
from app.models.classifier import CATEGORIES, ComplaintClassifier, normalize_text
from app.train import BENCHMARK_DATASET as BENCHMARK
from app.train import DEFAULT_DATASETS, datasets_hash, read_datasets

# standard: plain written Bangla. informal: colloquial forms and misspellings. mixed: Bangla and
# English together. romanized: Latin script only. confusable: written to sit near another category.
TAGS = ("standard", "informal", "mixed", "romanized", "confusable")


def read_benchmark(path: Path = BENCHMARK) -> list[dict]:
    rows, ids, texts = [], set(), set()
    with path.open(encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        if not {"id", "text_bn", "category", "tags"}.issubset(reader.fieldnames or []):
            raise ValueError("Benchmark CSV must contain id, text_bn, category, and tags columns.")
        for line, row in enumerate(reader, start=2):
            identifier = (row.get("id") or "").strip()
            text = normalize_text(row.get("text_bn") or "")
            category = (row.get("category") or "").strip()
            tags = [tag.strip() for tag in (row.get("tags") or "").split(";") if tag.strip()]
            if not identifier or identifier in ids:
                raise ValueError(f"Row {line}: id must be nonempty and unique.")
            if not text or len(text) > 5000:
                raise ValueError(f"Row {line}: text_bn must contain 1 to 5000 characters.")
            if text in texts:
                raise ValueError(f"Row {line}: duplicate benchmark text.")
            if category not in CATEGORIES:
                raise ValueError(f"Row {line}: unknown category {category!r}.")
            if not tags or any(tag not in TAGS for tag in tags):
                raise ValueError(f"Row {line}: tags must be one or more of {', '.join(TAGS)}.")
            ids.add(identifier)
            texts.add(text)
            rows.append({"id": identifier, "text": text, "category": category, "tags": tags})
    missing = [
        category for category in CATEGORIES if not any(r["category"] == category for r in rows)
    ]
    if missing:
        raise ValueError(f"The benchmark needs every category; missing {', '.join(missing)}.")
    return rows


def check_independent(
    model: ComplaintClassifier, benchmark: Path, rows: list[dict], training: Path | Sequence[Path]
):
    """Refuse a benchmark that the model was trained on or that shares texts with its data."""
    training = [training] if isinstance(training, Path | str) else list(training)
    training = [Path(path) for path in training]
    trained_on = model.metadata.get("dataset_sha256")
    if trained_on == hashlib.sha256(benchmark.read_bytes()).hexdigest():
        raise ValueError(
            "The model was trained on the benchmark itself; retrain on the training data."
        )
    if trained_on != datasets_hash(training):
        raise ValueError(
            f"The model was trained on {model.metadata.get('dataset')!r}, not "
            f"{' + '.join(path.name for path in training)}. Pass those files with "
            "--training-dataset (repeat it for several) so overlap can be checked."
        )
    seen = set(read_datasets(training)[0])
    leaked = [row["id"] for row in rows if row["text"] in seen]
    if leaked:
        raise ValueError(f"Benchmark texts also occur in the training data: {', '.join(leaked)}.")


def evaluate(model: ComplaintClassifier, rows: list[dict]) -> dict:
    predictions = [model.predict(row["text"]) for row in rows]
    expected = [row["category"] for row in rows]
    predicted = [prediction["predicted_category"] for prediction in predictions]
    by_tag = {}
    for tag in TAGS:
        hits = [
            e == p
            for row, e, p in zip(rows, expected, predicted, strict=True)
            if tag in row["tags"]
        ]
        by_tag[tag] = {
            "examples": len(hits),
            "correct": sum(hits),
            "accuracy": round(sum(hits) / len(hits), 4) if hits else None,
        }
    errors = [
        {
            "id": row["id"],
            "text": row["text"],
            "tags": row["tags"],
            "expected": e,
            "predicted": p,
            "confidence": round(prediction["confidence"], 4),
        }
        for row, e, p, prediction in zip(rows, expected, predicted, predictions, strict=True)
        if e != p
    ]
    confusions = Counter((error["expected"], error["predicted"]) for error in errors)
    return {
        "examples": len(rows),
        "class_counts": dict(Counter(expected)),
        "accuracy": round(accuracy_score(expected, predicted), 4),
        "macro_f1": round(
            f1_score(
                expected, predicted, labels=list(CATEGORIES), average="macro", zero_division=0
            ),
            4,
        ),
        "per_class": {
            category: {
                key: int(value) if key == "support" else round(value, 4)
                for key, value in scores.items()
            }
            for category, scores in classification_report(
                expected, predicted, labels=list(CATEGORIES), output_dict=True, zero_division=0
            ).items()
            if category in CATEGORIES
        },
        "confusion_matrix_labels": list(CATEGORIES),
        "confusion_matrix": confusion_matrix(expected, predicted, labels=list(CATEGORIES)).tolist(),
        "by_tag": by_tag,
        "common_confusions": [
            {"expected": e, "predicted": p, "count": n} for (e, p), n in confusions.most_common()
        ],
        "errors": errors,
    }


def run(
    model_path: Path,
    benchmark: Path = BENCHMARK,
    training: Path | Sequence[Path] = DEFAULT_DATASETS,
) -> dict:
    model = ComplaintClassifier.load(model_path)
    rows = read_benchmark(benchmark)
    check_independent(model, benchmark, rows, training)
    return {
        "model_version": model.metadata["model_version"],
        "model_data_source": model.metadata["data_source"],
        "training_dataset": model.metadata["dataset"],
        "benchmark": benchmark.name,
        "benchmark_sha256": hashlib.sha256(benchmark.read_bytes()).hexdigest(),
        "method": "top category of the saved model; no thresholds, no training on the benchmark",
        **evaluate(model, rows),
        "limitations": (
            "Small hand-written benchmark by one team, not real resident complaints. Labels "
            "reflect the authors' reading of the category definitions. Too few examples per "
            "category and tag for precise scores; treat differences of one or two examples as noise."
        ),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--model", type=Path, default=get_settings().model_path)
    parser.add_argument("--benchmark", type=Path, default=BENCHMARK)
    parser.add_argument(
        "--training-dataset",
        type=Path,
        action="append",
        help="a CSV the model was trained on, to check for overlap; repeat for "
        "several (default: the bundled training datasets)",
    )
    parser.add_argument("--output", type=Path, help="also write the report as JSON")
    args = parser.parse_args()
    if not args.model.is_file():
        parser.exit(1, f"No classifier at {args.model}. Train one first: python -m app.train\n")
    try:
        report = run(args.model, args.benchmark, args.training_dataset or DEFAULT_DATASETS)
    except (ValueError, OSError) as error:
        parser.exit(1, f"Evaluation failed: {error}\n")
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
        )
    print(f"Model {report['model_version']} on {report['examples']} benchmark complaints")
    print(f"Accuracy {report['accuracy']:.3f}, macro F1 {report['macro_f1']:.3f}")
    for category, scores in report["per_class"].items():
        print(
            f"  {category:<24} precision {scores['precision']:.3f}  recall {scores['recall']:.3f}"
            f"  support {scores['support']}"
        )
    for tag, scores in report["by_tag"].items():
        print(f"  tag {tag:<12} {scores['correct']}/{scores['examples']} correct")
    for mistake in report["errors"]:
        print(
            f"  {mistake['id']}: {mistake['expected']} -> {mistake['predicted']} ({mistake['confidence']:.2f})"
        )


if __name__ == "__main__":
    main()
