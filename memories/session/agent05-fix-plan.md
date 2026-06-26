# Agent 05 — Frontend Scripts Bug Fix Plan

## Fix 1: Consolidate duplicate install/poll scripts
- Add README comment headers to all 11 scripts
- Fix cross-platform compatibility (npm.cmd on Windows)
- Fix check-install.mjs infinite loop (no max attempts)

## Fix 2: Fix poll-install.mjs polling backoff
- Verify backoff algorithm (looks correct — 5s interval, 120 max = 10min)
- Minor: add explanatory comments

## Fix 3: Fix Playwright config for CI
- Fix playwright.smoke.config.ts: default port 3000 → 3100
- Fix playwright.manual.config.ts: default port 3000 → 3100
