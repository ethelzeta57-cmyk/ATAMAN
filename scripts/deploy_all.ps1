<#
.SYNOPSIS
  One-command ATAMAN deploy & GitHub backup script.
  Usage:
    .\scripts\deploy_all.ps1                         # Deploy Firebase Hosting + push to GitHub
    .\scripts\deploy_all.ps1 -Worker                 # Also deploy Cloudflare AI Worker
    .\scripts\deploy_all.ps1 -Rules                  # Also deploy Firestore security rules
    .\scripts\deploy_all.ps1 -Message "My update"    # Custom git commit message
#>
param(
  [switch]$Worker,
  [switch]$Rules,
  [string]$Message = "ATAMAN update"
)

$ErrorActionPreference = "Stop"

Write-Host "1/4 Checking core JavaScript syntax..." -ForegroundColor Cyan
$jsFiles = @(
  "src/js/firebase-config.js",
  "src/js/ATAMAN-init.js",
  "src/js/dashboard.js",
  "src/js/adopter-dashboard.js",
  "src/js/caretaker-dashboard.js",
  "src/js/my-trees.js",
  "src/js/admin-system-logs.js",
  "src/js/ai-plant-scan.js",
  "src/sw.js"
)
foreach ($f in $jsFiles) {
  if (Test-Path $f) {
    node --check $f
    if ($LASTEXITCODE -ne 0) { throw "Syntax error in $f" }
  }
}

Write-Host "2/4 Deploying to Firebase Hosting (saplink-f4721)..." -ForegroundColor Cyan
if ($Rules) {
  firebase deploy --only hosting,firestore:rules --project saplink-f4721
} else {
  firebase deploy --only hosting --project saplink-f4721
}
if ($LASTEXITCODE -ne 0) { throw "Firebase deploy failed" }

if ($Worker) {
  Write-Host "3/4 Deploying Cloudflare AI Worker..." -ForegroundColor Cyan
  Push-Location "cloudflare-worker"
  try {
    npx -y wrangler deploy
    if ($LASTEXITCODE -ne 0) { throw "Cloudflare Worker deploy failed" }
  } finally {
    Pop-Location
  }
} else {
  Write-Host "3/4 Skipping Cloudflare Worker (pass -Worker to deploy it)" -ForegroundColor DarkGray
}

Write-Host "4/4 Committing and pushing tracked changes to GitHub (origin/main)..." -ForegroundColor Cyan
git add src/ cloudflare-worker/package.json cloudflare-worker/package-lock.json cloudflare-worker/wrangler.toml cloudflare-worker/src/ netlify/ firestore.secure.rules firebase.json netlify.toml scripts/deploy_all.ps1 .gitignore 2>$null
$status = git status --porcelain
if ($status) {
  git commit -m $Message
  git push origin main
  Write-Host "All updates deployed and backed up to GitHub!" -ForegroundColor Green
} else {
  Write-Host "No new git changes to commit. Hosting is up to date!" -ForegroundColor Green
}
