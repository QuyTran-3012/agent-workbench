# CIT Voice Studio local service: setup | start | health. Bind 127.0.0.1 only.
param([Parameter(Mandatory)][ValidateSet('setup','start','health')][string]$Command)
$ErrorActionPreference = 'Stop'
$svc = Join-Path $PSScriptRoot '..\services\cit-voice'
$storageLocal = if ($env:CLAUDE_STORAGE_LOCAL) { $env:CLAUDE_STORAGE_LOCAL } else { 'D:\claude-storage-local' }
$env:HF_HOME = Join-Path $storageLocal 'cit-voice\hf-cache'
$env:PORT = if ($env:CIT_PORT) { $env:CIT_PORT } else { '8001' }
switch ($Command) {
  'setup'  { New-Item -ItemType Directory -Force $env:HF_HOME | Out-Null; Push-Location $svc; try { uv sync } finally { Pop-Location } }
  'start'  {
    try {
      $health = Invoke-WebRequest "http://127.0.0.1:$($env:PORT)/health" -UseBasicParsing -TimeoutSec 5
      if ($health.StatusCode -eq 200) { Write-Output 'CIT Voice is already running.'; return }
    } catch { # No service yet: start the project's installed environment below.
    }
    $python = Join-Path $svc '.venv\Scripts\python.exe'
    Push-Location $svc
    try {
      if (Test-Path $python) { & $python -m apps.web_stream }
      else { uv run vieneu-stream }
      if ($LASTEXITCODE -ne 0) { throw "CIT Voice exited with code $LASTEXITCODE" }
    } finally { Pop-Location }
  }  # host 127.0.0.1 unless remote access is enabled in CIT settings
  'health' { $r = Invoke-WebRequest "http://127.0.0.1:$($env:PORT)/health" -UseBasicParsing -TimeoutSec 5; "HTTP $($r.StatusCode) $($r.Content)" }
}
