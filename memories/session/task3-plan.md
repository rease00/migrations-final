# Task 3 — Database + Auth Conversion Plan

## Status Overview (out of 17 listed files)
- Already converted (✅): 10 files
- Needs conversion (❌): 7 files

### ✅ Already Converted (no action needed)
1. `frontend/app/routes/api.auth.ts`
2. `frontend/app/routes/api.v2.billing.ts`
3. `frontend/app/routes/api.v2.voiceClone.ts`
4. `frontend/app/routes/helpers/billingHelpers.ts`
5. `frontend/app/routes/helpers/billingWebhook.ts`
6. `apps/studio/app/routes/api.auth.ts`
7. `apps/studio/app/routes/api.v2.voiceClone.ts`
8. `apps/studio/app/routes/helpers/billingHelpers.ts`
9. `apps/studio/app/routes/helpers/billingWebhook.ts`
10. `apps/studio/src/services/signupBonusService.ts`
11. `frontend/src/services/signupBonusService.ts`

### ❌ Still Needs Conversion
**Simple (1 query each):**
1. `frontend/app/routes/api.v2.tts.ts` — monthlyTokens insert+onConflictDoUpdate
2. `apps/studio/app/routes/api.v2.tts.ts` — monthlyTokens insert+onConflictDoUpdate

**Moderate:**
3. `apps/studio/app/routes/api.v2.billing.ts` — 4 Drizzle queries (2 tx, 1 select, 1 update)

**Very Complex:**
4. `frontend/app/routes/api.v2.admin.ts` — 20+ Drizzle queries
5. `apps/studio/app/routes/api.v2.admin.ts` — 20+ Drizzle queries

**Service Files:**
6. `frontend/src/server/account/service.ts` — 19 Drizzle queries
7. `frontend/src/server/billing/service.ts` — ~10 Drizzle queries

### 🔧 Cleanup Tasks
A. Fix `frontend/src/server/auth/better-auth.ts` — drizzleAdapter → native libsql
B. Fix `frontend/src/server/workers/tts-consumer.ts` — Drizzle queries
C. Fix `frontend/src/server/admin/service.ts` — Drizzle imports
D. Remove `drizzle-orm` from `packages/shared/package.json`
E. Create migration script `scripts/migrate-to-native-schema.mjs`
F. Verify no remaining drizzle-orm imports

## Execution Order
1. ✅ queries.ts + types.ts already exist (correct)
2. Handle simple TTS files directly
3. Handle studio billing route directly
4. Spawn sub-agents for admin routes (2 parallel)
5. Spawn sub-agent for service files (account + billing)
6. Handle cleanup tasks directly
7. Final verification pass
