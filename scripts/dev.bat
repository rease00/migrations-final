@echo off
REM ============================================================
REM V-Flow AI Dev Server Launcher
REM Sets env vars from .env.local and starts react-router dev
REM ============================================================
cd /d "%~dp0..\frontend"

REM Read .env.local from parent dir and set each variable
for /f "usebackq tokens=1,* delims==" %%a in ("%~dp0..\.env.local") do (
  if not "%%a"=="" (
    set "%%a=%%b"
  )
)

REM Ensure dev Turnstile keys
set TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
set TURNSTILE_SITE_KEY=1x0000000000000000000000AA
set VITE_TURNSTILE_SITE_KEY=1x0000000000000000000000AA
set NODE_ENV=development

REM Mirror TURSO_DB_AUTH_TOKEN to TURSO_DB_TOKEN if not set
if "%TURSO_DB_TOKEN%"=="" set "TURSO_DB_TOKEN=%TURSO_DB_AUTH_TOKEN%"

echo.
echo === V-Flow AI Dev Server ===
echo TURSO_DB_URL: %TURSO_DB_URL%
echo TURSO_DB_TOKEN: %TURSO_DB_TOKEN:~0,20%...
echo BETTER_AUTH_SECRET: SET
echo NODE_ENV: %NODE_ENV%
echo.

npx --yes react-router dev --host 127.0.0.1
