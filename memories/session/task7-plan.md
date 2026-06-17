# Task 7: Fix Remaining Audit Issues

## Files to Fix

### 1. api.auth.ts — Remove in-memory rate limiting
- File: `frontend/app/routes/api.auth.ts`
- Remove: `signInRateLimitMap`, `checkSignInRateLimit`, `SIGN_IN_RATE_LIMIT`, `SIGN_IN_RATE_WINDOW_MS`
- Remove: `clientIp` extraction and `checkSignInRateLimit(clientIp)` call from `handleSignInIntercept`

### 2. Six files — Convert drizzleClient to native libsql
- `apps/studio/src/server/account/service.ts`
- `apps/studio/src/server/billing/service.ts`
- `apps/studio/src/server/admin/service.ts`
- `apps/studio/src/server/auth/better-auth.ts`
- `frontend/src/server/admin/service.ts`
- `frontend/src/server/workers/tts-consumer.ts`

### 3. Remove @better-auth/drizzle-adapter from package.json
- `apps/studio/package.json` and `frontend/package.json`

### 4. Fix tsconfig.json path aliases
- `frontend/tsconfig.json` — remove drizzle-orm paths

### 5. Fix scripts
- `scripts/seed-admin.ts`
- `scripts/seed-admin-better-auth.ts`
- `scripts/reset-admins.ts`

### 6. Verify shared/schema.ts

### 7. Remove rateLimitType from apiWrapper.ts (2 files)
- `apps/studio/src/server/middleware/apiWrapper.ts`
- `frontend/src/server/middleware/apiWrapper.ts`

## Sub-Agent Plan
1. SA1: Fix api.auth.ts
2. SA2: Fix account/service.ts (studio)
3. SA3: Fix billing/service.ts (studio)
4. SA4: Fix both admin/service.ts files
5. SA5: Fix better-auth.ts and tts-consumer.ts
6. SA6: Fix package.json, tsconfig.json, scripts, apiWrapper, verify schema
