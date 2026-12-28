"""Compare category, rules, and model-assisted rankings on held-out queues."""

from collections import defaultdict
from pathlib import Path
from runpy import run_path

from app.models.urgency import load_examples, train_urgency_model

API_SCORER = Path(__file__).resolve().parents[3] / "apps/api/app/services/urgency.py"


def compare(top=3):
    # Evaluate the deployed rules from source without importing the other service's app package.
    scorer = run_path(str(API_SCORER))
    features_type = scorer["UrgencyFeatures"]
    score_urgency = scorer["score_urgency"]
    queues = defaultdict(list)
    for queue, job, emergency in load_examples():
        if queue != "train":
            queues[queue].append((job, emergency))
    model = train_urgency_model()
    result = {}
    for queue, examples in queues.items():
        # Rows are listed from oldest to newest within each demo queue.
        scores = model.predict_proba([job.features() for job, _ in examples])[:, 1]
        features = [features_type(**job.model_dump()) for job, _ in examples]
        rules = [score_urgency(job)["score"] for job in features]
        hybrid = [
            score_urgency(job, float(prob))["score"]
            for job, prob in zip(features, scores, strict=True)
        ]
        by_category = sorted(examples, key=lambda item: -item[0].severity)
        by_model = sorted(zip(scores, examples, strict=True), key=lambda item: -item[0])
        result[queue] = {
            "jobs": len(examples),
            "emergencies": sum(label for _, label in examples),
            "category_hits": sum(label for _, label in by_category[:top]),
            "model_hits": sum(label for _, (_, label) in by_model[:top]),
        }
        for name, ranking in (("rules_hits", rules), ("rules_plus_ml_hits", hybrid)):
            ordered = sorted(range(len(examples)), key=lambda index: -ranking[index])
            result[queue][name] = sum(examples[index][1] for index in ordered[:top])
    return result


if __name__ == "__main__":
    results = compare()
    for queue, metrics in results.items():
        print(f"{queue}: {metrics}")
    total = sum(row["emergencies"] for row in results.values())
    for key in ("category_hits", "rules_hits", "rules_plus_ml_hits", "model_hits"):
        print(f"{key} recall@3: {sum(row[key] for row in results.values())}/{total}")
