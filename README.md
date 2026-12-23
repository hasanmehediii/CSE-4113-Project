<h1 align="center">
  <img src="./docs/icon.png" width="180" alt="DubsiBhai logo"><br>
  DubsiBhai
</h1>

<p align="center">
  <strong><em>Help Dhaka stay moving, one report at a time.</em></strong>
</p>

<p align="center">
  Report waterlogging and drainage problems with a photo and a location. Track each shared incident from verification to assignment to resolution, across citizen, worker, and mayor workspaces.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/API-v0.1.0-blue?style=flat-square" alt="API v0.1.0">
  <img src="https://img.shields.io/badge/city-Dhaka-006A4E?style=flat-square" alt="City: Dhaka">
  <img src="https://img.shields.io/badge/interface-EN%20%2B%20BN-F42A41?style=flat-square" alt="English and Bangla interface">
  <img src="https://img.shields.io/badge/ML-category%20suggestions-8A2BE2?style=flat-square" alt="ML category suggestions">
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs" alt="Next.js 16">
  <img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/Leaflet-OSM-199900?style=flat-square&logo=leaflet&logoColor=white" alt="Leaflet / OpenStreetMap">
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Compose">
</p>

<p align="center">
  <a href="#high-level-architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#problem-context">Problem &amp; Solution</a> &nbsp;·&nbsp;
  <a href="#screenshots">Screenshots</a> &nbsp;·&nbsp;
  <a href="#features">Features</a> &nbsp;·&nbsp;
  <a href="#survey-analysis-and-statistics">Survey</a> &nbsp;·&nbsp;
  <a href="#how-to-run">How to Run</a> &nbsp;·&nbsp;
  <a href="#future-improvements">Roadmap</a> &nbsp;·&nbsp;
  <a href="#team-details">Team</a>
</p>

<table width="100%" align="center">
  <tr>
    <td align="center" width="33%">
      <h3>📍 Citizens report</h3>
      Photo + location evidence<br>Community verification
    </td>
    <td align="center" width="33%">
      <h3>🛠️ Workers resolve</h3>
      Assign, update, and close<br>one shared incident workflow
    </td>
    <td align="center" width="33%">
      <h3>🏛️ Mayor coordinates</h3>
      City-wide response view<br>Map-based overview
    </td>
  </tr>
</table>

<p align="center">
  <sub>Next.js frontend · FastAPI backend · separate ML service · repository root: <code>CSE-4113-Project/</code></sub>
</p>

---

- [Project structure](docs/architecture/MONOREPO_ARCHITECTURE.md)
- [System design](docs/architecture/SYSTEM_DESIGN.md)
- [Developer setup: run the complete project](DEVELOPMENT.md)
- [Team work distribution: Moin, Biplob, Nafisha and Mehedi](TEAM_WORK_DISTRIBUTION.md)
- [Civic app setup and workflows](docs/guideline/CIVIC_DEVELOPMENT.md)
- [Live map, Google Maps switch and road-risk model](docs/guideline/LIVE_MAP.md)
- [Automatic release versions after dev-to-main merges](docs/guideline/RELEASES.md)
- [Database schema, normalization and indexes](db/README.md)
- [Incident grouping: matching, preserved evidence and shared work](docs/guideline/INCIDENTS.md)
- [Pre-release checks and verified browser flows](docs/guideline/PRE_RELEASE_CHECKS.md)

## High-level architecture

The target architecture combines a FastAPI modular monolith with a separate ML
service. The core API owns business data, authorization, and workflow decisions;
an API-owned background worker calls ML over HTTP and saves versioned results.


![DubsiBhai high-level architecture](<docs/Client-Driven Next.js-2026-10-09-203929.svg>)

The civic implementation includes authenticated reports and road updates, public
map overlays, worker approval/assignment/completion, community verification,
points, moderation and mayor analytics. Background workers project transactional
events into **MongoDB** and obtain category suggestions from the existing ML service.
PostgreSQL remains the source of truth; Redis provides shared rate limits and
short-lived auth state. Rule-based incident grouping preserves corroborating reports
under one work item. Improved road-risk prediction, semantic matching, ML geographic
clustering, IoT ingestion and production HTTPS remain future work.
The diagram predates these additions; the linked database/workflow guides describe
the implementation. External integrations provide Google sign-in, map tiles and email.

## Problem context

Every monsoon season, Dhaka faces severe urban waterlogging driven by aging and inadequate drainage infrastructure, unplanned urbanization, and solid waste obstructing drainage channels. Flooded roads disrupt daily commutes, damage property, heighten public-health risks, and disproportionately affect lower-income neighborhoods.

Despite the recurring impact, residents and municipal teams face three structural gaps:

1. **Information asymmetry:** Residents encounter blocked drains and waterlogged streets daily without a structured, trackable reporting channel, while field workers lack exact location and visual context before arriving on-site.
2. **Lack of prioritization:** Without structured incident records, authorities cannot easily distinguish an isolated puddle from a chronically waterlogged corridor that requires urgent intervention.
3. **No closed feedback loop:** Informal complaints over phone calls or social media rarely provide status visibility from submission to verified resolution.

---

## Our solution

**DubsiBhai** bridges citizens, municipal drainage workers, and city administrators in one bilingual (**English & Bangla**) civic platform:

- **Structured, map-first reporting:** Citizens submit waterlogging or blocked-drain reports with photos, GPS/map-pin coordinates, and Bengali or English descriptions, alongside quick road-condition observations.
- **Shared incident lifecycle:** Nearby reports about the same active blockage (within **80 metres** and **24 hours**) are grouped under a single shared incident so workers receive one coordinated task while preserving every reporter's evidence.
- **Role-specific workspaces:** Field workers view assigned locations and submit completion evidence; city administrators (mayor workspace) verify worker identities, assign/reassign tasks, moderate disputed reports, and monitor ward/corridor analytics.
- **Modular monolith + decoupled ML service:** Core business logic, RBAC, and transactional state live in FastAPI + PostgreSQL (with Redis for rate limits/queues and MongoDB event projections), while a separate ML service provides Bengali category suggestions and synthetic-data road-risk scenario estimates without blocking complaint submission.

---

## Screenshots

These screenshots show DubsiBhai with demo data, including a sample blocked drain on Green Road.

<table>
  <tr>
    <td width="50%">
      <strong>Home page</strong><br>
      <a href="docs/screenshots/home.jpg"><img src="docs/screenshots/home.jpg" width="400" alt="DubsiBhai home page with links to report an issue and explore the Dhaka map"></a>
    </td>
    <td width="50%">
      <strong>Dhaka city map</strong><br>
      <a href="docs/screenshots/map.jpg"><img src="docs/screenshots/map.jpg" width="400" alt="Dhaka city map with highlighted roads and a sample community report in the Road watch panel"></a>
    </td>
  </tr>
  <tr>
    <td>
      <strong>Citizen report form</strong><br>
      <a href="docs/screenshots/report.jpg"><img src="docs/screenshots/report.jpg" width="400" alt="Citizen report form with a blocked drain description, voice note controls and a captured GPS location"></a>
    </td>
    <td>
      <strong>Worker dashboard</strong><br>
      <a href="docs/screenshots/worker.jpg"><img src="docs/screenshots/worker.jpg" width="400" alt="Worker dashboard showing the assigned Green Road blocked drain complaint"></a>
    </td>
  </tr>
</table>

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

---

## Features

Status reviewed against the checked-in implementation. *"Implemented"* indicates a working application path in the codebase.

### Implemented

| Area | Working features |
| --- | --- |
| **Accounts** | Citizen/worker registration, email or phone identifier + password login, Google sign-in, email verification/resend, password reset/recovery, password history |
| **Sessions & access** | Session listing/revocation, logout/all-device logout, backend role checks, CSRF protection, Redis rate limits, and administrator bootstrap |
| **Reporting** | Complaints and road observations, category/address, map pin/GPS/manual Dhaka coordinates, image uploads/HTTPS links, public search/filter/detail pages |
| **Incident grouping** | Nearby reports about the same active problem share one incident; all submissions, authors, timestamps, locations, and photos are retained. Ambiguous matches require a choice; a separate-incident override is available |
| **Community** | Incident-level voting with reporter-aware controls, false-report evidence and mayor moderation, completion verification/disputes, paginated personal contributions, and an auditable points ledger |
| **Workers** | Identity application/review, availability/location sharing, manual/automatic assignment, explicit reassignment with history, completion submission, and paginated active assignments |
| **Mayor workspace** | User blocking/unblocking, application review, assignments/reassignments, moderation, area/road creation, status/category/area summaries, and point leaders |
| **Maps & weather** | Leaflet/OpenStreetMap, optional configured Google Maps, road/report overlays, search/filter/selection, periodic refresh, and a live Dhaka weather widget |
| **ML integration** | Bengali complaint category suggestions with durable retry/fallback, plus a separate synthetic-data waterlogging/traffic scenario model |
| **Interface** | English/Bangla switching, worker/workspace translations, light/dark themes, stale-response protection, and request/upload failure handling |
| **Checks & releases** | API, Web, ML, release-automation, and Linux-launcher CI. A `dev`-to-`main` PR publishes the next V-number release after all five checks pass on its merge commit |

### How repeated road complaints are handled

Ten citizens reporting the same blockage create **one incident, ten preserved reports, and ten distinct reporters**, rather than ten duplicate worker jobs:

- New complaints can join an active same-category incident within **80 metres** of its original report when it has activity in the last **24 hours**. Two known, different road IDs do not match, and matching never chains across an entire corridor.
- Multiple eligible incidents require an explicit user choice, and users can mark a genuinely separate blockage as its own incident.
- Assignment, completion, verification, and status are shared while each reporter's evidence remains individually accessible.
- Points are awarded only once an incident is verified by **5 verified citizens** or **3 approved workers** (1 point per distinct reporter per incident). Five citizen dislikes route an incident to the mayor for false-report review.
- Road observations remain independent, and resolved or false incidents are never reused for new blockages.

### ML evaluation

- The complaint classifier got 54 of 84 independently written fictional complaints right (macro F1 of 0.649). It got 2 of 11 Latin-script examples right. [Classifier benchmark and reproduction steps](docs/model-reports/classifier-benchmark-bn.md)
- On simulated road history, the 60-minute waterlogging forecast reduced Brier score by 48% relative to a road-by-hour baseline under the training input assumptions. The reduction fell to 22% with hour-old rain readings and 11% without rain data. [Forecast results across all six input scenarios](docs/model-reports/road-forecast-60m.md)

### Current gaps & verification notes

- **Prediction quality & inputs:** Current road-risk predictions use simulated data with uncalibrated probabilities; the weather widget is separate and scenario rainfall is user-entered.
- **Geographic coverage:** The 16 map corridors currently cover 92 of 210 dataset segments; the remaining 118 do not yet have map overlays.
- **Matching & clustering:** Incident matching is rule-based (location/category/time) rather than semantic NLP, and admin merge/split tools and geographic ML clustering remain future work.
- **Email & identity operations:** Local development uses Mailpit (`http://localhost:8025`) instead of real inbox delivery, and NID verification is manual rather than government-integrated.
- **Browser verification:** API/database regression tests and simulated UI tests exist alongside Chromium smoke checks; a full automated real-browser E2E suite and public HTTPS production deployment remain remaining work.

---

## Survey analysis and statistics

Before finalizing the architecture and feature roadmap, we conducted a bilingual feasibility and requirements survey across two stakeholder groups using dedicated survey instruments ([DubsiBhai_Survey.pdf](docs/survey/DubsiBhai_Survey.pdf) and [Survey_Report.pdf](report/Survey_Report.pdf)):

| Survey Group | Target Audience | Responses | Focus Areas |
| --- | --- | --- | --- |
| **Form 1 — Residents** | General Dhaka residents experiencing waterlogging | **20+ responses** | Reporting pain points, desired features, media/location barriers, notification preferences |
| **Form 2 — Collector Workers** | Municipal drainage collectors & field workers | **10+ responses** | Location clarity, field workflow constraints, smartphone readiness, status update feasibility |

### Resident survey findings (`20+` respondents)

| Requested Capability | Demand (%) | Key Takeaway |
| --- | :---: | --- |
| **Live road & drainage updates** | **92%** | Highest demand — residents want real-time visibility into waterlogged roads and blocked drains |
| **Formal complaint submission** | **88%** | Strong preference for trackable reports over informal phone calls or social media posts |
| **ML-based prioritization** | **85%** | Residents want severe or critical blockages escalated instead of all issues treated equally |
| **Photo / media upload** | **78%** | Visual evidence builds credibility and helps workers assess issues before arriving |
| **Notification on resolution** | **72%** | Closing the feedback loop when a reported issue is actually fixed |
| **Multi-language support** | **45%** | Bilingual Bangla + English accessibility across neighborhoods |
| **Other suggestions** | **30%** | Additional community-level usability improvements |

### Collector worker survey findings (`10+` respondents)

| Requested Capability | Demand (%) | Key Takeaway |
| --- | :---: | --- |
| **Exact problem location on map** | **95%** | Most critical field need — a map pin instead of vague landmarks like *"near the bazar"* |
| **Complaint details & photos** | **90%** | Workers need photos, text context, and severity before heading on-site |
| **Complaint severity info** | **82%** | Helps field teams plan daily workload and prioritize urgent sites |
| **Resolution status updates** | **75%** | Workers want to update job status directly so residents and admins see progress |
| **Route optimization** | **60%** | Helpful future enhancement for visiting multiple complaint sites in one shift |

### Cross-group convergence

Both groups independently validated the same two-sided core loop from complementary perspectives:
- Residents want to **submit geolocated complaints** → Workers need to **receive exact map pins**.
- Residents want **intelligent prioritization** → Workers need **severity information**.
- Residents want **resolution notifications** → Workers want to **update completion status**.

---

## How to run

Choose **one** startup mode at a time — all modes share ports **3000**, **8000**, and **8001**.

### 1. Run published Docker images (fastest)

Requires Docker and Compose v2. If packages are private, sign in first with `docker login ghcr.io`:

```sh
docker compose -f infra/docker-compose.images.yml pull
docker compose -f infra/docker-compose.images.yml up -d --wait
```

- Published Linux x86-64 images: `ghcr.io/hasanmehediii/dubsibhai-frontend`, `ghcr.io/hasanmehediii/dubsibhai-backend`, and `ghcr.io/hasanmehediii/dubsibhai-ml-service`.
- Open **http://localhost:3000** (Mailpit inbox at **http://localhost:8025**).
- Stop with: `docker compose -f infra/docker-compose.images.yml down`.

### 2. Run on Linux with Docker

Install Bash, Docker Engine (or Docker Desktop), and Docker Compose v2, then run from the repository root:

```bash
bash scripts/start.sh
```

Useful flags:

```bash
bash scripts/start.sh --status          # Inspect containers
bash scripts/start.sh --logs            # Follow logs (Ctrl+C exits logs only)
bash scripts/start.sh --stop            # Stop stack; keep database/model volumes
bash scripts/start.sh --no-build        # Start using existing images
bash scripts/start.sh --data-only       # Start only databases, Redis, and Mailpit
```

### 3. Run on Windows

| Launcher | App Processes | Data Services (Postgres, MongoDB, Redis, Mailpit) | Requirements |
| --- | --- | --- | --- |
| **`.\start.ps1`** | Docker containers | Docker containers | Docker Desktop + PowerShell |
| **`.\run.ps1`** | Host machine | Docker containers | Docker Desktop, PowerShell, Node.js 20.9+, Python 3.11+, [uv](https://docs.astral.sh/uv/) |

**All-Docker (recommended for standard setup):**

```powershell
.\start.ps1
```

Stop without deleting volumes using `.\start.ps1 -Stop` (or `.\start.ps1 -Logs` to inspect logs).

**Host development mode:**

```powershell
.\run.ps1 -Check
.\run.ps1
```

Press `Ctrl+C` to stop host apps, and `.\start.ps1 -DataOnly -Stop` to stop Docker data services. You can also run a single app from `apps/web`, `apps/api`, or `apps/ml-service` with `./run.ps1`.

### Service URLs & verification checks

| App / Service | URL | API Docs |
| --- | --- | --- |
| **Next.js frontend** | http://localhost:3000 | — |
| **Core FastAPI service** | http://localhost:8000/ | http://localhost:8000/docs |
| **FastAPI ML service** | http://localhost:8001/ | http://localhost:8001/docs |
| **Local service hub (Docker)** | http://localhost:8080/ | — |
| **Mailpit (local email capture)** | http://localhost:8025/ | — |

Run checks from `apps/web`:

```powershell
npm test
npm run lint
npm run typecheck
npm run build
```

Run Python tests from `apps/api` or `apps/ml-service`:

```powershell
uv run pytest
```

---

## Future improvements

- **Real-world model calibration & live inputs:** Collect real Dhaka traffic, rainfall, and waterlogging observations to calibrate road-risk models and feed live weather/traffic data into inference instead of user-entered scenarios.
- **Expanded road coverage & hotspot clustering:** Expand map corridor overlays beyond the current 92/210 segments and add DBSCAN/ML geographic hotspot clustering on top of the deterministic baseline.
- **Semantic duplicate matching & admin tools:** Upgrade rule-based grouping with semantic Bengali NLP embeddings and add mayor tools to merge or split grouped incidents.
- **Worker route optimization & IoT integration:** Suggest optimal multi-site routes for field workers and ingest live water-level IoT sensor readings for early warnings.
- **Production readiness:** Add SMS/phone OTP verification, a durable email retry queue, managed private NID document storage, real-browser E2E CI, and monitored HTTPS deployment with tested backups.
- **Multi-city & open data:** Generalize the platform to other waterlogging-prone cities in Bangladesh and expose anonymized drainage/waterlogging data via an open public API.

---

## Team details

Built for **CSE 4113 — Internet Programming Lab** at the **University of Dhaka (Department of Computer Science & Engineering)** by **Team `AI_TookMyJob`**:

| Name | Student ID | Primary Focus |
| --- | :---: | --- |
| **Mehedi Hasan** | 22 | System design, workflow & backend architecture |
| **Mahmudur Rahman Moin** | 30 | Frontend & user experience (UI, responsive layouts, EN/BN i18n, themes) |
| **Nafisha Akhter** | 40 | Machine learning, maps & integration |
| **Biplob Paul** | 50 | Backend, database migrations & local service orchestration |

---

## Closing

**DubsiBhai** demonstrates how a modular monolith paired with a decoupled ML service can turn informal urban drainage complaints into an accountable, community-verified workflow for Dhaka. By uniting residents, field workers, and city coordinators around shared geospatial evidence, even small neighborhood reports can help keep the city moving.

<p align="center">
  <strong>Made for Dhaka, Bangladesh</strong> · <a href="https://github.com/hasanmehediii/CSE-4113-Project">GitHub Repository</a>
</p>
