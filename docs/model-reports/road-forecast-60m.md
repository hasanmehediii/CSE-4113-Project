# 60-minute road forecast

Model: `road-forecast-60m-v1-95802804532e`. Data source: **synthetic**. The scores below show how well the model learned the simulator. They are not evidence of accuracy on real Dhaka roads.

## Results

The model trained on 2024 and was tested on 2025. The baseline is the 2024 average for the same road and hour. Brier score is the mean squared error of the probability, so lower is better.

| Hazard | Model | Baseline | Improvement | Model without reports or rain | Training positives | Test positives |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Traffic jam | 0.1542 | 0.1648 | 6% | 0.1554 | 15,871 | 15,728 |
| Waterlogging | 0.0216 | 0.0418 | 48% | 0.0398 | 2,128 | 1,960 |

There are 43,900 training and 43,800 test road-hours across five roads.

Recent rain and reports explain most of the waterlogging gain. The traffic gain is small because the simulator draws each hour's jam independently, so a jam now says little about the next hour.

## Missing and stale inputs

The same 2025 hours were scored again with their inputs rebuilt under six scenarios. Every scenario uses only what was known at the issue hour, the same 43,800 test road-hours and the same positives (15,728 traffic, 1,960 waterlogging), so only the inputs differ. The baseline does not use inputs and stays at 0.1648 for traffic and 0.0418 for waterlogging.

| Scenario | Inputs | Traffic Brier | vs baseline | Waterlogging Brier | vs baseline |
| --- | --- | ---: | ---: | ---: | ---: |
| `fresh` | A report of each hazard from this hour, and current rain on every road | 0.1542 | 6.5% better | 0.0183 | 56% better |
| `as_trained` | Half the reports, 0 to 3 hours old; current rain on 80% of hours (the headline score) | 0.1542 | 6.4% better | 0.0216 | 48% better |
| `sparse_reports` | As trained, but only a tenth of the reports | 0.1542 | 6.4% better | 0.0222 | 47% better |
| `no_reports` | As trained, but no reports | 0.1542 | 6.4% better | 0.0223 | 47% better |
| `stale_rain` | As trained, but every rain reading is from one hour earlier | 0.1554 | 5.7% better | 0.0326 | 22% better |
| `rain_unavailable` | As trained, but no rain | 0.1555 | 5.7% better | 0.0370 | 11% better |

Each degraded scenario changes one input from `as_trained` and keeps its random draws, so sparse reports are a subset of the usual reports and stale rain is missing on the same hours. One hour is the longest the API serves a cached rain reading after Open-Meteo fails (`WEATHER_STALE_SECONDS`).

Findings:

- The model beats the road-by-hour average in every scenario, for both hazards.
- **Rain matters most for waterlogging.** A one-hour-old reading loses more than half of the gain over the baseline (48% to 22%). No rain loses most of the rest (11%). An hour-old reading is still better than none.
- **Reports barely matter in the simulator.** Going from half the reports to none changes waterlogging from 0.0216 to 0.0223 and leaves traffic unchanged. The simulator draws each hour's state mostly from the calendar and the rain, so a report says little about the next hour. Real reports may carry more information.
- **Traffic depends on rain only slightly** (0.1542 to 0.1555) and is otherwise driven by the calendar.

A group is scored only when it has at least 100 road-hours and both outcomes. Otherwise the report gives its sample and positive counts with the status `no_samples`, `too_few_samples` or `single_outcome` and no Brier score. This can happen with a `--split` near the end of the history. The results are measured on synthetic data. They do not change how the forecast is served; whether to hide or flag forecasts made with stale or missing rain is left for a follow-up.

## Data

`scripts/generate-road-history.py` simulates 2024 and 2025 hour by hour. It writes the timestamped hours for these roads to `packages/data/dhaka-road-history-hourly.csv`:

- Airport Road: `dhaka-airport-north`, `dhaka-airport-south`
- Mirpur Road: `dhaka-mirpur-north`, `dhaka-mirpur-central`, `dhaka-mirpur-south`

Every other road is reported as `insufficient_history`. The [dataset page](../dataset/ROAD_HISTORY_README.md) explains the columns and how the data was generated.

## Method

- **Target:** whether the road is jammed or waterlogged in the Dhaka hour that contains issue time + 60 minutes.
- **Calendar inputs:** target hour, weekday, Friday/Saturday flag, season and road.
- **Recent inputs:** the latest observation of each hazard in the last 4 hours with its age, and rain in the last 1 and 3 hours. When serving, the API sends a road's rain only if it was observed at or before the issue time (#41).
- **Gaps:** half of the observations and a fifth of the rain readings are hidden at random in training and testing, because citizens do not report every hour and the weather service can fail.
- **No look-ahead:** inputs stop at the issue hour. A test changes later hours and checks that earlier inputs stay the same.
- **Model:** one gradient-boosted tree classifier per hazard. The model that was tested is the one that is served.

## Limits

- Real citizen reports lean towards problems, while the simulated observations are unbiased.
- The test hides data at random. Real gaps are not random: rain readings fail together across roads, and reports cluster at busy times.
- Before real use, replace the simulated history with observed road conditions, retrain, and test on a later real period.

## Reproduce

From the repository root:

```powershell
python scripts/generate-road-history.py --check
cd apps/ml-service
uv run python -m app.train_road_forecast
uv run pytest tests/test_road_forecast.py
```

Training takes under a minute and prints both tables above, with the scenarios under `scenarios`. It saves `weights/road-forecast.joblib` and `weights/road-forecast.report.json`. Restart the ML service to load it. Use `--split 2025-07-01T00:00:00+06:00` to hold out a different period.

`scripts/start.ps1` and `scripts/start.sh` train a missing model automatically. If the history file changes, they keep the old model as `road-forecast.joblib.stale` and retrain. In Docker:

```powershell
docker compose --project-directory infra -f infra/docker-compose.local.yml exec ml-service uv run --no-sync python -m app.train_road_forecast
docker compose --project-directory infra -f infra/docker-compose.local.yml restart ml-service
```

The full metadata is in [road-forecast-60m.report.json](road-forecast-60m.report.json).
