@echo off
rem Run the local web (next dev, hot reload) and Studio background worker (npm run worker) against the local PostgreSQL 17 service.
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

rem 3. Studio background worker + Prompt crawler worker + Web with watch mode.
echo Worker: starting Studio job queue worker in background...
start "Studio Worker" /b cmd /c "npm run worker"
if not "%PROMPT_WORKER_DISABLED%"=="1" (
  echo Worker: starting Prompt crawler worker in background...
  start "Prompt Worker" /b cmd /c "npm run worker:prompts"
)
echo Web: http://localhost:%PORT%  (hot reload on file save)
rem -H 0.0.0.0 makes the server reachable by IP from other devices on the LAN.
call npx next dev -H 0.0.0.0 -p %PORT%
endlocal
