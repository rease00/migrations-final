# TASK 3 — Drizzle to Native libsql Migration Todo

## Phase 1: Already Converted Files (verify only)
- [x] packages/shared/src/db/client.ts — native client (already correct)
- [x] packages/shared/src/db/queries.ts — query helpers (already correct)
- [x] packages/shared/src/db/types.ts — type definitions (partially correct)
- [x] apps/studio/app/routes/api.auth.ts — already native
- [x] apps/studio/app/routes/api.v2.voiceClone.ts — already native
- [x] frontend/app/routes/api.v2.voiceClone.ts — already native
- [x] apps/studio/src/services/signupBonusService.ts — already native
- [x] frontend/app/routes/helpers/billingHelpers.ts — already using native Client type, but exports drizzle table aliases
- [x] apps/studio/app/routes/helpers/billingHelpers.ts — similar to above

## Phase 2: Files Needing Conversion
- [ ] frontend/app/routes/api.auth.ts
- [ ] frontend/app/routes/api.v2.billing.ts
- [ ] apps/studio/app/routes/api.v2.billing.ts
- [ ] frontend/app/routes/api.v2.tts.ts
- [ ] apps/studio/app/routes/api.v2.tts.ts
- [ ] frontend/app/routes/api.v2.admin.ts (INCOMPLETE - needs major rewrite)
- [ ] apps/studio/app/routes/api.v2.admin.ts (INCOMPLETE - needs major rewrite)
- [ ] frontend/app/routes/helpers/billingWebhook.ts
- [ ] apps/studio/app/routes/helpers/billingWebhook.ts
- [ ] frontend/src/server/account/service.ts
- [ ] apps/studio/src/server/account/service.ts
- [ ] frontend/src/server/billing/service.ts
- [ ] apps/studio/src/server/billing/service.ts
- [ ] frontend/src/server/workers/tts-consumer.ts
- [ ] scripts/seed-admin.ts
- [ ] scripts/seed-admin-better-auth.ts
- [ ] scripts/reset-admins.ts

## Phase 3: Cleanup
- [ ] Remove drizzle-orm from packages/shared/package.json devDependencies
- [ ] Remove drizzleClient.ts files
- [ ] Remove drizzle-kit reference if present
- [ ] Update migrate-to-native-schema.mjs with full migration
- [ ] Remove Drizzle table exports from billingHelpers.ts
