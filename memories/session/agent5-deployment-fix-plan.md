# Agent 5: Deployment, CI/CD & Environment Fixer — Execution Plan

## Files to modify:
1. `.github/workflows/ci.yml` — rollback job, secrets validation, cf:typegen, KV env config, R2 lifecycle ref
2. `frontend/tsconfig.vite.json` — fix exclude (remove schema.ts exclude)
3. `frontend/tsconfig.ci.json` — **NEW** extends tsconfig.vite.json, includes server code
4. `frontend/src/shared/db/client.ts` — replace process.env with getEnv()
5. `.gitignore` — add backend-dev.env.json
6. `frontend/package.json` — add comments above build scripts
7. `frontend/vitest.config.ts` — increase coverage thresholds to 50%

## Changes (11 total):

### DEP-001: Rollback strategy → ci.yml: add rollback job
### DEP-002: Server code excluded from CI typecheck → tsconfig.vite.json + tsconfig.ci.json
### DEP-003: Raw process.env in client.ts → import getEnv
### DEP-004: Empty-string secret validation → ci.yml: validate step
### DEP-005: npm audit blocking → already done (vuln-scan job exists, no continue-on-error)
### DEP-006: backend-dev.env.json → gitignore + example already done
### DEP-007: Overlapping build scripts → package.json comments
### DEP-008: cf:typegen → already in package.json, add to ci.yml
### DEP-009: Staging KV preview_id → ci.yml env-specific KV
### DEP-010: R2 lifecycle → ci.yml reference step
### DEP-011: Coverage thresholds → vitest.config.ts to 50%
