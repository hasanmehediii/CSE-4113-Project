# Road coverage and prediction explanation audit

Prepared: 20 November 2026 · Owner: Nafisha (task N3) · Base: `dev` at `b7748e6`
Updated: 10 December 2026 for issue #16 (Green Road and Panthapath added)

This audit checks how the road-risk dataset in `packages/new-data` is connected to
the 16 roads drawn on `/map`, and how the app explains what its predictions are.
The original audit changed no mapping, model or training data; issue #16 later added two
corridors (see [Issue #16](#issue-16-green-road-and-panthapath)).

## Reproduce

From `apps/ml-service`:

```powershell
uv run python -m app.audit_road_mapping          # readable report
uv run python -m app.audit_road_mapping --json   # machine-readable report
```

The command reads `packages/new-data/dhaka_directed_road_segments_bilingual.csv`,
`packages/data/dhaka-road-segment-mapping.json` and `packages/data/dhaka-main-roads.json`.
It exits with status 1 for structural errors: unknown segment IDs, a segment mapped
to more than one corridor, a segment mapped in one direction only, or a map corridor
without a mapping. Endpoint and length findings are printed as review notes.
`tests/test_road_mapping_audit.py` keeps the supplied mapping free of structural errors.

## Coverage counts

| Measure | Count |
| --- | ---: |
| Directed segments in the dataset (and in the trained model) | 210 |
| Segments mapped to a map corridor | 92 (44%) |
| Segments with no map overlay | 118 |
| Map corridors | 16 |
| Corridors with at least one mapped segment | 16 |
| Structural mapping errors | 0 |

Every mapped segment exists, is used by exactly one corridor and is mapped in both
simulated directions (`…A` and `…B`).

The 118 unmapped segments fall into two groups:

- **18 continuations outside the drawn corridors** — correctly unmapped. Airport Road
  `DHK001`–`DHK004` (Abdullahpur → Airport, north of the drawn Airport–Kakoli corridor),
  Begum Rokeya Sarani `DHK028`–`DHK030` (Mirpur 12 → Mirpur 10, before the drawn
  Mirpur 10 start) and Pragati Sarani `DHK018`–`DHK019` (Rampura → Malibagh, past the
  drawn Rampura end).
- **100 segments on 49 dataset roads with no map corridor** — for example Mirpur Main
  Road (4) and Kamal Ataturk Avenue (2), plus the Farmgate Arterial Link removed from
  Manik Mia Avenue. Green Road (6) and Panthapath (6) were in this group until issue #16. The model is trained on them, but the map has no geometry to
  display them. Adding them needs new OpenStreetMap corridors
  (see [LIVE_MAP.md](LIVE_MAP.md#road-catalog-and-geometry)) and a retrained model.

## Per-corridor check

"Mapped km" adds the dataset's estimated lengths for one direction. "Drawn span" is
the straight-line distance between the corridor's two farthest OpenStreetMap points.
Roads curve, so a ratio of about 1.3–2.0 is normal; above 2.2 is flagged for review.

| Corridor | Segments | Mapped chain | Mapped km | Drawn span km | Result |
| --- | ---: | --- | ---: | ---: | --- |
| Airport Road · Airport–Kakoli | 8 | Airport → Kakoli | 8.9 | 6.32 | OK |
| Airport Road · Kakoli–Farmgate | 8 | Kakoli → Farmgate | 6.9 | 4.16 | OK |
| Begum Rokeya Sarani | 8 | Mirpur 10 → Bijoy Sarani | 7.0 | 4.93 | OK |
| Mirpur Road · Technical–Shyamoli | 4 | Technical Junction → Shyamoli | 3.0 | 1.73 | OK |
| Mirpur Road · Shyamoli–Science Lab | 6 | Shyamoli → Science Lab | 6.7 | 4.22 | OK |
| Mirpur Road · Science Lab–Azimpur | 6 | Science Lab → Azimpur | 2.7 | 1.36 | OK |
| Bijoy Sarani | 2 | Bijoy Sarani → Khejur Bagan | 1.9 | 0.58 | **Review** |
| Kazi Nazrul Islam Avenue | 6 | Farmgate → Shahbag | 4.7 | 2.42 | OK |
| Pragati Sarani | 10 | Kuril Bishwa Road → Rampura | 9.2 | 6.74 | OK |
| Manik Mia Avenue | 4 | Asad Gate → Khamarbari | 2.9 | 0.98 | **Review** (length only) |
| Satmasjid Road | 8 | Dhanmondi 27 → Mohammadpur Bus Stand | 6.2 | 2.54 | **Review** |
| Gulshan Avenue | 2 | Gulshan 2 → Gulshan 1 | 2.4 | 1.64 | OK |
| VIP Road · Kakrail–Motijheel | 6 | Kakrail → Motijheel | 4.0 | 1.67 | **Review** |
| Shahbagh–Matsya Bhaban Road | 2 | Shahbag → Matsya Bhaban | 1.4 | 0.94 | OK |
| Green Road | 6 | Farmgate → Science Lab | 5.0 | 2.10 | **Review** (length only) |
| Panthapath | 6 | Karwan Bazar → Russell Square | 3.9 | 1.52 | **Review** (length only) |

## Mapping findings

The supplied junctions have no coordinates, so these are findings from names and the
drawn geometry, not a surveyed validation. Each affects only that corridor's displayed
probability, which is the **highest** probability among its mapped segments.

1. **Manik Mia Avenue — corrected (issue #7).** The mapping used to continue one segment
   past the corridor's Khamar Bari end: `DHK057A/B` "Farmgate Arterial Link", Khamarbari →
   Farmgate (0.8 km). Both were removed from `dhaka-manik-mia` and the model was retrained
   (`road-risk-bilingual-v2-0a8c3fd5bb5a`; evaluation metrics unchanged). The chain now ends
   at Khamarbari. The remaining length note compares the dataset's estimated 2.9 km with a
   0.98 km straight-line span and needs the same geospatial check as the roads below.
2. **Bijoy Sarani — likely mismatch.** The drawn corridor is the short link from
   Begum Rokeya Sarani to the Airport Road junction (0.58 km). Its only mapped segment,
   `DHK058A/B` "Bijoy Sarani / Parliament Link", runs Bijoy Sarani → Khejur Bagan
   (1.9 km), which is a different stretch. The dataset has no segment for the drawn link.
   Suggested options: keep it with a documented approximation, or remove the corridor
   from predictions until a matching segment exists.
3. **Satmasjid Road — needs geospatial review.** The corridor runs Mohammadpur →
   Dhanmondi south. The mapped chain starts at Dhanmondi 27 and passes Kalabagan before
   Jigatola, Shankar and Mohammadpur Bus Stand, giving 6.2 km against a 2.54 km span.
   `DHK075`–`DHK076` (Jigatola → Shankar → Mohammadpur) match the drawn road best;
   `DHK073`–`DHK074` (via Kalabagan) should be checked against a map.
4. **VIP Road — needs geospatial review.** The endpoints match (Kakrail → Motijheel),
   but the dataset names the roads Naya Paltan Main Road, Fakirapool Main Road and
   Motijheel Main Connector, and the chain is 2.4× the drawn span.
5. **Green Road — added in issue #16; needs geospatial review.** The drawn road runs
   Farmgate → Panthapath crossing → Science Lab. `DHK067A/B` (Farmgate → Green Road Crossing)
   matches its northern half. `DHK068A/B` and `DHK069A/B` route the southern half through
   Hatirpool, which lies about 0.5 km east of the drawn road; the drawn way reaches Science Lab
   directly. The chain is 2.4× the drawn span.
6. **Panthapath — added in issue #16; needs geospatial review.** The drawn road runs
   Russell Square → Green Road crossing → Sonargaon junction on Kazi Nazrul Islam Avenue.
   `DHK065A/B` (Green Road Crossing → Russell Square) and `DHK064A/B` match the drawn way.
   `DHK063A/B` ends at Karwan Bazar, a short distance north-east of the drawn east end, so
   it extends slightly beyond the corridor. The chain is 2.6× the drawn span.

The N3 audit did **not** change the mapping. A mapping change alters the trained
artifact's `road_segments` and `mapping_sha256`, so it requires retraining the
road-risk model and updating its published report
(`docs/model-reports/road-risk-new-data.report.json`). Agree the corrections as a team,
then change `packages/data/dhaka-road-segment-mapping.json`, retrain
([ROAD_DATASET_TRAINING.md](ROAD_DATASET_TRAINING.md)) and rerun this audit.

## Predictions versus observations

| What the user sees | Source | How it is shown |
| --- | --- | --- |
| Community reports and road updates (views 01 and 02) | Real users' reports and confirmed cleanups | Solid road colours; road updates expire after 4 hours; a confirmed repair shows as good for 24 hours |
| Predicted risk (view 03) | Random-forest model trained on the **synthetic** dataset | "SYNTHETIC MODEL · DEMO" badge, dashed lines, "not a verified forecast", "uncalibrated" labels |
| Scenario rainfall in view 03 | Typed by the user | Hint under the input (added in this task) |
| Dhaka weather widget (home page) | Open-Meteo live weather model | Note that predictions do not use it (added in this task) |

The prediction model receives only the target time, the forecast horizon and the
user's scenario rainfall, plus static road attributes. It does not receive live
weather, traffic speeds or community reports. Displayed probabilities measure what
the model learned from the simulator, not real-world Dhaka accuracy.

**The weather widget does not supply prediction rainfall.** It shows Open-Meteo's
current reading ("Rain · last 15 min") for information only. Prediction rainfall is
always the amount entered in "Scenario rainfall · mm in one hour".

### Wording added (review with Moin)

| Place | English | Bangla |
| --- | --- | --- |
| Under the scenario rainfall input | You choose this amount. It is not taken from the Dhaka weather widget or any live weather feed. | এই পরিমাণ আপনি নির্ধারণ করেন। এটি ঢাকার আবহাওয়া উইজেট বা কোনো সরাসরি আবহাওয়ার তথ্য থেকে নেওয়া হয় না। |
| Weather widget | For information only. Road-risk predictions on the map use the rainfall amount you enter, not this reading. | শুধু তথ্যের জন্য। মানচিত্রের রাস্তার ঝুঁকির পূর্বাভাসে এই তথ্য নয়, আপনার দেওয়া বৃষ্টির পরিমাণ ব্যবহার হয়। |

Both lines are covered by frontend tests in English and Bangla and were checked at
1366 × 900 and 390 × 844 without horizontal scrolling.

## Presentation summary

“The map covers 16 main-road corridors. They connect to 92 of the dataset's 210
synthetic road segments; the other 118 have no map geometry yet. Predictions come from
a model trained on simulated scenarios and the rainfall you type in; the weather widget
and community reports are not model inputs. Six corridor mappings are flagged for
geospatial review, and real-world accuracy has not been established.”

## Issue #16: Green Road and Panthapath

Both roads had training data but no drawn corridor. They are now selectable on `/map`.

| Measure | Before | After |
| --- | ---: | ---: |
| Map corridors | 14 | 16 |
| Mapped directed segments | 80 | 92 |
| Unmapped directed segments | 130 | 118 |
| Structural mapping errors | 0 | 0 |
| Road-risk model | `road-risk-bilingual-v2-0a8c3fd5bb5a` | `road-risk-bilingual-v2-9b96ca3928b4` |

| Catalog ID | Drawn corridor | OSM ways (secondary, one-way carriageways) | Mapped segments |
| --- | --- | --- | --- |
| `dhaka-green-road` | Farmgate → Science Lab | 369433224, 438614127, 511980874, 511980876 | `DHK067A/B`, `DHK068A/B`, `DHK069A/B` |
| `dhaka-panthapath` | Russell Square → Sonargaon junction (Karwan Bazar) | 116541041, 167254973, 402366745, 511980877 | `DHK063A/B`, `DHK064A/B`, `DHK065A/B` |

**Endpoint evidence.** The four Green Road ways span 23.7402–23.7580 N, 90.3831–90.3901 E:
the north end meets Farmgate and the south end meets Mirpur Road at Science Lab. The four
Panthapath ways span 23.7499–23.7529 N, 90.3782–90.3930 E: the west end meets Mirpur Road
at Russell Square and the east end meets Kazi Nazrul Islam Avenue at Sonargaon. The two
roads cross at 23.7511 N, 90.3871 E, the dataset's `green_road_cross` junction. Both
directions of all six segment pairs are mapped. Two pairs reach past or around the drawn
way (findings 5 and 6 above); they are kept because the dataset assigns them to these
roads, and they are flagged for the same geospatial review as the other corridors.

**Source.** Ways downloaded from the OpenStreetMap API (`/api/0.6/map`, eight small
bounding boxes) on 2026-12-09T18:22:31Z and appended to
`packages/data/dhaka-osm-road-source.json` with their own `retrieved_at`
(© OpenStreetMap contributors, ODbL 1.0). The 14 existing corridors are byte-for-byte
unchanged. Flood and traffic factors for the new roads are the means of the dataset's
simulated `flood_susceptibility` and `congestion_tendency` for their mapped segments
(Green Road 0.85 / 0.88, Panthapath 0.75 / 0.86); like the other factors they are
simulator assumptions.

**Synthetic history.** `scripts/generate-road-history.py` now gives the city rainfall and
each road a separate seeded random stream. Adding the two roads therefore regenerated the
history once; future catalog additions no longer change other roads' profiles
(`scripts/tests/test_road_history.py`).

**Reproduce** (from the repository root, then `apps/ml-service`):

```bash
python scripts/import-road-geometry.py --overpass-json packages/data/dhaka-osm-road-source.json
python scripts/generate-road-history.py --check
cd apps/ml-service
uv run python -m app.audit_road_mapping
uv run python -m app.train_road_risk --dataset ../../packages/new-data
uv run pytest
```

Values shown for both roads come from a model trained on **simulated** observations and
the rainfall the user types in. They are not measured Dhaka conditions.
