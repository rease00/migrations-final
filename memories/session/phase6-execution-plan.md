# PHASE 6: DB Distribution & Cost Optimization — Execution Plan

## Current State Assessment:
- `config-cache.ts` already exists with full implementation (no need to create new file)
- walletService.ts already uses `BEGIN IMMEDIATE` consistently (no fix needed)
- `vflow-payloads` (binding `R2_BUCKET`) exists in wrangler.jsonc — confirmed orphaned
- AUDIO_BUCKET has 11+ data types stored — needs documentation
- `billing_dunning_events` table doesn't exist — dunning writes silently fail

## Tasks:

### 6a: KV Config Cache Integration
1. Modify `account/service.ts` — Use `getCachedPlanConfigs` for plan config reads
2. Modify `runtimePolicy.ts` — Use `getCachedEngineConfigs` for engine caching

### 6b: R2 Cleanup
1. Remove `vflow-payloads` bucket binding from `wrangler.jsonc`
2. Add AUDIO_BUCKET prefix convention documentation

### 6c: Missing DB Migration
1. Create `0012_dunning_events.sql` migration
2. Verify walletService.ts BEGIN IMMEDIATE consistency (already correct)

## Files to Create:
1. `frontend/drizzle/migrations/0012_dunning_events.sql`

## Files to Modify:
1. `frontend/src/server/account/service.ts`
2. `frontend/src/server/tts/runtimePolicy.ts`
3. `frontend/wrangler.jsonc`
