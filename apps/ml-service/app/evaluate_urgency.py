"""Compare category ordering with the demo classifier on held-out queues."""

from collections import defaultdict

from app.models.urgency import load_examples, train_urgency_model


def compare(top=3):
    queues = defaultdict(list)
    for queue, job, emergency in load_examples():
        if queue != "train":
            queues[queue].append((job, emergency))
    model = train_urgency_model()
    result = {}
    for queue, examples in queues.items():
        # Rows are listed from oldest to newest within each demo queue.
        scores = model.predict_proba([job.features() for job, _ in examples])[:, 1]
        by_category = sorted(examples, key=lambda item: -item[0].severity)
        by_model = sorted(zip(scores, examples, strict=True), key=lambda item: -item[0])
        result[queue] = {
            "jobs": len(examples),
            "emergencies": sum(label for _, label in examples),
            "category_hits": sum(label for _, label in by_category[:top]),
            "model_hits": sum(label for _, (_, label) in by_model[:top]),
        }
    return result


if __name__ == "__main__":
    results = compare()
    for queue, metrics in results.items():
        print(f"{queue}: {metrics}")
    total = sum(row["emergencies"] for row in results.values())
    for key in ("category_hits", "model_hits"):
        print(f"{key} recall@3: {sum(row[key] for row in results.values())}/{total}")
