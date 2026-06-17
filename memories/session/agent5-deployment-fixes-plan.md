# Agent 5: Deployment, CI/CD & Environment Configuration Fixes

## Files to modify:
1. `frontend/tsconfig.vite.json` — Fix #1
2. `frontend/package.json` — Fix #7
3. `.github/workflows/ci.yml` — Fix #4, #5, #6
4. `frontend/wrangler.jsonc` — Fix #3, #8
5. `frontend/src/server/voiceClone/mode.ts` — Fix #2
6. `frontend/src/server/admin/mode.ts` — Fix #2
7. `frontend/vitest.config.ts` — Fix #10

## Files to note (no changes):
8. `frontend/.github/workflows/ci.yml` — Fix #9 (duplicate, just note it)

## Tasks:
- [x] #1: tsconfig.vite.json — remove server/routes exclusions
- [x] #2: mode.ts files — replace process.env with getEnv()
- [x] #3: wrangler.jsonc — remove empty secrets from vars
- [x] #4: CI — add rollback strategy
- [x] #5: CI — fix npm audit continue-on-error
- [x] #6: CI — replace drizzle-kit push with generate
- [x] #7: package.json — add cf:typegen to build pipeline
- [x] #8: wrangler.jsonc — fix KV preview_id
- [x] #9: Note duplicate CI
- [x] #10: vitest.config.ts — fix coverage thresholds
- [ ] Verify: npx tsc --noEmit --project tsconfig.vite.json
