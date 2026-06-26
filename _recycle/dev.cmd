@echo off
REM Dev server startup with proper env vars
cd /d "%~dp0frontend"

REM Set env vars from root .env.local (skip comment lines)
for /f "usebackq eol=# tokens=1,* delims==" %%a in ("..\.env.local") do (
  set "%%a=%%b"
)

REM Set frontend-specific vars (override root)
for /f "usebackq eol=# tokens=1,* delims==" %%a in (".env.local") do (
  set "%%a=%%b"
)

echo [dev] TURSO_DB_URL set: %TURSO_DB_URL:~0,30%...
echo [dev] BETTER_AUTH_SECRET set: %BETTER_AUTH_SECRET:~0,15%...

REM Run dev server with V8 heap flags
set NODE_OPTIONS=--max-old-space-size=8192 --max-semi-space-size=128
set UV_THREADPOOL_SIZE=16
set NODE_NO_WARNINGS=1
npx.cmd --yes react-router dev --host 127.0.0.1
