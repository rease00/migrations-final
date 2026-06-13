# Phase 4: Remove Firebase — Execution Plan

## Scope Summary
Firebase SDK code has been mostly removed already (no `firebase/app`, `firebase/auth`, `firebase/firestore` packages in `package.json`, no `src/lib/firebase.ts`, no `src/server/firebase/` directory). Remaining work is:
1. Fix broken import in `publishing/service.ts` (imports non-existent `d1Auth`)
2. Clean up dead Firebase code paths in `admin/service.ts`
3. Remove Firebase-related types/env-vars/comments
4. Remove/test Firebase-related env vars
5. Update test files

## Steps

### Step 1: Fix publishing/service.ts (CRITICAL — BROKEN IMPORT)
- Replace `verifyFirebaseToken` from non-existent `d1Auth` with better-auth `auth.api.getSession()`.

### Step 2: Clean up tokenPolicy.ts
- Remove `'firebase_id_token'` from `AuthMode` type.

### Step 3: Clean up useAuthSession.ts
- Remove `isFirebaseConfigured` and `firebaseConfigIssue`.

### Step 4: Clean up vite-env.d.ts
- Remove `VITE_FIREBASE_*` env var types.

### Step 5: Clean up admin/service.ts dead Firebase code paths
- Remove dead `firestore.collection().doc()` branches from `listRecords`, `readRecord`, `writeRecord`, `deleteRecord`.
- Simplify to always use in-memory Map.

### Step 6: Clean up googleCredentials.ts function name
- Rename `resolveFirebaseAdminServiceAccount` → `resolveGcpServiceAccount` (cosmetic, no Firebase SDK used).

### Step 7: Update financeProviders.ts
- Update import name to match rename.

### Step 8: Clean up comments and env files
- `shared/schema.ts` — comment
- `server/account/service.ts` — comment
- `server/studio/service.ts` — comment
- `server/admin/service.ts` — comment header
- `features/feature-flags/UiV2FlagContext.tsx` — comments
- `app/routes/api.v2.studio.ts` — remove 'firebase' from includes
- `.env.example` — remove Firebase section
- `frontend/.env.example` — remove Firebase section
- `frontend/wrangler.jsonc` — remove FIREBASE_PROJECT_ID

### Step 9: Update test files
- `uiV2FeatureFlags.test.ts` — remove Firebase-mocking tests (stale)
- `driveAuthService.test.ts` — remove firebaseClient mock (stale)
- `adminProvisioning.test.ts` — update hint expectations
- `authVerificationHelpers.test.ts` — update test name
- `authHttpClient.test.ts` — update test names
- `api.v2.publishing.test.ts` — replace verifyFirebaseToken mock
- `api.v2.ai.test.ts` — replace verifyFirebaseToken mock
- Smoke test files — update comments

### Step 10: TypeScript check & verify
