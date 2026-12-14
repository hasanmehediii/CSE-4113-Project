# Dhaka road history: dataset for the 60-minute forecast

**This dataset is synthetic.** A script in this repository generated it. It was not downloaded, and it contains no observed Dhaka traffic, flooding or rainfall.

[`dhaka-road-history-hourly.csv`](dhaka-road-history-hourly.csv) trains the **Next 60 minutes** layer on the live map. We found no open live traffic feed that covers Dhaka, so simulated data lets us demonstrate the method.

## Contents

The file has 17,544 rows, one for each hour from 1 January 2024 to 31 December 2025 in Dhaka time (UTC+6).

| Column | Meaning |
| --- | --- |
| `at` | Start of the hour, with UTC offset |
| `rain_mm` | Simulated city rainfall in that hour, in mm |
| `<road>.traffic` | 1 if the road was jammed in that hour, otherwise 0 |
| `<road>.waterlogging` | 1 if the road was waterlogged in that hour, otherwise 0 |

Each of these five road sections has both columns:

| Road ID | Section | Jammed hours, 2024 / 2025 | Waterlogged hours, 2024 / 2025 |
| --- | --- | ---: | ---: |
| `dhaka-airport-north` | Airport Road · Airport–Kakoli | 3,071 / 3,065 | 243 / 223 |
| `dhaka-airport-south` | Airport Road · Kakoli–Farmgate | 3,372 / 3,258 | 270 / 246 |
| `dhaka-mirpur-north` | Mirpur Road · Technical–Shyamoli | 3,095 / 3,050 | 540 / 491 |
| `dhaka-mirpur-central` | Mirpur Road · Shyamoli–Science Lab | 3,277 / 3,273 | 486 / 452 |
| `dhaka-mirpur-south` | Mirpur Road · Science Lab–Azimpur | 3,056 / 3,082 | 589 / 548 |

**Example:** at 04:00 on 6 March 2024, `rain_mm` is 10.5 and `dhaka-mirpur-central.waterlogging` is 1. It rained 10.5 mm in that simulated hour and the road was waterlogged.

## How it was generated

[`scripts/generate-road-history.py`](../../scripts/generate-road-history.py) simulates each hour from these assumptions:

- **Rain:** a rough monthly calendar. 80% of July days have rain, compared with 4% of January days.
- **Waterlogging:** water builds up with rain and drains each hour. Roads with a higher assumed `flood_factor` collect more water and drain more slowly.
- **Traffic:** hourly patterns with morning and evening peaks, and different patterns for Friday and Saturday. Rain, waterlogging and a higher assumed `traffic_factor` make a jam more likely.
- **Randomness:** a fixed seed (2026), so every run produces the same file.

The road factors are in `packages/data/dhaka-main-roads.json`. They are our assumptions, not measurements.

## How it is used

| Use | Period | Road-hours |
| --- | --- | ---: |
| Training | 2024 | 43,900 |
| Testing | 2025 | 43,800 |

A road-hour is one road in one hour. The model never trains on the 2025 hours. Results are in the [model report](../model-reports/road-forecast-60m.md).

A forecast issued for the current time also uses two live inputs, recent citizen reports and Open-Meteo rainfall. Neither is in this dataset.

## Limits

- The scores show how well the model learned the simulation, not how accurate it is on real roads.
- Each hour's jam is drawn independently, so a jam now says little about the next hour. Real jams usually last longer.
- All roads share the same simulated rainfall.

To use real observations later, keep the same columns, replace the file in `packages/data`, and retrain.

## Reproduce

From the repository root:

```powershell
python scripts/generate-road-history.py
python scripts/generate-road-history.py --check
```

The first command writes this file and the identical copy in `packages/data` that the ML service trains on. The second checks that both are up to date. Do not edit either file by hand.

## Other datasets

| Dataset | Used for | Source |
| --- | --- | --- |
| [`packages/new-data`](../../packages/new-data/README_Dhaka_Dataset.md) | **Predicted risk** map layer | Synthetic |
| [`drainage_complaints_bn.csv`](DATASET_README.md) | Complaint category classifier | Synthetic |
| `packages/data/dhaka-osm-road-source.json` | Road shapes on the map | Real, © OpenStreetMap contributors |
