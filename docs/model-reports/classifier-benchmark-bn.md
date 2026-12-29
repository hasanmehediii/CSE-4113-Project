# Bengali complaint classifier: independent benchmark

> This page reports the model before issue #40. The default training now adds romanized and mixed-script complaints and scores **0.845 macro F1** on this benchmark: see [classifier-romanized.md](classifier-romanized.md). To reproduce the numbers below, train on the Bengali CSV only with the pipeline settings before #40, as `app.experiment_romanized` does for its baseline.

Model: `20261223T193419985397Z-b958a49536db`, trained by `python -m app.train` on the synthetic dataset `drainage_complaints_bn.csv` (SHA-256 prefix `b958a49536db`). Benchmark: [`docs/dataset/classifier_benchmark_bn.csv`](../dataset/classifier_benchmark_bn.csv), 84 complaints.

The [synthetic holdout](classifier-synthetic-v1.md) scored 0.983 macro F1, but variants of the same templates appear on both sides of that split. This benchmark was written by hand, separately from the templates, to see how the classifier handles complaints phrased in other ways.

**Result: macro F1 0.649, accuracy 0.643 (54 of 84).** The classifier does well on plain and colloquial Bangla and fails on romanized text.

## The benchmark

14 complaints per category, written for this evaluation. They are fictional: no real people, addresses, phone numbers or quotes from real posts. Each row has one or more tags:

| Tag | Meaning | Examples |
| --- | --- | ---: |
| `standard` | Plain written Bangla | 28 |
| `informal` | Colloquial forms and misspellings, such as ড্রেইন, মেনহোল, সরতেসে, দিসে | 16 |
| `mixed` | Bangla and English together, in either script | 19 |
| `romanized` | Latin script only, in English or romanized Bangla | 11 |
| `confusable` | Written to sit close to another category, such as an open manhole under flood water | 24 |

No benchmark text appears in the training data. The benchmark is not used to train the model or to choose thresholds: the model's top category is scored as it is.

## Results

| Category | Precision | Recall | F1 | Support |
| --- | ---: | ---: | ---: | ---: |
| `blocked_drain` | 0.526 | 0.714 | 0.606 | 14 |
| `open_manhole` | 0.900 | 0.643 | 0.750 | 14 |
| `road_flooding` | 0.462 | 0.857 | 0.600 | 14 |
| `waterlogging_recurring` | 0.818 | 0.643 | 0.720 | 14 |
| `sewage_overflow` | 0.667 | 0.571 | 0.615 | 14 |
| `other` | 1.000 | 0.429 | 0.600 | 14 |

Confusion matrix (rows are the true category, columns the predicted one):

| True \ Predicted | blocked | manhole | flooding | recurring | sewage | other |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `blocked_drain` | **10** | 0 | 2 | 0 | 2 | 0 |
| `open_manhole` | 1 | **9** | 3 | 0 | 1 | 0 |
| `road_flooding` | 1 | 0 | **12** | 1 | 0 | 0 |
| `waterlogging_recurring` | 1 | 0 | 3 | **9** | 1 | 0 |
| `sewage_overflow` | 2 | 1 | 3 | 0 | **8** | 0 |
| `other` | 4 | 0 | 3 | 1 | 0 | **6** |

Correct by tag:

| Tag | Correct | Accuracy |
| --- | ---: | ---: |
| `standard` | 23 / 28 | 82% |
| `informal` | 14 / 16 | 88% |
| `mixed` | 6 / 19 | 32% |
| `romanized` | 2 / 11 | 18% |
| `confusable` | 12 / 24 | 50% |

On the 73 complaints written in Bengali script, 52 are correct (71%).

## Common errors

- **Romanized text gets a default answer.** The model learned Bengali character n-grams only, so a Latin-script complaint shares almost no features with the training data. All 11 get nearly the same probabilities and the top category is `road_flooding` at about 0.20 confidence. The two "correct" romanized rows are flood complaints that match this default by chance.
- **`road_flooding` absorbs uncertain complaints.** It has the best recall (0.857) but the worst precision (0.462): 14 complaints from other categories end up there, 9 of them romanized.
- **`other` is under-predicted.** It has perfect precision but only 6 of 14 are found. Questions and feedback that mention drains, such as ড্রেন পরিষ্কারের কর্মীরা কবে আসবেন জানতে চাই (when will the cleaners come), are labelled `blocked_drain` because the training templates for `other` are a few fixed sentences.
- **Keywords beat meaning on confusable rows.** ম্যানহোলের ঢাকনা ঠিক আছে কিন্তু নিচ থেকে নোংরা পানি বের হয়ে আসছে (the cover is fine, but dirty water comes out) is labelled `open_manhole`, and an open sewer mouth on the footpath is labelled `sewage_overflow`. The two complaints that rule a category out (ড্রেন বন্ধ না, ড্রেনের পানি উপচে না) were classified correctly, but two rows are too few to say the model handles negation.
- **Recurring and acute flooding overlap.** A recurring complaint about a playground that floods every time it rains is labelled `road_flooding`, and a sudden জলাবদ্ধতা is labelled `waterlogging_recurring`, because the templates tie that word to the recurring class.

The [JSON report](classifier-benchmark-bn.report.json) includes aggregate metrics and lists each misclassified complaint with its predicted category and confidence.

## Limits

- 84 complaints is small. One example is 7 points of recall for a category and up to 9 points for a tag, so treat differences of one or two examples as noise.
- The benchmark was written by the project team, not collected from residents. Real complaints are longer, vaguer and may mention several problems at once.
- The labels are the authors' reading of the [category definitions](../dataset/DATASET_README.md). Some confusable rows could reasonably carry another label.
- The `confusable` rows were written to be hard, so the overall score is lower than a random sample of easy complaints would give.
- Confidence values are not calibrated.

This benchmark measures the current model. It does not show that the classifier is ready for real complaints. Training on romanized and code-mixed examples, more varied `other` complaints and real reports would be the next steps, scored again on this file.

## Reproduce

From `apps/ml-service`:

```powershell
uv run python -m app.train
uv run python -m app.evaluate_classifier --output ../../docs/model-reports/classifier-benchmark-bn.report.json
uv run pytest tests/test_classifier_benchmark.py
```

The evaluator loads `weights/classifier.joblib` (or `--model`). It refuses to run if the model was trained on the benchmark, if the training CSV given by `--training-dataset` is not the one the model was trained on, or if any benchmark text occurs in that CSV. `app.train` also refuses training data that contains a benchmark text. The model version changes with each training run, but the same dataset and seed give the same predictions.
