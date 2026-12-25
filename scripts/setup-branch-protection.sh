#!/usr/bin/env bash
set -euo pipefail

# Configure GitHub Branch Protection for main and dev so PRs cannot merge
# unless the PR Quality Gate passes.
#
# Prerequisites:
#   - GitHub CLI (`gh`) authenticated with repo admin permissions
#   - Usage: ./scripts/setup-branch-protection.sh [owner/repo]

REPO="${1:-hasanmehediii/CSE-4113-Project}"
BRANCHES=("main" "dev")

if ! command -v gh >/dev/null 2>&1; then
  echo "Error: GitHub CLI (gh) is not installed. Install it from https://cli.github.com/" >&2
  exit 1
fi

for branch in "${BRANCHES[@]}"; do
  echo "Configuring branch protection on ${REPO}:${branch}..."
  gh api \
    --method PUT \
    -H "Accept: application/vnd.github+json" \
    "/repos/${REPO}/branches/${branch}/protection" \
    --input - <<'EOF'
{
  "required_status_checks": {
    "strict": true,
    "contexts": [
      "Quality Gate"
    ]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "dismiss_stale_reviews": true,
    "require_code_owner_reviews": false,
    "required_approving_review_count": 1
  },
  "restrictions": null,
  "required_linear_history": false,
  "allow_force_pushes": false,
  "allow_deletions": false
}
EOF
  echo "Protected ${REPO}:${branch} (required check: Quality Gate)."
done
