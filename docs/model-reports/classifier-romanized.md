# Bengali complaint classifier: romanized and mixed-script training

Issue #40. On the [independent benchmark](classifier-benchmark-bn.md) the classifier labeled only 2 of 11 Latin-script complaints and 6 of 19 mixed-script complaints correctly. Every Latin-script complaint got `road_flooding` at about 0.20 confidence, because the model had only seen Bengali-script templates.

This experiment adds 180 romanized, English and mixed-script training complaints and tunes the pipeline on a development split. Both models are then scored on the same 84-complaint benchmark. The candidate is now the default for `python -m app.train`.

**Result: benchmark macro F1 0.649 → 0.845 (54 → 71 of 84 correct).** All 11 romanized and all 19 mixed complaints are now correct. Bengali-script complaints do not get worse overall, but three that were correct before are now wrong (see [Trade-offs](#trade-offs-for-bengali-script-complaints)). The candidate is also more confident, so the API's predicted priority (confidence ≥ 0.6) will apply much more often (see [Effect on complaint priority](#effect-on-complaint-priority)).

## New training data

[`docs/dataset/drainage_complaints_romanized.csv`](../dataset/drainage_complaints_romanized.csv): 30 complaints per category, 180 in total. 90 are romanized Bangla, 48 English and 42 mixed (Bengali script with English words). The `style` column records which. The columns `id`, `text_bn` and `category` follow the existing training CSV.

Provenance:

- Written by hand for this issue by the project team with Claude Code. They are fictional: no real people, addresses, phone numbers or quotes from posts.
- They use the spelling variety residents type, such as `pani`/`panee`, `nai`/`nei`, `dhakna`/`dhakona`, `menhol`/`mainhole`, `jolaboddhota`/`jolabaddhota` and `suarej`/`swarage`.
- The same team wrote the benchmark, so this set was written to avoid its sentences. The experiment refuses any training text that equals a benchmark text, or whose character 2–5-gram cosine similarity to a benchmark row is 0.8 or more. The closest pair now scores 0.50 (benchmark row `ot04`). The existing overlap checks in `app.train` and `app.evaluate_classifier` still apply.

## Method

`python -m app.experiment_romanized`, seed 42:

1. **Development split.** 20% of the Bengali template CSV (59 rows) and 30% of the romanized CSV (54 rows) are held out, stratified by category.
2. **Tuning.** Eight settings are fitted on the remaining rows: analyzer `char` or `char_wb` (word-bounded), n-grams 2–5 or 1–4, and logistic regression `C` 1 or 4. The winner has the best mean of the Bengali and romanized development macro F1, with ties going to the first in the grid. The benchmark is not used here.
3. **Refit.** The chosen setting is refitted on all 475 unique training rows.
4. **Benchmark.** Three models are scored once on the 84 benchmark complaints:
   - **baseline**: the pipeline before #40 (`char`, 2–5, `C` 1), trained on the Bengali CSV only. This is the #31 model.
   - **data only**: the baseline settings, trained on both CSVs. It shows what the data alone does.
   - **candidate**: the chosen settings, trained on both CSVs. This is now the served default.

Development results (macro F1):

| Setting | Bengali dev | Romanized dev | Mean |
| --- | ---: | ---: | ---: |
| Baseline settings, Bengali data only | 0.983 | 0.281 | 0.632 |
| Baseline settings, both CSVs | 0.983 | 0.851 | 0.917 |
| **`char_wb`, 2–5, `C` 4 (chosen)** | **0.983** | **0.925** | **0.954** |
| `char_wb`, 1–4, `C` 4 | 0.983 | 0.925 | 0.954 |

The other five settings score between 0.916 and 0.935. All eight are in the [report](classifier-romanized.report.json).

## Benchmark results

| | Baseline | Data only | Candidate |
| --- | ---: | ---: | ---: |
| Macro F1 | 0.649 | 0.836 | **0.845** |
| Correct | 54 / 84 | 70 / 84 | **71 / 84** |
| `standard` (plain Bangla) | 23 / 28 | 23 / 28 | 24 / 28 |
| `informal` (colloquial Bangla) | 14 / 16 | 14 / 16 | 14 / 16 |
| `mixed` | 6 / 19 | 19 / 19 | 19 / 19 |
| `romanized` (Latin script) | 2 / 11 | 11 / 11 | 11 / 11 |
| `confusable` | 12 / 24 | 17 / 24 | 17 / 24 |
| All Bengali-script rows | 52 / 73 | 59 / 73 | 60 / 73 |

Per category, baseline → candidate:

| Category | Precision | Recall | F1 |
| --- | --- | --- | --- |
| `blocked_drain` | 0.526 → 0.684 | 0.714 → 0.929 | 0.606 → 0.788 |
| `open_manhole` | 0.900 → 0.929 | 0.643 → 0.929 | 0.750 → 0.929 |
| `road_flooding` | 0.462 → 0.824 | 0.857 → 1.000 | 0.600 → 0.903 |
| `waterlogging_recurring` | 0.818 → 0.917 | 0.643 → 0.786 | 0.720 → 0.846 |
| `sewage_overflow` | 0.667 → 0.833 | 0.571 → 0.714 | 0.615 → 0.769 |
| `other` | 1.000 → 1.000 | 0.429 → 0.714 | 0.600 → 0.833 |

`road_flooding` no longer absorbs uncertain complaints: its precision rises from 0.46 to 0.82.

Almost all of the gain comes from the data. The data-only model already reaches 0.836. Tuning adds one more correct complaint, which is within the noise of this sample.

## Trade-offs for Bengali-script complaints

- 20 benchmark complaints are fixed and 3 are broken. All three broken ones are in Bengali script:
  - `bd13`, informal: a drain full of rubbish, now labelled `sewage_overflow`.
  - `wr13`, confusable: flooding that recurs even after drain cleaning, now labelled `blocked_drain`.
  - `so09`, confusable: "the drain is not blocked, the sanitary line is overflowing", now labelled `blocked_drain`.
- The new data mentions drains in Latin script often, and some of that weight carries over to Bengali sentences that mention ড্রেন or নর্দমা.
- Plain Bengali complaints (standard or informal, not mixed) go from 36 to 37 of 43, and all Bengali-script rows from 52 to 60 of 73. Bengali development macro F1 stays at 0.983 for every setting.
- The holdout inside `app.train` now includes romanized rows, so the macro F1 in `weights/classifier.report.json` is 0.876, down from 0.983. That holdout is a random split, not this benchmark, and the harder romanized rows explain the drop.

## Effect on complaint priority

The core API replaces a complaint's category-rule priority with the predicted category's priority when the confidence is at least 0.6 (`apps/api/app/services/civic_service.py`). The stored category is always the one the citizen selected. `C` 4 regularizes less, so the candidate is more confident:

| On the 84 benchmark complaints | Baseline | Data only | Candidate |
| --- | ---: | ---: | ---: |
| Predictions at confidence ≥ 0.6 | 3 | 1 | 36 |
| Of those, correct | 3 | 1 | 35 |
| Mean confidence | 0.33 | 0.38 | 0.57 |

With the candidate, predicted priority will apply to many more complaints than before, where it almost never applied. On this benchmark 35 of those 36 predictions are correct; the wrong one is `so08` (sewage coming out under an intact cover, predicted `open_manhole`). If the team prefers to keep ML priority rare, the data-only setting (`C` 1) gives almost the same accuracy (70 of 84) with confidence as low as before. Change `PIPELINE_SETTINGS` in `apps/ml-service/app/models/classifier.py` and retrain.

## Limits

- **The same team wrote the training data and the benchmark.** The two sets share habits of phrasing even without near copies, so the benchmark gain is probably optimistic. Real romanized complaints from residents would be a fairer test.
- 84 benchmark complaints, 11 of them romanized and 19 mixed, are a small sample. One complaint moves a category's recall by 7 points. The 54-row romanized development split is just as small.
- The categories, response fields (`predicted_category`, `confidence`, `probabilities`, `model_version`, `data_source`) and API are unchanged. The suggestion is still only a suggestion: the category the user selects is what the complaint is saved with. Confidence is still not calibrated.

## Reproduce

From `apps/ml-service`:

```powershell
uv run python -m app.experiment_romanized --output ../../docs/model-reports/classifier-romanized.report.json
uv run python -m app.train            # serves the candidate: both CSVs, char_wb 2-5, C 4
uv run python -m app.evaluate_classifier
uv run pytest tests/test_classifier_romanized.py tests/test_classifier_benchmark.py tests/test_classifier.py
```

The experiment takes about 10 seconds and prints the benchmark table. `app.evaluate_classifier` should then report macro F1 0.845 for the served model.

In Docker, an existing `ml_weights` volume keeps the old classifier, because the container trains only when the file is missing. To serve the new one, retrain and restart:

```powershell
docker compose --project-directory infra -f infra/docker-compose.local.yml exec ml-service uv run --no-sync python -m app.train
docker compose --project-directory infra -f infra/docker-compose.local.yml restart ml-service
```
