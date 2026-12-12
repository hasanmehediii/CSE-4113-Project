param([switch]$SkipInstall)
$ErrorActionPreference = 'Stop'

if (-not (Get-Command uv -ErrorAction SilentlyContinue)) {
    throw 'Install uv and Python 3.11+, then reopen PowerShell.'
}

Push-Location $PSScriptRoot
try {
    if (-not $SkipInstall) {
        & uv sync --locked
        if ($LASTEXITCODE -ne 0) { throw 'ML service dependency installation failed.' }
    }

    # A missing artifact is expected on a fresh checkout. Do not replace an
    # existing, incompatible artifact silently, or ignore ML_MODEL_PATH.
    & uv run --no-sync python -c 'import sys; from app.core.config import get_settings; from app.models.classifier import ComplaintClassifier; path = get_settings().model_path; sys.exit(2) if not path.is_file() else ComplaintClassifier.load(path)'
    if ($LASTEXITCODE -eq 2) {
        Write-Host 'No classifier found. Training with the bundled synthetic dataset.'
        & uv run --no-sync python -m app.train
        if ($LASTEXITCODE -ne 0) { throw 'Initial ML training failed. Check the training output above.' }
    } elseif ($LASTEXITCODE -ne 0) {
        throw 'Existing ML model could not be loaded. Retrain explicitly with ./train.ps1.'
    }

    # Trains a missing road-risk model and retrains one built for an older road mapping
    # (kept as *.stale). Other incompatible artifacts are reported, not replaced.
    & uv run --no-sync python -m app.ensure_road_risk_model
    if ($LASTEXITCODE -ne 0) { throw 'Road-risk model is not ready. See the message above.' }

    & uv run --no-sync uvicorn app.main:app --reload --host 127.0.0.1 --port 8001
    if ($LASTEXITCODE -ne 0) { throw "ML service exited with code $LASTEXITCODE." }
} finally {
    Pop-Location
}
