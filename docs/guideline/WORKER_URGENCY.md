# Worker incident urgency

**My assignments** ranks the current worker's active jobs. **By priority** ranks open incidents across the community. Both views apply their filters first, then rank the entire matching set before returning a page. Equal scores sort by the oldest original incident timestamp, then incident ID. Completed and cancelled assignment history keeps its existing ordering.

## Which reports count

Active assignments stay visible to their assigned worker during moderation and show **Under review**. Assignments with no eligible reports appear after scored jobs, with no urgency score or emergency badge. Review-flagged reports are excluded from urgency scoring, road counts, and ML inputs.

Only complaints linked to an active incident count. Active statuses are `open`, `assigned`, `awaiting_confirmation`, and `disputed`. Resolved, false, and hidden reports and road observations are excluded. A blocked reporter contributes no evidence to the score. An unverified incident under open community-dislike review is excluded until the review is cleared or the incident is verified.

The map and worker queues use this same eligible report set and the incident's canonical `road_id`. `/map/roads` returns `open_reports` for individual eligible reports, including witnesses, and keeps `open_complaints` as the number of distinct active incidents. The worker queue counts each reporter once per incident and once per road in the trailing 30 minutes. The number of other open incidents that add to urgency is capped by how many people on the road reported a different incident and did not report the current one. A missing road ID contributes no road signals. The 30-minute window measures a complaint surge. The map's four-hour window describes recent road observations.

## Baseline and emergency cutoff

| Signal | Score contribution |
| --- | --- |
| Reported category | Catalog severity. A severity of 90 or higher starts at 100, so an isolated open manhole or sewage overflow can be an emergency. |
| Distinct incident reporters | 5 per additional reporter, capped at 40 |
| Distinct reporters on the same road within 30 minutes | 3 per additional reporter, capped at 24 |
| Other active incidents on the same road | 3 per incident, capped at 15 |
| Community verification | 8 |
| Waiting time since the original report | 1 per two full hours, capped at 12 |

Scores of 100 or more are emergencies. Both ranked responses include `urgency` with `score`, `band`, `reasons`, and `source`. Reason codes carry counts and time windows where applicable. The UI localizes them in English and Bangla. The existing category suggestion remains separate from urgency.

[Chromium screenshot of the worker queue using demo incidents](worker-emergency.png)

## Demo model and comparison

`apps/ml-service/app/models/urgency_demo.csv` contains hand-labeled synthetic snapshots. Label `1` represents work that should be dispatched first, such as an isolated severe hazard or a rapidly corroborated blockage. Label `0` represents routine work that can wait. The labels were written for the demo. There are no operational labels or real-world validation in this dataset.

The ML service fits a standardized logistic regression at startup on 32 training cases. The six inputs are category severity, distinct incident reporters, 30-minute distinct road reporters, other active incidents on that road, verification, and hours waiting. Counts and wait time are capped at the same saturation points as the baseline. The other 24 cases form three held-out eight-job queues. Category ordering uses the reported category priority and sorts equal priorities oldest first, representing the previous ranked view when no category suggestion is available.

| Held-out ranking method | Emergency recall among the first three jobs |
| --- | --- |
| Category only | 3 / 6 (50%) |
| Deployed rules only | 6 / 6 (100%) |
| Deployed rules plus ML | 6 / 6 (100%) |
| Demo classifier probability | 6 / 6 (100%) |

The evaluation calls the API's scoring code for both deployed variants. The rules alone recovered every labeled emergency in the top three on these synthetic queues. Adding ML did not improve recall at three on this dataset.

In the worker queue, a model probability of at least 0.65 can add up to eight points within the baseline band. The deterministic threshold controls emergency status. On a timeout, unavailable model, or invalid reply, the entire result uses baseline scores so the page never mixes scoring policies. `source` is `rules_and_demo_model` when the model changes the score and `rules` otherwise.

## Reproduce

From `apps/ml-service`:

```powershell
uv run python -m app.evaluate_urgency
uv run pytest tests/test_urgency.py
```

From `apps/api`:

```powershell
uv run pytest tests/test_urgency.py
```

From `apps/web`:

```powershell
pnpm test
```
