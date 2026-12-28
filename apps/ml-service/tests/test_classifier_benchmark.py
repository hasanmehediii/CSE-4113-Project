import csv
import hashlib
import re

import pytest

from app import evaluate_classifier as bench
from app.models.classifier import CATEGORIES, ComplaintClassifier
from app.train import DEFAULT_DATASET, DEFAULT_DATASETS, read_dataset, train


@pytest.fixture(scope="module")
def model_path(tmp_path_factory):
    path = tmp_path_factory.mktemp("model") / "classifier.joblib"
    train(DEFAULT_DATASETS, path)
    return path


def write_benchmark(path, rows):
    with path.open("w", encoding="utf-8", newline="") as output:
        writer = csv.writer(output)
        writer.writerow(["id", "text_bn", "category", "tags"])
        writer.writerows(rows)
    return path


def test_the_benchmark_covers_every_category_tag_and_stays_out_of_training():
    rows = bench.read_benchmark()
    counts = {category: sum(row["category"] == category for row in rows) for category in CATEGORIES}
    assert min(counts.values()) >= 10
    assert {tag for row in rows for tag in row["tags"]} == set(bench.TAGS)
    training = set(read_dataset(DEFAULT_DATASET)[0])
    assert not [row["id"] for row in rows if row["text"] in training]
    # Fictional complaints: no phone numbers, e-mail addresses or links.
    for row in rows:
        assert not re.search(r"[0-9০-৯]{5,}|@|https?://", row["text"]), row["id"]


def test_the_evaluator_reports_macro_f1_per_category_scores_and_a_confusion_matrix(model_path):
    report = bench.run(model_path)
    rows = bench.read_benchmark()
    assert report["examples"] == len(rows) and report["benchmark"] == bench.BENCHMARK.name
    assert 0 <= report["macro_f1"] <= 1 and 0 <= report["accuracy"] <= 1
    assert set(report["per_class"]) == set(CATEGORIES)
    for category, scores in report["per_class"].items():
        assert set(scores) >= {"precision", "recall", "f1-score", "support"}
        assert scores["support"] == report["class_counts"][category]
    matrix = report["confusion_matrix"]
    assert report["confusion_matrix_labels"] == list(CATEGORIES) and len(matrix) == 6
    assert sum(map(sum, matrix)) == len(rows)
    correct = sum(matrix[i][i] for i in range(6))
    assert len(report["errors"]) == len(rows) - correct
    assert sum(c["count"] for c in report["common_confusions"]) == len(report["errors"])
    for tag, scores in report["by_tag"].items():
        assert scores["examples"] == sum(tag in row["tags"] for row in rows)
    # The same artifact and benchmark always give the same report.
    assert bench.run(model_path)["errors"] == report["errors"]


def test_a_benchmark_shared_with_training_is_refused(model_path, tmp_path):
    leaked_text = read_dataset(DEFAULT_DATASET)[0][0]
    rows = [
        (f"x{i}", f"নতুন অভিযোগ {category}", category, "standard")
        for i, category in enumerate(CATEGORIES)
    ]
    leaked = write_benchmark(
        tmp_path / "leaked.csv", [*rows, ("leak", leaked_text, "other", "standard")]
    )
    with pytest.raises(ValueError, match="leak"):
        bench.run(model_path, leaked)
    clean = write_benchmark(tmp_path / "clean.csv", rows)
    with pytest.raises(ValueError, match="--training-dataset"):
        bench.run(model_path, clean, training=clean)
    model = ComplaintClassifier.load(model_path)
    model.metadata = {
        **model.metadata,
        "dataset_sha256": hashlib.sha256(clean.read_bytes()).hexdigest(),
    }
    with pytest.raises(ValueError, match="trained on the benchmark"):
        bench.check_independent(model, clean, bench.read_benchmark(clean), DEFAULT_DATASET)


def test_training_refuses_benchmark_texts(tmp_path):
    texts, labels, _ = read_dataset(DEFAULT_DATASET)
    held_out = bench.read_benchmark()[0]
    path = tmp_path / "train.csv"
    with path.open("w", encoding="utf-8", newline="") as output:
        writer = csv.writer(output)
        writer.writerow(["id", "text_bn", "category"])
        writer.writerows(
            (i, text, label) for i, (text, label) in enumerate(zip(texts, labels, strict=True))
        )
        writer.writerow(("held", held_out["text"], held_out["category"]))
    with pytest.raises(ValueError, match="held-out benchmark"):
        train(path, tmp_path / "model.joblib")
    assert not (tmp_path / "model.joblib").exists()


@pytest.mark.parametrize(
    "row, message",
    [
        (("a", "অভিযোগ", "other", "slang"), "tags"),
        (("a", "অভিযোগ", "other", ""), "tags"),
        (("a", "অভিযোগ", "unknown", "standard"), "unknown category"),
        (("a", " ", "other", "standard"), "text_bn"),
    ],
)
def test_bad_benchmark_rows_are_rejected(tmp_path, row, message):
    with pytest.raises(ValueError, match=message):
        bench.read_benchmark(write_benchmark(tmp_path / "bad.csv", [row]))


def test_a_benchmark_missing_a_category_is_rejected(tmp_path):
    rows = [
        (str(i), f"অভিযোগ {i}", category, "standard") for i, category in enumerate(CATEGORIES[:-1])
    ]
    with pytest.raises(ValueError, match="missing other"):
        bench.read_benchmark(write_benchmark(tmp_path / "five.csv", rows))
