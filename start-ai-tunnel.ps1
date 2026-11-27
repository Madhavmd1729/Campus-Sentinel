$ErrorActionPreference = 'Stop'

$projectRoot = $PSScriptRoot
$aiRoot = Join-Path $projectRoot 'ai-service'
$python = Join-Path $aiRoot '.venv\Scripts\python.exe'
$cloudflared = Join-Path $projectRoot 'tools\cloudflared\cloudflared.exe'
$localEnv = Join-Path $aiRoot '.env.tunnel'
$logDir = Join-Path $aiRoot 'logs'
$stdoutLog = Join-Path $logDir 'ai-service.out.log'
$stderrLog = Join-Path $logDir 'ai-service.err.log'

foreach ($requiredFile in @($python, $cloudflared, $localEnv)) {
  if (-not (Test-Path -LiteralPath $requiredFile)) {
    throw "Required file not found: $requiredFile"
  }
}

# Load only this launcher's local KEY=VALUE settings into the child processes.
foreach ($line in Get-Content -LiteralPath $localEnv) {
  $trimmed = $line.Trim()
  if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
  $parts = $trimmed.Split('=', 2)
  if ($parts.Count -ne 2 -or -not $parts[0].Trim()) {
    throw "Invalid line in $localEnv"
  }
  [Environment]::SetEnvironmentVariable($parts[0].Trim(), $parts[1].Trim(), 'Process')
}

New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$aiProcess = $null

try {
  Write-Host 'Starting Campus Sentinel AI service...'
  $aiProcess = Start-Process -FilePath $python `
    -ArgumentList '-m', 'uvicorn', 'api.main:app', '--host', '127.0.0.1', '--port', '8000' `
    -WorkingDirectory $aiRoot `
    -RedirectStandardOutput $stdoutLog `
    -RedirectStandardError $stderrLog `
    -WindowStyle Hidden `
    -PassThru

  $ready = $false
  for ($attempt = 1; $attempt -le 60; $attempt++) {
    if ($aiProcess.HasExited) {
      throw "AI service exited during startup. See $stderrLog"
    }
    try {
      $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/health' -TimeoutSec 2
      if ($health.status -eq 'ok') { $ready = $true; break }
    } catch {
      Start-Sleep -Seconds 2
    }
  }
  if (-not $ready) { throw "AI service did not become healthy. See $stderrLog" }

  Write-Host ''
  Write-Host 'AI service is healthy.' -ForegroundColor Green
  Write-Host 'Starting the free Cloudflare Quick Tunnel...'
  Write-Host 'Copy the https://...trycloudflare.com URL shown below into Render as AI_SERVICE_URL.' -ForegroundColor Cyan
  Write-Host 'Keep this window open while the deployed project uses AI.' -ForegroundColor Yellow
  Write-Host ''

  & $cloudflared tunnel --url http://127.0.0.1:8000 --no-autoupdate
} finally {
  if ($aiProcess -and -not $aiProcess.HasExited) {
    Stop-Process -Id $aiProcess.Id -Force -ErrorAction SilentlyContinue
  }
}
