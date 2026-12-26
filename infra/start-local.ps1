$ErrorActionPreference = "Continue"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$LogDir = Join-Path $PSScriptRoot "logs"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

# 1. Free any stale backend processes on our ports (never touches Expo on 8081)
$backendPorts = @(8080, 8082, 8083, 8084, 8085, 8086, 8087, 8088, 8091)
foreach ($p in $backendPorts) {
  $conns = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
  }
}

# 2. Compile everything cleanly once
Write-Host "Building shared packages & microservices..." -ForegroundColor Cyan
Set-Location $RepoRoot
npm.cmd run services:build
if ($LASTEXITCODE -ne 0) {
  Write-Host "Build failed! Fix errors above and retry." -ForegroundColor Red
  exit 1
}

# 3. Start local Firestore Emulator only if port 8089 isn't already listening
$emulatorListening = Get-NetTCPConnection -LocalPort 8089 -State Listen -ErrorAction SilentlyContinue
if (-not $emulatorListening) {
  $jdk25 = "C:\Program Files\Eclipse Adoptium\jdk-25.0.5.10002-hotspot"
  $emuLine = "cd '$RepoRoot'; `$env:JAVA_HOME='$jdk25'; `$env:PATH='$jdk25\bin;' + `$env:PATH; npx.cmd firebase-tools emulators:start --only firestore --project famly-app-2026 --config infra/firebase.json"
  Write-Host "Starting Firestore Emulator (127.0.0.1:8089)..." -ForegroundColor Cyan
  Start-Process powershell -ArgumentList "-NoExit", "-Command", $emuLine
} else {
  Write-Host "Firestore Emulator already running on 127.0.0.1:8089" -ForegroundColor DarkCyan
}

# 4. Shared env inherited directly by child node processes (zero PowerShell quoting bugs!)
$env:DB_PROVIDER = "firestore"
$env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8089"
$env:ENABLE_SEED_DATA = "true"
$env:FAMILY_SERVICE_URL = "http://localhost:8091"

function Start-Svc {
  param([string]$Name, [string]$Entry, [string]$Port)
  $env:PORT = $Port
  $outLog = Join-Path $LogDir "$Name.out.log"
  $errLog = Join-Path $LogDir "$Name.err.log"
  Start-Process -FilePath "node" `
    -ArgumentList $Entry `
    -WorkingDirectory $RepoRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $outLog `
    -RedirectStandardError $errLog | Out-Null
  Write-Host "Started $Name (:$Port)" -ForegroundColor Green
}

Start-Svc -Name "family-service" -Entry "services/family-service/dist/index.js" -Port "8091"
Start-Svc -Name "medical-service" -Entry "services/medical-service/dist/index.js" -Port "8082"
Start-Svc -Name "ai-cart-service" -Entry "services/ai-cart-service/dist/index.js" -Port "8083"
Start-Svc -Name "catalog-service" -Entry "services/catalog-service/dist/index.js" -Port "8084"
Start-Svc -Name "onboarding-service" -Entry "services/onboarding-service/dist/index.js" -Port "8085"
Start-Svc -Name "recommendation-service" -Entry "services/recommendation-service/dist/index.js" -Port "8086"
Start-Svc -Name "comparison-service" -Entry "services/comparison-service/dist/index.js" -Port "8087"
Start-Svc -Name "notification-service" -Entry "services/notification-service/dist/index.js" -Port "8088"
Start-Svc -Name "api-gateway" -Entry "services/api/dist/index.js" -Port "8080"

# 5. Wait for API Gateway health check (up to 15 seconds)
Write-Host ""
Write-Host "Waiting for API Gateway on http://localhost:8080/health..." -ForegroundColor Yellow
$ready = $false
for ($i = 0; $i -lt 15; $i++) {
  try {
    $null = Invoke-RestMethod -Uri "http://localhost:8080/health" -TimeoutSec 2
    $ready = $true
    break
  } catch {
    Start-Sleep -Seconds 1
  }
}
Start-Sleep -Seconds 1

if (-not $ready) {
  Write-Host "API Gateway did not start. Check infra/logs/api-gateway.err.log" -ForegroundColor Red
  exit 1
}

# 6. Verify & auto-seed every core endpoint
$endpoints = @(
  "http://localhost:8080/v1/family",
  "http://localhost:8080/v1/rules",
  "http://localhost:8080/v1/records",
  "http://localhost:8080/v1/carts",
  "http://localhost:8080/v1/notifications",
  "http://localhost:8080/v1/catalog/platforms",
  "http://localhost:8080/v1/recommendations/defaults"
)

Write-Host ""
Write-Host "Verifying & seeding endpoints..." -ForegroundColor Cyan
foreach ($url in $endpoints) {
  try {
    $res = Invoke-RestMethod -Uri $url -TimeoutSec 5
    if ($res.ok) {
      Write-Host "  [OK]   $url" -ForegroundColor Green
    } else {
      Write-Host "  [WARN] $url" -ForegroundColor Yellow
    }
  } catch {
    Write-Host "  [FAIL] $url -> $($_.Exception.Message)" -ForegroundColor Red
  }
}

Write-Host ""
Write-Host "Logs saved to: $LogDir" -ForegroundColor DarkGray
Write-Host "Opening Firestore Emulator UI: http://localhost:4000" -ForegroundColor Cyan
Start-Process "http://localhost:4000"
