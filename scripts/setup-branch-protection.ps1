param(
    [string]$Repo = "hasanmehediii/CSE-4113-Project",
    [string[]]$Branches = @("main", "dev"),
    [string]$Token = $(if ($env:GH_TOKEN) { $env:GH_TOKEN } else { $env:GITHUB_TOKEN })
)

$ErrorActionPreference = "Stop"

$payload = @{
    required_status_checks = @{
        strict   = $true
        contexts = @("Quality Gate")
    }
    enforce_admins = $true
    required_pull_request_reviews = @{
        dismiss_stale_reviews           = $true
        require_code_owner_reviews      = $false
        required_approving_review_count = 1
    }
    restrictions            = $null
    required_linear_history = $false
    allow_force_pushes      = $false
    allow_deletions         = $false
} | ConvertTo-Json -Depth 5

$useGh = $null -ne (Get-Command gh -ErrorAction SilentlyContinue)

if (-not $useGh -and [string]::IsNullOrWhiteSpace($Token)) {
    Write-Error "Neither 'gh' CLI nor GH_TOKEN / GITHUB_TOKEN is available. Install GitHub CLI (winget install GitHub.cli) or set `$env:GITHUB_TOKEN to a repo admin PAT."
    exit 1
}

foreach ($branch in $Branches) {
    Write-Host "Configuring branch protection on ${Repo}:${branch}..."
    if ($useGh) {
        $payload | gh api --method PUT -H "Accept: application/vnd.github+json" "/repos/${Repo}/branches/${branch}/protection" --input - | Out-Null
    } else {
        $headers = @{
            Authorization          = "Bearer $Token"
            Accept                 = "application/vnd.github+json"
            "X-GitHub-Api-Version" = "2022-11-28"
        }
        $uri = "https://api.github.com/repos/$Repo/branches/$branch/protection"
        Invoke-RestMethod -Method Put -Uri $uri -Headers $headers -Body $payload -ContentType "application/json" | Out-Null
    }
    Write-Host "Protected ${Repo}:${branch} (required check: Quality Gate)."
}
