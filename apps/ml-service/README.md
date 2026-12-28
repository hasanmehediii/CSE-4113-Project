# DubsiBhai ML Service

FastAPI service for Bengali complaint classification. The model is trained on the synthetic
CSV in `docs/dataset/drainage_complaints_bn.csv` together with the hand-written romanized and
mixed-script complaints in `docs/dataset/drainage_complaints_romanized.csv`, and predicts six categories:
`blocked_drain`, `open_manhole`, `road_flooding`, `waterlogging_recurring`, `sewage_overflow`, and `other`.

The service also hosts an independent **Dhaka road-risk model** for rainwater obstruction
and traffic congestion. See [Live map and road-risk guide](../../docs/guideline/LIVE_MAP.md)
for its architecture, synthetic dataset, provider switch and limitations. Train it with
`uv run python -m app.train_road_risk`, then restart the service. The Windows launcher
and local Docker stack train missing road-risk artifacts automatically.
When `packages/new-data` is present, road-risk training uses its supplied bilingual
CSVs and fixed temporal partitions. See [the dataset training guide](../../docs/guideline/ROAD_DATASET_TRAINING.md)
for the 210-segment model, feature limits, metrics and Docker retraining commands.

## Train and run

From this directory (`apps/ml-service`):

```powershell
./train.ps1
./run.ps1
```

Training installs locked dependencies, validates the CSV, evaluates a TF-IDF character n-gram
and logistic regression pipeline, then refits it on all unique texts for serving. No GPU is needed.
The serving artifact is `weights/classifier.joblib`; `weights/classifier.report.json` records
the dataset hash, model version, class counts, evaluation results, and limitations.
Both are local, gitignored outputs. Teammates must train after cloning.

`run.ps1` loads the saved model at startup; it does not retrain automatically.
Restart the ML service after training or replacing its model. Press Ctrl+C to stop.

Equivalent training command after `uv sync --locked`:

```powershell
uv run python -m app.train
```

## API

### Speech to text (voice-note complaints)

`POST /speech/transcribe?language=bn|en` takes a recorded voice note as the raw request body
(WebM/Opus, Ogg, MP4/M4A or WAV, at most 10 MB and 120 seconds) and returns
`{"text", "language", "duration_seconds", "engine"}`. The core API calls it from
`POST /api/v1/media/voice`; browsers never call the ML service directly.

Transcription uses [faster-whisper](https://github.com/SYSTRAN/faster-whisper) (MIT), an
offline CPU build of OpenAI's open-source Whisper model, so recordings never leave the
DubsiBhai services. The model (`ML_WHISPER_MODEL`, default `small`, about 480 MB, Bangla and
English) downloads once into `weights/whisper` on the first voice note; in Docker that is
the persistent model volume. `base` is faster but much weaker in Bangla. A ~10 second note
takes a few seconds on a laptop CPU after the model is loaded. Undecodable or overlong audio
returns 422; a missing model or download failure returns 503, and the core API then keeps
the recording and asks the reporter to type a short description.

Each process handles at most `ML_SPEECH_MAX_CONCURRENCY` recordings at once (default 2). Further
callers wait up to `ML_SPEECH_ADMISSION_SECONDS` (default 2) and then get 503 with `Retry-After`;
their audio is not buffered while they wait. The body is read in chunks: more than 10 MB returns
413 without reading the rest, and an upload that takes over 30 seconds returns 408. Peak audio
memory is therefore about 10 MB per slot. Raise the limit only with spare CPU, because other
model requests share it.

### Interactive notebook

Open [classifier_experiments.ipynb](notebooks/classifier_experiments.ipynb) to test the
saved model, compare Bengali examples, view class probabilities, and inspect the holdout report.
From `apps/ml-service`, install the optional notebook dependencies:

```powershell
uv sync --locked --group notebooks
```

In VS Code, select this service's `.venv/Scripts/python.exe` as the notebook kernel,
then choose **Run All**. Local predictions do not require the API server. The live API
test is optional and disabled by default. After running the service launcher, rerun the
notebook dependency command if uv removed the optional group.

HTML model overview, readiness status and Bengali classification playground:
http://localhost:8001/. Swagger UI: http://localhost:8001/docs.

| Endpoint | Purpose |
| --- | --- |
| `GET /` | HTML model overview and classification playground |
| `GET /health` | Process liveness, independent of the model |
| `GET /ready` | Returns 200 only when a classifier is loaded; otherwise 503. Also reports `road_risk_model` (`loaded` or the load error) |
| `POST /classify` | Classify a complaint supplied as `{"text": "..."}` |
| `GET /model` | Inspect model metadata and its training report |

Example request body for `/classify` in Swagger UI:

```json
{"text": "ম্যানহোলের ঢাকনা নেই, বাচ্চারা পড়ে যেতে পারে।"}
```

The response includes `predicted_category`, `confidence`, a `probabilities` map for all six
categories, `model_version`, and `data_source`. Confidence is an uncalibrated model probability,
not a guarantee of correctness. The classifier always selects one of the six categories;
unrelated or unfamiliar text may still receive an incorrect prediction.
Blank text, missing text, and text longer than 5000 characters return 422.
If the artifact is missing, corrupt, or incompatible, classification returns 503 while
`/health` remains available. The 503 `detail` names the file and the reason: a missing
file says which training command to run; a corrupt or incompatible file (for example a
road-risk model trained before a road-catalog change, or a different scikit-learn version)
says why it failed and to retrain explicitly, because startup never replaces an existing
artifact. The same text is logged at startup.

## Replace the dataset and retrain

Keep these UTF-8 CSV columns: `id`, `text_bn`, `category`.
IDs must be unique and nonempty. Use the same six category names and provide at least two
distinct texts per category; a useful real evaluation will need substantially more data.
Exact duplicate texts are normalized and deduplicated before the split. Conflicting labels,
unknown categories, blank texts, and duplicate IDs fail validation without replacing a working model.

After replacing the default CSV with real examples:

```powershell
./train.ps1 -DataSource real
```

Or point to other files, with paths resolved from your current directory. Passing `-Dataset`
replaces the bundled datasets; list several to combine them:

```powershell
./train.ps1 -Dataset ../../docs/dataset/real_complaints_bn.csv -DataSource real
./train.ps1 -Dataset ../../docs/dataset/drainage_complaints_bn.csv,../../docs/dataset/real_complaints_bn.csv -DataSource mixed
```

The Python command takes `--dataset` once per file.

Use `-DataSource mixed` if combining synthetic and real examples. The source flag records
your declaration; it does not detect the origin of individual rows.
Review `weights/classifier.report.json`, then restart the ML service.
Changing the category taxonomy requires updating the code and its API consumers too.

## Evaluation limits

The default evaluation is a reproducible 80/20 stratified holdout after normalized exact-text
deduplication (seed 42). Feature extraction is fitted only on the training split for evaluation.
The final serving model is then refitted on all unique texts; the holdout metrics describe the
evaluation model, not an independent evaluation of that final refit.

Initial synthetic run: **360 rows, 295 unique texts, 65 duplicates removed; 236 training and
59 holdout examples; 98.3% holdout accuracy and 0.983 macro F1**. With the romanized data
(issue #40) the holdout has 95 examples and a macro F1 of 0.876, because romanized rows are harder.
Template variants can appear in both splits, so these scores do not measure performance on
real residents' complaints.

An independent, hand-written benchmark of 84 complaints lives in
`docs/dataset/classifier_benchmark_bn.csv`. Score the saved model on it with:

```powershell
uv run python -m app.evaluate_classifier --output ../../docs/model-reports/classifier-benchmark-bn.report.json
```

It reports macro F1, per-category precision and recall, a confusion matrix, accuracy by tag and
every error. The evaluator refuses a model trained on the benchmark, and training refuses data
that shares a text with it.

The model trained on Bengali templates only scored **0.649 macro F1** and failed on romanized
text ([benchmark report](../../docs/model-reports/classifier-benchmark-bn.md)). With the
romanized data and settings tuned on a development split it scores **0.845**; see
[the romanized experiment](../../docs/model-reports/classifier-romanized.md). Reproduce it with:

```powershell
uv run python -m app.experiment_romanized --output ../../docs/model-reports/classifier-romanized.report.json
```

The training pipeline follows scikit-learn's
[TF-IDF](https://scikit-learn.org/stable/modules/generated/sklearn.feature_extraction.text.TfidfVectorizer.html)
and [logistic regression](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LogisticRegression.html)
interfaces.

## Configuration and checks

Configuration is in `app/core/config.py` and reads the root `.env` using the `ML_` prefix.
Optional `ML_MODEL_PATH` overrides the artifact path; prefer an absolute path. Training uses
the same setting unless its Python CLI receives `--output`. Load only trusted, locally trained
joblib artifacts, since deserialization can execute code. Retrain after changing scikit-learn versions.

```powershell
uv run pytest
uv run ruff check app tests
```

Duplicate detection, geographic clustering, queue processing, and core API integration remain
separate planned features. The CSV provides category labels for classification only.
The exploratory script in `docs/dataset/train.py` produces a different artifact format;
use this service's `train.ps1` to create the artifact served by this API.
