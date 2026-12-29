"""Issue #40: romanized and mixed-script training data, tuned on a development split."""

import csv
import hashlib

import pytest
from fastapi.testclient import TestClient

from app import evaluate_classifier as bench
from app import experiment_romanized as experiment
from app.core.config import get_settings
from app.main import app
from app.models.classifier import CATEGORIES, PIPELINE_SETTINGS, ComplaintClassifier
from app.train import (
    DEFAULT_DATASET,
    DEFAULT_DATASETS,
    ROMANIZED_DATASET,
    datasets_hash,
    read_dataset,
    read_datasets,
    train,
)


@pytest.fixture(scope="module")
def report():
    return experiment.run()


@pytest.fixture(scope="module")
def served(tmp_path_factory):
    path = tmp_path_factory.mktemp("model") / "classifier.joblib"
    return path, train(DEFAULT_DATASETS, path)


def test_the_romanized_data_is_balanced_and_independent_of_the_benchmark():
    with ROMANIZED_DATASET.open(encoding="utf-8") as source:
        rows = list(csv.DictReader(source))
    assert {
        category: sum(r["category"] == category for r in rows) for category in CATEGORIES
    } == dict.fromkeys(CATEGORIES, 30)
    assert {r["style"] for r in rows} == {"romanized", "english", "mixed"}
    texts = read_dataset(ROMANIZED_DATASET)[0]
    independence = experiment.check_independent(texts, bench.read_benchmark())
    assert independence["max_similarity"] < experiment.NEAR_COPY


def test_near_copies_of_benchmark_rows_are_refused():
    benchmark = bench.read_benchmark()
    copy = benchmark[0]["text"].rstrip("।") + " ভাই"
    with pytest.raises(ValueError, match="nearly copies"):
        experiment.check_independent([copy, "ekdom notun obhijog"], benchmark)
    with pytest.raises(ValueError, match="shares a text"):
        experiment.check_independent([benchmark[0]["text"]], benchmark)


def test_datasets_merge_and_hash(tmp_path):
    single = datasets_hash([DEFAULT_DATASET])
    assert single == hashlib.sha256(DEFAULT_DATASET.read_bytes()).hexdigest()
    texts, labels, stats = read_datasets(DEFAULT_DATASETS)
    assert stats["unique_rows"] == len(read_dataset(DEFAULT_DATASET)[0]) + len(
        read_dataset(ROMANIZED_DATASET)[0]
    )
    assert len(texts) == len(labels) == stats["unique_rows"]
    text, label = texts[0], labels[0]
    clash = tmp_path / "clash.csv"
    with clash.open("w", encoding="utf-8", newline="") as output:
        writer = csv.writer(output)
        writer.writerow(["id", "text_bn", "category"])
        other = next(c for c in CATEGORIES if c != label)
        writer.writerow(["c0", text, other])
        writer.writerows(
            (f"c{i}", f"নতুন অভিযোগ {c} {i}", c) for i, c in enumerate(CATEGORIES * 2, 1)
        )
    with pytest.raises(ValueError, match="labeled differently"):
        read_datasets([DEFAULT_DATASET, clash])


def test_tuning_uses_development_data_and_the_served_settings_follow_it(report):
    development = report["development"]
    assert development["served_settings_match"] is True
    assert development["chosen"]["mean_dev_macro_f1"] == max(
        g["mean_dev_macro_f1"] for g in development["grid"]
    )
    assert {key: development["chosen"][key] for key in ("analyzer", "C")} == {
        key: PIPELINE_SETTINGS[key] for key in ("analyzer", "C")
    }
    data = report["training_data"]
    assert data["romanized"]["development_rows"] == 54 and data["bengali"]["development_rows"] == 59


def test_the_candidate_beats_the_baseline_on_the_same_benchmark(report):
    baseline, candidate = report["benchmark"]["baseline"], report["benchmark"]["candidate"]
    assert baseline["examples"] == candidate["examples"] == 84
    assert baseline["macro_f1"] == pytest.approx(0.6486, abs=1e-4)  # the #31 result
    assert candidate["macro_f1"] > baseline["macro_f1"]
    for tag in ("mixed", "romanized"):
        assert candidate["by_tag"][tag]["correct"] > baseline["by_tag"][tag]["correct"]
    for tag in ("standard", "informal"):  # Bengali-script text must not get worse
        assert candidate["by_tag"][tag]["correct"] >= baseline["by_tag"][tag]["correct"]
    assert set(candidate["per_class"]) == set(CATEGORIES)
    # The API uses the predicted priority at confidence >= 0.6, so those predictions must be precise.
    sure = candidate["priority_confidence"]
    assert (
        sure["threshold"] == 0.6
        and sure["predictions"]
        and sure["correct"] / sure["predictions"] >= 0.9
    )
    fixed, broken = set(report["benchmark"]["fixed"]), set(report["benchmark"]["broken"])
    assert len(fixed) - len(broken) == candidate["correct"] - baseline["correct"]


def test_the_served_model_records_its_data_and_scores_the_same_on_the_benchmark(served, report):
    path, metadata = served
    assert [d["name"] for d in metadata["datasets"]] == [
        DEFAULT_DATASET.name,
        ROMANIZED_DATASET.name,
    ]
    assert metadata["dataset_sha256"] == datasets_hash(DEFAULT_DATASETS)
    assert metadata["pipeline_settings"]["analyzer"] == PIPELINE_SETTINGS["analyzer"]
    result = bench.run(path)
    assert result["macro_f1"] == report["benchmark"]["candidate"]["macro_f1"]
    with pytest.raises(ValueError, match="--training-dataset"):
        bench.run(path, training=DEFAULT_DATASET)


def test_classify_keeps_its_response_fields_for_romanized_text(served, monkeypatch):
    path, _ = served
    model = ComplaintClassifier.load(path)
    assert (
        model.predict("manhole er dhakna nai, gorto ta khola")["predicted_category"]
        == "open_manhole"
    )
    monkeypatch.setenv("ML_MODEL_PATH", str(path))
    get_settings.cache_clear()
    try:
        with TestClient(app) as client:
            body = client.post(
                "/classify", json={"text": "rastay hatu pani, brishti te sob dube gese"}
            ).json()
    finally:
        get_settings.cache_clear()
    assert set(body) == {
        "predicted_category",
        "confidence",
        "probabilities",
        "model_version",
        "data_source",
    }
    assert (
        set(body["probabilities"]) == set(CATEGORIES) and body["predicted_category"] in CATEGORIES
    )
