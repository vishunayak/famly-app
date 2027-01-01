<#
.SYNOPSIS
  One-command setup, build, validate, seed, sync, launch, and verify script for the entire local stack.

.EXAMPLES
  powershell -ExecutionPolicy Bypass -File setup.ps1
  powershell -ExecutionPolicy Bypass -File setup.ps1 -StartExpo -OpenUI
  powershell -ExecutionPolicy Bypass -File setup.ps1 -SimulateFailure blinkit
  powershell -ExecutionPolicy Bypass -File setup.ps1 -SkipInstall -SkipValidation
#>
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

$scriptPath = Join-Path $PSScriptRoot "infra\start-local.ps1"
if (-not (Test-Path $scriptPath)) {
  Write-Host "Could not find $scriptPath" -ForegroundColor Red
  exit 1
}

& $scriptPath `
  -SimulateFailure $SimulateFailure `
  -AdapterMode $AdapterMode `
  -SkipInstall:$SkipInstall `
  -SkipValidation:$SkipValidation `
  -SkipTestData:$SkipTestData `
  -RestartEmulators:$RestartEmulators `
  -EnableCronSync:$EnableCronSync `
  -StartExpo:$StartExpo `
  -OpenUI:$OpenUI
exit $LASTEXITCODE
