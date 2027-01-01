param(
  [string]$SimulateFailure = "",
  [ValidateSet("mock", "live")]
  [string]$AdapterMode = "mock",
  [switch]$SkipInstall,
  [switch]$SkipValidation,
  [switch]$SkipTestData,
  [switch]$RestartEmulators,
  [switch]$EnableCronSync,
  [switch]$StartExpo,
  [switch]$OpenUI
)

$ErrorActionPreference = "Continue"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$LogDir = Join-Path $PSScriptRoot "logs"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
Set-Location $RepoRoot

$AppDisplayName = if ($env:APP_NAME) { $env:APP_NAME } else { "Care App" }
$ProjectId = if ($env:GCP_PROJECT_ID) { $env:GCP_PROJECT_ID } else { "care-app-2026" }
Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "  $AppDisplayName Local Stack — Setup, Seed, Run & Verify" -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan

# 1. Free any stale backend processes (never touches Expo on 8081)
Write-Host ""
Write-Host "[1/8] Cleaning up stale backend ports..." -ForegroundColor Cyan
$backendPorts = @(8080, 8082, 8083, 8084, 8085, 8086, 8087, 8088, 8091, 8092, 8093, 8094, 8095, 4010, 4011)
foreach ($p in $backendPorts) {
  $conns = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
  }
}

# 2. Ensure workspace dependencies are installed (only runs install when missing)
if (-not $SkipInstall) {
  Write-Host "[2/8] Checking dependencies..." -ForegroundColor Cyan
  if (-not (Test-Path (Join-Path $RepoRoot "node_modules"))) {
    Write-Host "  Installing monorepo workspace dependencies..." -ForegroundColor Yellow
    npm.cmd install
    if ($LASTEXITCODE -ne 0) {
      Write-Host "Root npm install failed!" -ForegroundColor Red
      exit 1
    }
  }
  if (-not (Test-Path (Join-Path $RepoRoot "backend\node_modules"))) {
    Write-Host "  Installing standalone backend/ dependencies..." -ForegroundColor Yellow
    npm.cmd --prefix backend install
    if ($LASTEXITCODE -ne 0) {
      Write-Host "Standalone backend npm install failed!" -ForegroundColor Red
      exit 1
    }
  }
  Write-Host "  Dependencies ready." -ForegroundColor Green
} else {
  Write-Host "[2/8] Skipping dependency check (-SkipInstall)." -ForegroundColor DarkGray
}

# 3. Build all shared packages & microservices cleanly
Write-Host "[3/8] Building shared engine packages & all 13 microservices..." -ForegroundColor Cyan
npm.cmd run services:build
if ($LASTEXITCODE -ne 0) {
  Write-Host "Build failed!" -ForegroundColor Red
  exit 1
}
Write-Host "  Building standalone backend/ (catalog-sync-worker + catalog-search-service)..." -ForegroundColor Cyan
npm.cmd --prefix backend run build
if ($LASTEXITCODE -ne 0) {
  Write-Host "Standalone backend build failed!" -ForegroundColor Red
  exit 1
}

# 4. Run catalog-search-service automated validation harness (in-process, 5 scenarios)
if (-not $SkipValidation) {
  Write-Host ""
  Write-Host "[4/8] Validating catalog-search-service (5 scenarios incl. fault isolation)..." -ForegroundColor Cyan
  npm.cmd run catalogsearch:validate
  if ($LASTEXITCODE -ne 0) {
    Write-Host "catalog-search-service validation failed!" -ForegroundColor Red
    exit 1
  }
} else {
  Write-Host "[4/8] Skipping catalog-search-service validation (-SkipValidation)." -ForegroundColor DarkGray
}

# 5. Start local Firestore Emulator (:8089) + GCP Cloud Pub/Sub Emulator (:8099)
Write-Host ""
Write-Host "[5/8] Ensuring Firestore (:8089) & GCP Pub/Sub (:8099) Emulators are running..." -ForegroundColor Cyan
if ($RestartEmulators) {
  Write-Host "  Restarting local Firebase Emulators (-RestartEmulators)..." -ForegroundColor Yellow
  foreach ($ep in @(8089, 8099, 4000)) {
    $econns = Get-NetTCPConnection -LocalPort $ep -State Listen -ErrorAction SilentlyContinue
    foreach ($ec in $econns) {
      Stop-Process -Id $ec.OwningProcess -Force -ErrorAction SilentlyContinue
    }
  }
  Start-Sleep -Seconds 1
}
$emulatorListening = Get-NetTCPConnection -LocalPort 8089 -State Listen -ErrorAction SilentlyContinue
$pubsubListening = Get-NetTCPConnection -LocalPort 8099 -State Listen -ErrorAction SilentlyContinue
if (-not $emulatorListening) {
  $emuOut = Join-Path $LogDir "firebase-emulators.out.log"
  $emuErr = Join-Path $LogDir "firebase-emulators.err.log"
  $jdk25 = "C:\Program Files\Eclipse Adoptium\jdk-25.0.5.10002-hotspot"
  if (Test-Path $jdk25) {
    $env:JAVA_HOME = $jdk25
    $env:PATH = "$jdk25\bin;$env:PATH"
  } else {
    Write-Host "  Temurin JDK 25 not found at default path; using system JAVA_HOME/PATH." -ForegroundColor Yellow
  }
  Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c", "npx.cmd firebase-tools emulators:start --only firestore,pubsub --project $ProjectId --config infra/firebase.json" `
    -WorkingDirectory $RepoRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $emuOut `
    -RedirectStandardError $emuErr | Out-Null

  Write-Host "  Waiting for Firestore (127.0.0.1:8089) & Pub/Sub (127.0.0.1:8099) Emulators..." -ForegroundColor Yellow
  $emuReady = $false
  for ($i = 0; $i -lt 35; $i++) {
    $fsUp = Get-NetTCPConnection -LocalPort 8089 -State Listen -ErrorAction SilentlyContinue
    $psUp = Get-NetTCPConnection -LocalPort 8099 -State Listen -ErrorAction SilentlyContinue
    if ($fsUp -and $psUp) {
      $emuReady = $true
      $pubsubListening = $psUp
      break
    }
    Start-Sleep -Seconds 1
  }
  if (-not $emuReady) {
    # Fallback check if Firestore started but Pub/Sub did not
    if (-not (Get-NetTCPConnection -LocalPort 8089 -State Listen -ErrorAction SilentlyContinue)) {
      Write-Host "  Firestore Emulator did not start on 127.0.0.1:8089. Check $emuErr" -ForegroundColor Red
      exit 1
    }
    Write-Host "  Firestore Emulator running on 127.0.0.1:8089 (Pub/Sub Emulator unavailable — falling back to durable Firestore queue)." -ForegroundColor Yellow
  } else {
    Write-Host "  Firestore (:8089) & GCP Pub/Sub (:8099) Emulators running hidden (logs: $emuOut)." -ForegroundColor Green
  }
} else {
  if ($pubsubListening) {
    Write-Host "  Firestore (:8089) & GCP Pub/Sub (:8099) Emulators already running." -ForegroundColor Green
  } else {
    Write-Host "  Firestore Emulator already running on 127.0.0.1:8089 without Pub/Sub (:8099). Pass -RestartEmulators to boot Pub/Sub Emulator too (falling back to durable Firestore queue)." -ForegroundColor Yellow
  }
}

# 6. Run Firestore base seed (platform & preference catalog)
Write-Host ""
Write-Host "[6/8] Seeding Firestore Emulator (base platform & preference config)..." -ForegroundColor Cyan
$env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8089"
$env:GCP_PROJECT_ID = $ProjectId
node infra/seed-firestore.mjs
if ($LASTEXITCODE -ne 0) {
  Write-Host "Base seed failed!" -ForegroundColor Red
  exit 1
}

# 7. Launch all microservices pointing strictly to Firestore Emulator (+ Pub/Sub Emulator when running)
Write-Host ""
Write-Host "[7/8] Launching all 13 microservices..." -ForegroundColor Cyan
$env:DB_PROVIDER = "firestore"
if ($pubsubListening) {
  $env:QUEUE_PROVIDER = "gcp_pubsub"
  $env:PUBSUB_EMULATOR_HOST = "127.0.0.1:8099"
  $env:QUEUE_DISABLE_LOCAL_POLLER = "true"
  Write-Host "  Async Queue Broker: GCP Cloud Pub/Sub Emulator (127.0.0.1:8099, push subscriptions + DLQ)" -ForegroundColor Green
} else {
  $env:QUEUE_PROVIDER = "database"
  Remove-Item Env:PUBSUB_EMULATOR_HOST -ErrorAction SilentlyContinue
  $env:QUEUE_DISABLE_LOCAL_POLLER = "false"
  Write-Host "  Async Queue Broker: Durable Firestore Queue (with retries + DLQ)" -ForegroundColor Yellow
}
$env:FAMILY_SERVICE_URL = "http://localhost:8091"
$env:MEDICAL_SERVICE_URL = "http://localhost:8082"
$env:AI_CART_SERVICE_URL = "http://localhost:8083"
$env:NOTIFICATION_SERVICE_URL = "http://localhost:8088"
$env:CATALOG_SEARCH_SERVICE_URL = "http://localhost:8092"
$env:CARE_BRAIN_SERVICE_URL = "http://localhost:8093"
$env:COST_ENGINE_SERVICE_URL = "http://localhost:8094"
$env:FLYWHEEL_SERVICE_URL = "http://localhost:8095"
$env:CACHE_TTL_SECONDS = "1800"
$env:ADAPTER_MODE = $AdapterMode
# Explicitly reset or apply SIMULATE_FAILURE so old session env vars don't linger
$env:SIMULATE_FAILURE = $SimulateFailure
if ($SimulateFailure) {
  Write-Host "  Fault simulation ENABLED: SIMULATE_FAILURE=$SimulateFailure" -ForegroundColor Yellow
}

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
  Write-Host "  Started $Name (:$Port)" -ForegroundColor Green
}

Start-Svc -Name "family-service" -Entry "services/family-service/dist/index.js" -Port "8091"
Start-Svc -Name "medical-service" -Entry "services/medical-service/dist/index.js" -Port "8082"
Start-Svc -Name "ai-cart-service" -Entry "services/ai-cart-service/dist/index.js" -Port "8083"
Start-Svc -Name "catalog-service" -Entry "services/catalog-service/dist/index.js" -Port "8084"
Start-Svc -Name "onboarding-service" -Entry "services/onboarding-service/dist/index.js" -Port "8085"
Start-Svc -Name "recommendation-service" -Entry "services/recommendation-service/dist/index.js" -Port "8086"
Start-Svc -Name "comparison-service" -Entry "services/comparison-service/dist/index.js" -Port "8087"
Start-Svc -Name "notification-service" -Entry "services/notification-service/dist/index.js" -Port "8088"
Start-Svc -Name "catalog-search-service" -Entry "services/catalog-search-service/dist/server.js" -Port "8092"
Start-Svc -Name "care-brain-service" -Entry "services/care-brain-service/dist/index.js" -Port "8093"
Start-Svc -Name "cost-engine-service" -Entry "services/cost-engine-service/dist/index.js" -Port "8094"
Start-Svc -Name "flywheel-service" -Entry "services/flywheel-service/dist/index.js" -Port "8095"
Start-Svc -Name "api-gateway" -Entry "services/api/dist/index.js" -Port "8080"

# Only seed & sync standalone backend/ if Firestore isn't already populated (keeps sync service untouched!)
$env:FIREBASE_PROJECT_ID = $ProjectId
$env:GCP_PROJECT_ID = $ProjectId
$env:CATALOG_SEARCH_PORT = "4010"
$env:SYNC_WORKER_PORT = "4011"
$env:SYNC_PINCODES = "560066,576106"
$checkPopulated = node -e "const { Firestore } = require('@google-cloud/firestore'); const { buildValidationCatalogItems } = require('./backend/dist/shared/src/validationCatalog.js'); const expected = buildValidationCatalogItems().map((x) => x.id); const db = new Firestore({ projectId: process.env.FIREBASE_PROJECT_ID }); Promise.all([db.collection('catalog_items').get(), db.collection('catalog_offers').get(), db.collection('platform_serviceability').get()]).then(([i, o, s]) => { const ids = new Set(i.docs.map((d) => d.id)); const missingCurated = expected.filter((id) => !ids.has(id)).length; console.log(JSON.stringify({ items: i.size, expectedItems: expected.length, missingCurated, offers: o.size, serv: s.size })); }).catch(() => console.log(JSON.stringify({ items: 0, expectedItems: expected.length, missingCurated: expected.length, offers: 0, serv: 0 })));" | ConvertFrom-Json
if ($SimulateFailure -or $checkPopulated.missingCurated -gt 0 -or $checkPopulated.items -lt $checkPopulated.expectedItems -or $checkPopulated.offers -lt 40 -or $checkPopulated.serv -lt 14) {
  Write-Host "  Seeding curated catalog items ($($checkPopulated.missingCurated) new) & syncing serviceability (560066 & 576106)..." -ForegroundColor Cyan
  $env:SYNC_JITTER_MIN_MS = "0"
  $env:SYNC_JITTER_MAX_MS = "0"
  node backend/dist/shared/src/seed.js | Out-Null
  node backend/dist/catalog-sync-worker/src/syncOnce.js | Out-Null
  $env:SYNC_JITTER_MIN_MS = "1500"
  $env:SYNC_JITTER_MAX_MS = "4000"
} else {
  Write-Host "  Catalog already populated ($($checkPopulated.items) items, all $($checkPopulated.expectedItems) curated present, $($checkPopulated.offers) offers, $($checkPopulated.serv) serviceability rules) — skipping seed & sync." -ForegroundColor Green
  $env:SYNC_JITTER_MIN_MS = "1500"
  $env:SYNC_JITTER_MAX_MS = "4000"
}
# Seed rich Papa & Amma E2E test dataset AFTER catalog sync so verified multi-store offers stay intact
if (-not $SkipTestData) {
  Write-Host "  Seeding rich Papa & Amma E2E test data into Firestore (infra/seed-test-data.mjs)..." -ForegroundColor Cyan
  node infra/seed-test-data.mjs
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Rich E2E test data seed failed!" -ForegroundColor Red
    exit 1
  }
} else {
  Write-Host "  Skipped E2E test data seed (-SkipTestData)." -ForegroundColor DarkGray
}
Start-Svc -Name "standalone-catalog-search" -Entry "backend/dist/catalog-search-service/src/server.js" -Port "4010"
if ($EnableCronSync) {
  Start-Svc -Name "standalone-catalog-sync-worker" -Entry "backend/dist/catalog-sync-worker/src/server.js" -Port "4011"
} else {
  Write-Host "  Paused standalone-catalog-sync-worker cron (real prices come from Live Agent; pass -EnableCronSync for partner feeds)." -ForegroundColor DarkGray
}

# Wait for API Gateway health check
Write-Host "  Waiting for API Gateway on http://localhost:8080/health..." -ForegroundColor Yellow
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
if (-not $ready) {
  Write-Host "API Gateway did not start. Check infra/logs/api-gateway.err.log" -ForegroundColor Red
  exit 1
}

# Provision Pub/Sub Emulator topics, DLQs & push subscriptions once microservices are listening
if ($pubsubListening) {
  Write-Host "  Provisioning GCP Pub/Sub Emulator topics, DLQs & push subscriptions..." -ForegroundColor Cyan
  node infra/setup-pubsub-emulator.mjs
  if ($LASTEXITCODE -ne 0) {
    Write-Host "  Warning: Pub/Sub Emulator topic setup reported an error." -ForegroundColor Yellow
  }
}

# 8. Verify ALL endpoints end-to-end via API Gateway
$endpoints = @(
  "http://localhost:8080/v1/family",
  "http://localhost:8080/v1/coordinators",
  "http://localhost:8080/v1/rules",
  "http://localhost:8080/v1/bills",
  "http://localhost:8080/v1/bills/accounts",
  "http://localhost:8080/v1/records",
  "http://localhost:8080/v1/records/symptoms",
  "http://localhost:8080/v1/records/emergency/fam_papa",
  "http://localhost:8080/v1/records/emergency/fam_amma",
  "http://localhost:8080/v1/carts",
  "http://localhost:8080/v1/voice-notes",
  "http://localhost:8080/v1/orders",
  "http://localhost:8080/v1/notifications",
  "http://localhost:8080/v1/catalog/platforms",
  "http://localhost:8080/v1/catalog-search/health",
  "http://localhost:8080/v1/recommendations/defaults",
  "http://localhost:8080/v1/recommendations/pantry-guardrails",
  "http://localhost:8080/v1/compare/generic-swaps",
  "http://localhost:8080/v1/cost/generics",
  "http://localhost:8080/v1/flywheel/calibration",
  "http://localhost:8080/v1/flywheel/promotions",
  "http://localhost:8080/v1/queues/health"
)

Write-Host ""
Write-Host "[8/8] Verifying all endpoints via API Gateway..." -ForegroundColor Cyan
$failCount = 0
foreach ($url in $endpoints) {
  try {
    $res = Invoke-RestMethod -Uri $url -TimeoutSec 5
    if ($res.ok) {
      Write-Host "  [OK]   $url" -ForegroundColor Green
    } else {
      Write-Host "  [WARN] $url" -ForegroundColor Yellow
    }
  } catch {
    $failCount++
    Write-Host "  [FAIL] $url -> $($_.Exception.Message)" -ForegroundColor Red
  }
}

# Live Async Queue + Idempotency Replay smoke test (via API Gateway -> Flywheel Queue / Pub/Sub)
try {
  $idemSmokeKey = "setup-smoke-" + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  $fwBody = @{
    eventType = "stock_outcome"
    clientEventId = $idemSmokeKey
    payload = @{ storeKey = "tata_1mg"; inStock = $true; itemName = "Setup Smoke Verification" }
  } | ConvertTo-Json -Depth 4
  $fwHeaders = @{ "Idempotency-Key" = $idemSmokeKey }
  $fw1 = Invoke-WebRequest -Uri "http://localhost:8080/v1/flywheel/events" -Method Post -ContentType "application/json" -Headers $fwHeaders -Body $fwBody -UseBasicParsing -TimeoutSec 6
  $fw2 = Invoke-WebRequest -Uri "http://localhost:8080/v1/flywheel/events" -Method Post -ContentType "application/json" -Headers $fwHeaders -Body $fwBody -UseBasicParsing -TimeoutSec 6
  $replayedHdr = $fw2.Headers["Idempotency-Replayed"]
  $fw1Json = $fw1.Content | ConvertFrom-Json
  $jobId = $fw1Json.data.jobs[0].jobId
  Start-Sleep -Milliseconds 900
  $jobRes = Invoke-RestMethod -Uri "http://localhost:8080/v1/flywheel/queue/jobs/$jobId" -TimeoutSec 5
  if ($fw1.StatusCode -eq 202 -and $replayedHdr -eq "true" -and $jobRes.data.job.status -eq "completed") {
    $brokerMode = if ($pubsubListening) { "GCP Pub/Sub Emulator push" } else { "Durable Firestore queue" }
    Write-Host "  [OK]   Async Queue + Idempotency ($brokerMode -> job completed, duplicate replayed=true)" -ForegroundColor Green
  } else {
    Write-Host "  [WARN] Async Queue + Idempotency (status=$($fw1.StatusCode), replayed=$replayedHdr, job=$($jobRes.data.job.status))" -ForegroundColor Yellow
  }
} catch {
  $failCount++
  Write-Host "  [FAIL] Async Queue + Idempotency smoke test -> $($_.Exception.Message)" -ForegroundColor Red
}

# Live catalog-search smoke tests (Hinglish + Smart Swap, and unknown item fallback URLs)
try {
  $searchBody = @{
    rawQuery = "2 kg palak aur Telma 40 khatam ho raha hai"
    pincode = "560038"
    householdRules = @("low_sodium")
    activeConditions = @("Low Iron", "BP / Hypertension")
  } | ConvertTo-Json
  $sRes = Invoke-RestMethod -Uri "http://localhost:8080/v1/catalog-search" -Method Post -ContentType "application/json" -Body $searchBody -TimeoutSec 6
  if ($sRes.ok -and $sRes.data.summary.totalIntents -ge 2) {
    $deg = if ($sRes.data.summary.degradedPlatforms.Count -gt 0) { ", degraded=$($sRes.data.summary.degradedPlatforms -join ',')" } else { "" }
    Write-Host "  [OK]   POST /v1/catalog-search (Hinglish: $($sRes.data.summary.totalIntents) intents, src=$($sRes.data.summary.dataSource), cacheHits=$($sRes.data.summary.cacheHits), misses=$($sRes.data.summary.cacheMisses), $($sRes.data.summary.totalLatencyMs)ms$deg)" -ForegroundColor Green
  } else {
    Write-Host "  [WARN] POST /v1/catalog-search (Hinglish)" -ForegroundColor Yellow
  }
} catch {
  $failCount++
  Write-Host "  [FAIL] POST /v1/catalog-search (Hinglish) -> $($_.Exception.Message)" -ForegroundColor Red
}

if (-not $SimulateFailure) {
  try {
    $cacheBody = @{
      rawQuery = "2 kg palak aur Telma 40 khatam ho raha hai"
      pincode = "560038"
      householdRules = @("low_sodium")
      activeConditions = @("Low Iron", "BP / Hypertension")
    } | ConvertTo-Json
    $cRes = Invoke-RestMethod -Uri "http://localhost:8080/v1/catalog-search" -Method Post -ContentType "application/json" -Body $cacheBody -TimeoutSec 6
    if ($cRes.ok -and $cRes.data.summary.cacheHits -ge 2) {
      Write-Host "  [OK]   POST /v1/catalog-search (Repeat search -> Firestore CACHE HIT: $($cRes.data.summary.cacheHits)/$($cRes.data.summary.totalIntents) in $($cRes.data.summary.totalLatencyMs)ms)" -ForegroundColor Green
    } else {
      Write-Host "  [WARN] POST /v1/catalog-search (Expected cache hits, got $($cRes.data.summary.cacheHits))" -ForegroundColor Yellow
    }
  } catch {
    $failCount++
    Write-Host "  [FAIL] POST /v1/catalog-search (Cache hit test) -> $($_.Exception.Message)" -ForegroundColor Red
  }
}

try {
  $fallbackBody = @{
    rawQuery = "dragonfruit, rare ayurvedic syrup"
    pincode = "560038"
  } | ConvertTo-Json
  $fRes = Invoke-RestMethod -Uri "http://localhost:8080/v1/catalog-search" -Method Post -ContentType "application/json" -Body $fallbackBody -TimeoutSec 6
  if ($fRes.ok -and $fRes.data.summary.catalogMisses -ge 1) {
    Write-Host "  [OK]   POST /v1/catalog-search (Fallback: $($fRes.data.summary.catalogMisses) miss(es) w/ deep links)" -ForegroundColor Green
  } else {
    Write-Host "  [WARN] POST /v1/catalog-search (Fallback)" -ForegroundColor Yellow
  }
} catch {
  $failCount++
  Write-Host "  [FAIL] POST /v1/catalog-search (Fallback) -> $($_.Exception.Message)" -ForegroundColor Red
}

# Check mobile .env LAN URL vs active IPv4 (helpful for phone testing)
$mobileEnv = Join-Path $RepoRoot "apps\mobile\.env"
if (Test-Path $mobileEnv) {
  $envLine = Select-String -Path $mobileEnv -Pattern "^EXPO_PUBLIC_API_BASE_URL=" | Select-Object -First 1
  if ($envLine) {
    $configuredUrl = ($envLine.Line -split "=", 2)[1].Trim()
    $ipMatch = ipconfig | Select-String -Pattern "IPv4 Address.*:\s*([0-9]+\.[0-9]+\.[0-9]+\.[0-9]+)" | Select-Object -First 1
    if ($ipMatch -and $ipMatch.Matches.Count -gt 0) {
      $currentIp = $ipMatch.Matches[0].Groups[1].Value
      if ($configuredUrl -notmatch [regex]::Escape($currentIp)) {
        Write-Host ""
        Write-Host "  [TIP] apps/mobile/.env has $configuredUrl, PC IPv4 is $currentIp" -ForegroundColor Yellow
      }
    }
  }
}

# Optional: start Expo Metro if requested and port 8081 is free
if ($StartExpo) {
  $expoListening = Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue
  if (-not $expoListening) {
    Write-Host ""
    Write-Host "Starting Expo Metro bundler in a new window..." -ForegroundColor Cyan
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$RepoRoot'; npm.cmd run mobile"
  } else {
    Write-Host ""
    Write-Host "Expo Metro already running on :8081 (press 'r' in Expo terminal to reload)." -ForegroundColor DarkCyan
  }
}

# Optional: open Firestore Emulator UI
if ($OpenUI) {
  Start-Process "http://localhost:4000"
}

if (-not (Get-NetTCPConnection -LocalPort 8089 -State Listen -ErrorAction SilentlyContinue)) {
  $failCount += 3
  Write-Host "  [FAIL] Firestore Emulator (127.0.0.1:8089) stopped unexpectedly! Check $LogDir\firebase-emulators.err.log" -ForegroundColor Red
} else {
  try {
    $standaloneHealth = Invoke-RestMethod -Uri "http://localhost:4010/api/v1/health" -TimeoutSec 8
    if ($standaloneHealth.ok) {
      Write-Host "  [OK]   GET http://localhost:4010/api/v1/health (status=$($standaloneHealth.status), adapters=$($standaloneHealth.adapters.Count), pins=560066/576107)" -ForegroundColor Green
    } else {
      Write-Host "  [WARN] GET http://localhost:4010/api/v1/health" -ForegroundColor Yellow
    }
  } catch {
    $failCount++
    Write-Host "  [FAIL] GET http://localhost:4010/api/v1/health -> $($_.Exception.Message)" -ForegroundColor Red
  }

  try {
    $sb = @{ rawQuery = "2 kg palak aur Telma 40 khatam ho raha hai"; pincode = "560066"; activeConditions = @("Low Iron", "BP") } | ConvertTo-Json
    $sr = Invoke-RestMethod -Uri "http://localhost:4010/api/v1/search" -Method Post -ContentType "application/json" -Body $sb -TimeoutSec 8
    if ($sr.ok -and $sr.data.summary.catalogHits -eq 2) {
      Write-Host "  [OK]   POST http://localhost:4010/api/v1/search (560066/blr-east: 2 hits, $($sr.data.summary.totalLatencyMs)ms)" -ForegroundColor Green
    } else {
      Write-Host "  [WARN] POST http://localhost:4010/api/v1/search" -ForegroundColor Yellow
    }
  } catch {
    $failCount++
    Write-Host "  [FAIL] POST http://localhost:4010/api/v1/search -> $($_.Exception.Message)" -ForegroundColor Red
  }

  if ($EnableCronSync) {
    try {
      $workerHealth = Invoke-RestMethod -Uri "http://localhost:4011/api/v1/health" -TimeoutSec 8
      if ($workerHealth.ok) {
        Write-Host "  [OK]   GET http://localhost:4011/api/v1/health (cron active: med=$($workerHealth.schedules.medicines), groc=$($workerHealth.schedules.groceries))" -ForegroundColor Green
      } else {
        Write-Host "  [WARN] GET http://localhost:4011/api/v1/health" -ForegroundColor Yellow
      }
    } catch {
      $failCount++
      Write-Host "  [FAIL] GET http://localhost:4011/api/v1/health -> $($_.Exception.Message)" -ForegroundColor Red
    }
  } else {
    Write-Host "  [SKIP] Cron sync worker paused by default (pass -EnableCronSync for partner APIs)." -ForegroundColor DarkGray
  }
}

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Cyan
if ($failCount -eq 0) {
  Write-Host "  ALL SERVICES UP & VERIFIED (0 failures)" -ForegroundColor Green
} else {
  Write-Host "  STARTED WITH $failCount FAILURE(S) — check $LogDir" -ForegroundColor Red
}
Write-Host "  API Gateway:        http://localhost:8080" -ForegroundColor White
Write-Host "  Queues Health:      http://localhost:8080/v1/queues/health ($(if ($pubsubListening) { 'GCP Pub/Sub Emulator :8099' } else { 'Durable Firestore Queue' }))" -ForegroundColor White
Write-Host "  Catalog Search:     http://localhost:8080/v1/catalog-search/health ($AdapterMode)" -ForegroundColor White
Write-Host "  Standalone Search:  http://localhost:4010/api/v1/health (560066 & 576107)" -ForegroundColor White
Write-Host "  Seed Data:          $(if ($SkipTestData) { 'Base config only (-SkipTestData)' } else { 'Papa & Amma + Arjun & Kavya E2E loaded in Firestore' })" -ForegroundColor White
Write-Host "  Sync Worker (Cron): $(if ($EnableCronSync) { 'http://localhost:4011/api/v1/health' } else { 'paused (Live Agent is primary sensor)' })" -ForegroundColor White
Write-Host "  Emulator UI:        http://localhost:4000" -ForegroundColor White
Write-Host "  Start Expo:         npm.cmd run mobile   (or re-run setup.ps1 -StartExpo)" -ForegroundColor Green
Write-Host "  Logs:               $LogDir" -ForegroundColor DarkGray
Write-Host "  Fault test mode:    powershell -ExecutionPolicy Bypass -File infra/start-local.ps1 -SimulateFailure blinkit" -ForegroundColor DarkGray
Write-Host "=====================================================" -ForegroundColor Cyan
