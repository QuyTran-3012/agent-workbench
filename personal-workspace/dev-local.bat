@echo off
rem Run the local web (next dev, hot reload), 4 Studio pg-boss workers (AI script 3, Muse session 1, Muse clips 3, render 2), the prompt crawler and the AI Office Clone worker against the local PostgreSQL 17 service.
rem Edit files under app\src and the browser reloads on save. Close this window or press Ctrl+C to stop web and worker.
rem Needs: Node 22 (nvm), service "postgresql-17" (data on D:\claude-storage-local\postgres), app\.env.
setlocal
set "PORT=3010"
set "PATH=%APPDATA%\nvm\v22.23.4;%PATH%"
cd /d "%~dp0app" || exit /b 1

if not exist ".env" (
  echo [ERROR] app\.env is missing. Copy .env.example to .env and fill it in first.
  exit /b 1
)

rem 0. Stop node processes left over from an earlier run of this project (stale workers share the DB and exhaust its connection slots).
echo Cleaning up old web/worker processes...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -like '*personal-workspace*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"

rem 1. Database: start the Windows service if it is not running (starting a service may need an admin terminal).
sc query postgresql-17 | find "RUNNING" >nul
if errorlevel 1 (
  echo Starting PostgreSQL service postgresql-17...
  net start postgresql-17 >nul 2>&1
  sc query postgresql-17 | find "RUNNING" >nul
  if errorlevel 1 (
    echo [ERROR] Cannot start postgresql-17. Run this file from an admin terminal, or start the service by hand.
    exit /b 1
  )
)
echo Database: postgresql-17 is running.

rem 2. Dependencies, Prisma client and migrations (cheap when nothing changed).
if not exist "node_modules" call npm ci || exit /b 1
call npm run db:generate || exit /b 1
call npm run db:deploy || exit /b 1

rem 3. Studio pg-boss workers, legacy TikTok/main worker, Prompt crawler worker and Web with watch mode.
echo Worker: starting Studio workers in background...
start "Studio AI" /b cmd /c "npm run worker:studio-ai"
start "Studio Muse Session" /b cmd /c "npm run worker:muse-session"
start "Studio Muse Clips" /b cmd /c "npm run worker:muse-clips"
start "Studio Render" /b cmd /c "npm run worker:render"
start "Studio Main (TikTok)" /b cmd /c "npm run worker"
if not "%CIT_DISABLED%"=="1" (
  echo CIT Voice: starting local speech service on port 8001...
  start "CIT Voice" /b powershell -NoProfile -ExecutionPolicy Bypass -File "..\tools\cit-voice.ps1" start
  start "Studio TTS" /b cmd /c "npm run worker:tts"
)
if not "%PROMPT_WORKER_DISABLED%"=="1" (
  echo Worker: starting Prompt crawler worker in background...
  start "Prompt Worker" /b cmd /c "npm run worker:prompts"
)
if not "%AI_OFFICE_CLONE_WORKER_DISABLED%"=="1" (
  echo Worker: starting AI Office Clone worker in background...
  rem The worker exits unless AI_OFFICE_CLONE_WORKER_ENABLED=1; set it only for this process, not for web.
  start "AI Office Clone Worker" /b cmd /c "set AI_OFFICE_CLONE_WORKER_ENABLED=1&& npm run worker:ai-office-clone"
)
echo Web: http://localhost:%PORT%  (hot reload on file save)
rem -H 0.0.0.0 makes the server reachable by IP from other devices on the LAN.
call npx next dev -H 0.0.0.0 -p %PORT%
endlocal
