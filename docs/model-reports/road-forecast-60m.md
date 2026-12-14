# 60-minute road forecast

Model: `road-forecast-60m-v1-879159f92951`. Data source: **synthetic**. The scores below show how well the model learned the simulator. They are not evidence of accuracy on real Dhaka roads.

## Results

The model trained on 2024 and was tested on 2025. The baseline is the 2024 average for the same road and hour. Brier score is the mean squared error of the probability, so lower is better.

| Hazard | Model | Baseline | Improvement | Model without reports or rain | Training positives | Test positives |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Traffic jam | 0.1542 | 0.1648 | 6% | 0.1554 | 15,871 | 15,728 |
| Waterlogging | 0.0216 | 0.0418 | 48% | 0.0398 | 2,128 | 1,960 |

There are 43,900 training and 43,800 test road-hours across five roads.

Recent rain and reports explain most of the waterlogging gain. The traffic gain is small because the simulator draws each hour's jam independently, so a jam now says little about the next hour.

## Data

`scripts/generate-road-history.py` simulates 2024 and 2025 hour by hour. It writes the timestamped hours for these roads to `packages/data/dhaka-road-history-hourly.csv`:

- Airport Road: `dhaka-airport-north`, `dhaka-airport-south`
- Mirpur Road: `dhaka-mirpur-north`, `dhaka-mirpur-central`, `dhaka-mirpur-south`

Every other road is reported as `insufficient_history`. The [dataset page](../dataset/ROAD_HISTORY_README.md) explains the columns and how the data was generated.

## Method

- **Target:** whether the road is jammed or waterlogged in the Dhaka hour that contains issue time + 60 minutes.
- **Calendar inputs:** target hour, weekday, Friday/Saturday flag, season and road.
- **Recent inputs:** the latest observation of each hazard in the last 4 hours with its age, and rain in the last 1 and 3 hours.
- **Gaps:** half of the observations and a fifth of the rain readings are hidden at random in training and testing, because citizens do not report every hour and the weather service can fail.
- **No look-ahead:** inputs stop at the issue hour. A test changes later hours and checks that earlier inputs stay the same.
- **Model:** one gradient-boosted tree classifier per hazard. The model that was tested is the one that is served.

## Limits

- Real citizen reports lean towards problems, while the simulated observations are unbiased.
- The test hides data at random. Real gaps are not random.
- Before real use, replace the simulated history with observed road conditions, retrain, and test on a later real period.

## Reproduce

From the repository root:

```powershell
python scripts/generate-road-history.py --check
cd apps/ml-service
uv run python -m app.train_road_forecast
uv run pytest tests/test_road_forecast.py
```

Training takes under a minute and prints the table above. It saves `weights/road-forecast.joblib` and `weights/road-forecast.report.json`. Restart the ML service to load it. Use `--split 2025-07-01T00:00:00+06:00` to hold out a different period.

`scripts/start.ps1` and `scripts/start.sh` train a missing model automatically. If the history file changes, they keep the old model as `road-forecast.joblib.stale` and retrain. In Docker:

```powershell
docker compose --project-directory infra -f infra/docker-compose.local.yml exec ml-service uv run --no-sync python -m app.train_road_forecast
docker compose --project-directory infra -f infra/docker-compose.local.yml restart ml-service
```

The full metadata is in [road-forecast-60m.report.json](road-forecast-60m.report.json).
