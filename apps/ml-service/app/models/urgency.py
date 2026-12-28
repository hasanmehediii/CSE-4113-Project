"""Fit a small, deterministic urgency model from bundled demo labels."""

import csv
from pathlib import Path

from pydantic import BaseModel, Field
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

DEMO_DATA = Path(__file__).with_name("urgency_demo.csv")
MODEL_VERSION = "urgency-demo-logistic-v1"


class UrgencyJob(BaseModel):
    severity: int = Field(ge=0, le=100)
    reporters: int = Field(ge=1)
    recent_road_reporters: int = Field(ge=0)
    other_open_incidents: int = Field(ge=0)
    verified: bool
    waiting_hours: int = Field(ge=0)

    def features(self):
        return [
            self.severity,
            min(self.reporters, 9),
            min(self.recent_road_reporters, 9),
            min(self.other_open_incidents, 5),
            int(self.verified),
            min(self.waiting_hours, 24),
        ]


def load_examples(path=DEMO_DATA):
    with path.open(encoding="utf-8", newline="") as file:
        return [
            (row["queue"], UrgencyJob.model_validate(row), int(row["emergency"]))
            for row in csv.DictReader(file)
        ]


def train_urgency_model():
    examples = [
        (job.features(), label) for queue, job, label in load_examples() if queue == "train"
    ]
    features, labels = zip(*examples, strict=True)
    return make_pipeline(StandardScaler(), LogisticRegression(random_state=22)).fit(
        features, labels
    )
