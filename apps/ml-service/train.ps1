param(
    # Empty trains on the bundled datasets (Bengali templates plus romanized complaints).
    [string[]]$Dataset = @(),
    [ValidateSet('synthetic', 'real', 'mixed')]
    [string]$DataSource = 'synthetic'
)

$ErrorActionPreference = 'Stop'
if (-not (Get-Command uv -ErrorAction SilentlyContinue)) {
    throw 'Install uv and Python 3.11+, then reopen PowerShell.'
}
$datasetArgs = @()
foreach ($path in $Dataset) { $datasetArgs += @('--dataset', (Resolve-Path -LiteralPath $path).Path) }
Push-Location $PSScriptRoot
try {
    & uv sync --locked
    if ($LASTEXITCODE -ne 0) { throw 'ML dependency installation failed.' }
    & uv run --no-sync python -m app.train @datasetArgs --data-source $DataSource
    if ($LASTEXITCODE -ne 0) { throw 'Classifier training failed.' }
} finally {
    Pop-Location
}
