# CIT Voice Studio local service: setup | start | health. Bind 127.0.0.1 only.
param([Parameter(Mandatory)][ValidateSet('setup','start','health')][string]$Command)
$ErrorActionPreference = 'Stop'
$svc = Join-Path $PSScriptRoot '..\services\cit-voice'
$env:HF_HOME = 'D:\claude-storage-local\cit-voice\hf-cache'
$env:PORT = if ($env:CIT_PORT) { $env:CIT_PORT } else { '8001' }
switch ($Command) {
  'setup'  { New-Item -ItemType Directory -Force $env:HF_HOME | Out-Null; Push-Location $svc; try { uv sync } finally { Pop-Location } }
  'start'  { Push-Location $svc; try { uv run vieneu-stream } finally { Pop-Location } }  # host 127.0.0.1 unless remote access is enabled in CIT settings
  'health' { $r = Invoke-WebRequest "http://127.0.0.1:$($env:PORT)/health" -UseBasicParsing -TimeoutSec 5; "HTTP $($r.StatusCode) $($r.Content)" }
}
