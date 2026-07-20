param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("start", "stop", "restart", "status", "install-autostart", "uninstall-autostart")]
  [string]$Action
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$HealthUrl = "http://127.0.0.1:17890/api/status"
$DataDir = Join-Path $env:LOCALAPPDATA "CodexWeixinBridge"
$StopFile = Join-Path $DataDir "stop.request"
$TaskName = "CodexWeixinBridge"
$RunKey = "HKCU\Software\Microsoft\Windows\CurrentVersion\Run"

function Get-NodePath {
  $command = Get-Command node -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }
  $bundled = Join-Path $env:USERPROFILE ".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
  if (Test-Path -LiteralPath $bundled) { return $bundled }
  throw "Node.js 22+ was not found."
}

function Test-Service {
  try {
    $response = Invoke-RestMethod -Uri $HealthUrl -Method Get -TimeoutSec 2
    return $response.ok -eq $true
  } catch { return $false }
}

function Start-ServiceProcess {
  if (Test-Service) { Write-Output "Weixin Bridge is already running."; return }
  $entry = Join-Path $ProjectRoot "dist\service-main.js"
  if (-not (Test-Path -LiteralPath $entry)) { throw "Service is not built. Run pnpm build and pnpm build:web first." }
  New-Item -ItemType Directory -Force $DataDir | Out-Null
  Remove-Item -LiteralPath $StopFile -Force -ErrorAction SilentlyContinue
  $logs = Join-Path $DataDir "logs"
  New-Item -ItemType Directory -Force $logs | Out-Null
  Start-Process -FilePath (Get-NodePath) -ArgumentList @($entry) -WorkingDirectory $ProjectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logs "service.out.log") -RedirectStandardError (Join-Path $logs "service.err.log")
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 300
    if (Test-Service) { Write-Output "Weixin Bridge started: http://127.0.0.1:17890"; return }
  }
  throw "Service startup timed out. Check $logs."
}

function Stop-ServiceProcess {
  if (-not (Test-Service)) { Write-Output "Weixin Bridge is not running."; return }
  New-Item -ItemType Directory -Force $DataDir | Out-Null
  Set-Content -LiteralPath $StopFile -Value "stop" -Encoding Ascii
  for ($i = 0; $i -lt 120; $i++) {
    Start-Sleep -Milliseconds 500
    if (-not (Test-Service)) { Write-Output "Weixin Bridge stopped."; return }
  }
  throw "Service did not stop gracefully within 60 seconds."
}

switch ($Action) {
  "start" { Start-ServiceProcess }
  "stop" { Stop-ServiceProcess }
  "restart" { Stop-ServiceProcess; Start-ServiceProcess }
  "status" {
    if (Test-Service) { Write-Output "RUNNING http://127.0.0.1:17890"; exit 0 }
    Write-Output "STOPPED"; exit 1
  }
  "install-autostart" {
    $startBat = Join-Path $ProjectRoot "start.bat"
    & reg.exe ADD $RunKey /v $TaskName /t REG_SZ /d "`"$startBat`"" /f | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "Failed to register current-user autostart." }
  }
  "uninstall-autostart" {
    & reg.exe DELETE $RunKey /v $TaskName /f | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "Failed to remove current-user autostart." }
  }
}
