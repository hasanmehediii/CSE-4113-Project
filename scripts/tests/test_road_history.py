"""Synthetic road history: adding a catalog road must not change another road's profile."""
import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "road_history", Path(__file__).resolve().parents[1] / "generate-road-history.py")
history = importlib.util.module_from_spec(spec)
spec.loader.exec_module(history)

EXISTING = {"id": "existing-road", "flood_factor": 0.6, "traffic_factor": 0.8}
ADDED = {"id": "added-road", "flood_factor": 0.9, "traffic_factor": 0.9}


class RoadHistoryTests(unittest.TestCase):
    def test_adding_a_road_keeps_other_roads_unchanged(self):
        alone, alone_samples = history.simulate([EXISTING])
        with_new, with_new_samples = history.simulate([ADDED, EXISTING])
        self.assertEqual(alone_samples, with_new_samples)
        self.assertEqual(alone[EXISTING["id"]], with_new[EXISTING["id"]])

    def test_same_seed_gives_same_history(self):
        self.assertEqual(history.simulate([EXISTING]), history.simulate([EXISTING]))


if __name__ == "__main__":
    unittest.main()
