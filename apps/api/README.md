# DubsiBhai API

Core FastAPI application. From this directory:

```powershell
./run.ps1
```

The launcher installs locked dependencies before starting FastAPI with reload. Press Ctrl+C to stop.
Run `uv run pytest` in this directory for tests.

HTML service overview and live process health: http://localhost:8000/.
Swagger UI: http://localhost:8000/docs. Liveness JSON: `/health` and `/api/v1/health`.
Readiness JSON: `/ready` and `/api/v1/ready` (returns `200` when both PostgreSQL and Redis respond within `READINESS_TIMEOUT_SECONDS`, default `2.0s`, or `503` without exposing connection details).

### Dependency readiness and independent degradation
- **Required for API readiness (`/ready` -> `503` when down):**
  - **PostgreSQL:** backs authentication sessions, complaints, votes, assignments, notifications, and outbox transactions.
  - **Redis:** backs rate-limit leaky buckets (`503` on auth and rate-limited mutations when unavailable).
- **Can degrade independently (do not fail `/ready`):**
  - **MongoDB (`project-events` worker):** outbox events remain durable in PostgreSQL and catch up automatically when MongoDB recovers.
  - **ML Service (`classify-reports` worker, road forecasts, voice transcription):** complaints still submit and use rule-based category priority while classification jobs retry with bounded backoff; voice complaints retain text fallback.
  - **SMTP / Mailpit:** non-blocking email delivery degrades independently of core read/write API readiness.
Configuration is in `app/core/config.py` and reads the root `.env`.
CORS permits the local Next.js app on port 3000 by default.

The civic API includes complaints/road updates, evidence uploads, community votes,
worker approval and assignments, completion verification, points, moderation, and
mayor analytics. See [local setup](../../docs/guideline/CIVIC_DEVELOPMENT.md) and
[database design](../../db/README.md) for policies, migrations and background workers.
Route handlers act as FastAPI controllers; shared business rules live in
`services/civic_service.py`, contracts in `schemas/`, relational models in
`models/`, and validation helpers in `utilities/`.
Authentication is implemented under `/api/v1/auth`. Start PostgreSQL, Redis, Mailpit,
the API, and Nginx together from the repository root:

```powershell
docker compose -f infra/docker-compose.dev.yml up --build
```

Nginx exposes the API at `http://localhost:8080/api/v1`; Mailpit is at
`http://localhost:8025`. For local `./run.ps1`, first start the DB, Redis and
Mailpit services, then run `uv run alembic upgrade head` in `apps/api`.
Configure a production database, Redis, SMTP provider, random `AUTH_SECRET`,
`ENVIRONMENT=production`, `COOKIE_SECURE=true`, explicit HTTPS CORS origins,
`GOOGLE_CLIENT_ID`, and the actual trusted proxy CIDR. Terminate HTTPS at your
edge and keep the API private behind that proxy.
Use a same-site frontend/API deployment for the `SameSite=Lax` cookie policy.
Email currently uses FastAPI background delivery; add a durable outbox and
delivery monitoring before depending on guaranteed email delivery in production.
Schedule `uv run python -m app.workers.prune_auth` daily to remove expired
sessions and verification/reset tokens, and `uv run python -m app.workers.prune_media`
to remove abandoned unpublished draft uploads (default 24h TTL via `MEDIA_DRAFT_TTL_SECONDS`).

Browser flow: `GET /auth/csrf` returns a token and sets an HttpOnly CSRF cookie.
Send the returned token as `X-CSRF-Token` with every POST/DELETE request, an
allowed `Origin`, and `credentials: 'include'`. After login the CSRF token
rotates: call `/auth/csrf` again before the next mutation. The session cookie
is HttpOnly and expires on idle/absolute deadlines. Email verification and reset
links arrive in Mailpit in development. Set `FRONTEND_URL` to your web origin
(default `http://localhost:3000`; HTTPS is required in production). Links target
`/verify-email` or `/reset-password`, with the token in the URL fragment so it
does not enter HTTP access logs. Password login accepts email or a normalized
phone number. Phone enrollment does not yet verify SMS ownership; email verification
is required to contribute. Remembered-password/DOB recovery still requires an email
reset link. Google login uses a one-time nonce:
POST `/auth/google/nonce`, pass its returned nonce to Google Identity Services,
then POST the Google credential and nonce to `/auth/google`. Existing email
accounts are deliberately not linked by matching email alone.

The API uses Redis atomic leaky buckets for auth IP and account limits. Nginx
adds an IP edge limit. Redis outages reject auth requests (503). Current
sessions are revocable in PostgreSQL. Run `uv run pytest` for auth tests.
