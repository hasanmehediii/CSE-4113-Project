# PR Quality Gate & Branch Protection

The **PR Quality Gate** workflow ([`.github/workflows/pr-quality-gate.yml`](../.github/workflows/pr-quality-gate.yml)) runs automatically on every pull request targeting `main` or `dev`.

## Checks Included

| Job | Lint | Format Check | Type Check | Unit Tests & Coverage | Build |
| --- | --- | --- | --- | --- | --- |
| **Web Quality Gate** (`apps/web`) | `pnpm lint` (`eslint .`) | `prettier --check` (changed files) | `pnpm typecheck` (`next typegen && tsc --noEmit`) | `pnpm test:coverage` (Node test runner + coverage) | `pnpm build` (`next build`) |
| **API Quality Gate** (`apps/api`) | `uv run ruff check app tests` | `ruff format --check` (changed files) | `mypy` (changed `app/` files) | `pytest` with `pytest-cov` (`coverage-api.xml` artifact) | `python -m compileall -q app` + app import |
| **ML Service Quality Gate** (`apps/ml-service`) | `uv run ruff check app tests` | `ruff format --check` (changed files) | `mypy` (changed `app/` files) | `pytest` with `pytest-cov` (`coverage-ml.xml` artifact) | `python -m compileall -q app` + app import |
| **Scripts & Release Quality Gate** | — | — | — | `unittest` (`scripts/tests`) + `node --test --experimental-test-coverage` (`release.test.cjs`) | — |
| **Quality Gate** | Aggregates all 4 jobs and posts a summary; fails if any job fails. | | | | |

## Enabling Branch Protection (Required to Block Failing Merges)

Branch protection is enforced on GitHub.com (repository settings) and cannot be enabled solely by committing workflow files.

### Option 1: Using the Setup Script (`gh` CLI)

Run with repository admin permissions:

```bash
chmod +x scripts/setup-branch-protection.sh
./scripts/setup-branch-protection.sh hasanmehediii/CSE-4113-Project
```

### Option 2: GitHub Repository Settings UI

For both `main` and `dev`:

1. Go to **Settings → Branches → Add branch protection rule** (or **Rules → Rulesets**).
2. Set **Branch name pattern** to `main` (repeat for `dev`).
3. Enable **Require a pull request before merging**.
4. Enable **Require status checks to pass before merging** and **Require branches to be up to date before merging**.
5. Search for and add the required status check: **`Quality Gate`** (note: the workflow must have run at least once on a PR for the check name to appear in search).
6. Enable **Do not allow bypassing the above settings** (recommended).
7. Save changes.
