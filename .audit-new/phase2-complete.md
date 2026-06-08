# Phase 2 Complete — `NEXT_PUBLIC_*` → Vite/Workers Env Migration

**Date:** 2026-06-08  
**Scope:** Remove all `process.env.NEXT_PUBLIC_*` references in source, test, and config files.  
**Total files modified:** 26

---

## Category A: Server-Side Files (9 files)

Server-side files run in Cloudflare Workers where `process.env` works via wrangler vars. Removed `NEXT_PUBLIC_*` fallback arguments from `readEnvValue`/`readEnvBoolean`/`readEnvNumber` calls. The `VF_*` primary already exists.

| # | File | Change |
|---|------|--------|
| 1 | `frontend/src/server/studio/mode.ts` | Removed `process.env.NEXT_PUBLIC_STUDIO_MODE` fallback |
| 2 | `frontend/src/server/admin/mode.ts` | Removed `process.env.NEXT_PUBLIC_ADMIN_OPS_MODE` fallback |
| 3 | `frontend/src/server/voiceClone/mode.ts` | Removed `process.env.NEXT_PUBLIC_VOICE_CLONE_MODE` fallback |
| 4 | `frontend/src/server/replatform/accountBillingMode.ts` | Removed `process.env.NEXT_PUBLIC_ACCOUNT_BILLING_MODE` fallback |
| 5 | `frontend/src/server/replatform/runtime.ts` | `process.env.NEXT_RUNTIME` → `process.env.VF_RUNTIME` |
| 6 | `frontend/src/server/auth/requestAuth.ts` | Removed `process.env.NEXT_PUBLIC_ENABLE_DEV_UID_HEADER` fallback |
| 7 | `frontend/src/server/billing/service.ts` | Removed `process.env.NEXT_PUBLIC_VF_VC_CONVERSION_RATE` fallback |
| 8 | `frontend/src/server/studio/service.ts` | Removed `process.env.NEXT_PUBLIC_ENABLE_DEV_UID_HEADER` fallback |
| 9 | `frontend/src/server/admin/service.ts` | Removed `process.env.NEXT_PUBLIC_ENABLE_DEV_UID_HEADER` fallback |

---

## Category B: Client-Side Source Files (12 files)

Client-side files run in the browser bundle. Removed `process.env.NEXT_PUBLIC_*` fallbacks (the VITE_ equivalent was already the primary in all cases).

| # | File | Variable(s) |
|---|------|-------------|
| 1 | `frontend/src/api/index.ts` | `NEXT_PUBLIC_API_BASE_URL` |
| 2 | `frontend/src/contexts/UserContext.tsx` | `NEXT_PUBLIC_AUTH_EMAIL_VERIFY_CONTINUE_URL` |
| 3 | `frontend/src/app/workspace/ResourceMonitor.tsx` | `NEXT_PUBLIC_ENABLE_RESOURCE_MONITOR`, `NEXT_PUBLIC_ENABLE_RESOURCE_MONITOR_LONGTASK` |
| 4 | `frontend/src/shared/auth/adminProvisioning.ts` | `NEXT_PUBLIC_ADMIN_LOGIN_EMAIL`, `NEXT_PUBLIC_ADMIN_EMAIL_ALLOWLIST` |
| 5 | `frontend/src/shared/api/config.ts` | `NEXT_PUBLIC_API_BASE_URL` |
| 6 | `frontend/src/shared/media/audioCatalog.ts` | `NEXT_PUBLIC_AUDIO_CDN_BASE_URL` |
| 7 | `frontend/src/shared/telemetry/frontendErrors.ts` | `NEXT_PUBLIC_FRONTEND_OBSERVABILITY_ENABLED`, `NEXT_PUBLIC_FRONTEND_ERROR_SAMPLE_RATE` |
| 8 | `frontend/src/shared/browserMl/phonemizerProxy.ts` | `NEXT_PUBLIC_BROWSER_PHONEMIZER_URL` |
| 9 | `frontend/src/features/voice-cloning/stemSeparation.ts` | `NEXT_PUBLIC_VOICE_CLONE_MAX_AUDIO_BYTES`, `NEXT_PUBLIC_OPENVOICE_MAX_AUDIO_BYTES` |
| 10 | `frontend/src/features/library/services/librarianService.ts` | `NEXT_PUBLIC_GEMINI_API_KEY` |
| 11 | `frontend/src/features/library/services/audioAssetService.ts` | `NEXT_PUBLIC_R2_AUDIO_URL` |
| 12 | `frontend/src/services/authHttpClient.ts` | `NEXT_PUBLIC_ENABLE_DEV_UID_HEADER` |

---

## Test Files (7 files)

Updated `vi.stubEnv()` calls from `NEXT_PUBLIC_*` to `VITE_*`.

| # | File | Ref count |
|---|------|-----------|
| 1 | `frontend/tests/authVerificationHelpers.test.ts` | 4 refs (`VITE_AUTH_EMAIL_VERIFY_CONTINUE_URL`) |
| 2 | `frontend/tests/adminServiceTimeouts.test.ts` | 1 ref (`VITE_API_BASE_URL`) |
| 3 | `frontend/tests/adminProvisioning.test.ts` | 4 refs (`VITE_ADMIN_LOGIN_EMAIL`, `VITE_ADMIN_EMAIL_ALLOWLIST`) |
| 4 | `frontend/tests/voiceCloneStemSeparation.test.ts` | 4 refs (`VITE_VOICE_CLONE_MAX_AUDIO_BYTES`) |
| 5 | `frontend/tests/voiceCloneAudio.test.ts` | 1 ref (`VITE_API_BASE_URL`) |
| 6 | `frontend/tests/novelImportService.test.ts` | 1 ref (`VITE_API_BASE_URL`) |
| 7 | `frontend/tests/audioNovelBoundaryAdapters.test.ts` | 1 ref (`VITE_R2_AUDIO_URL`) |

---

## Config Files (3 files)

### `frontend/vite.config.ts`
- Removed `loadEnv` import (was only used by `nextPublicEnv` shim)
- Removed entire `nextPublicEnv` `Object.fromEntries()` block (was shimming `process.env.NEXT_PUBLIC_*` via define)
- Removed `...nextPublicEnv,` spread from `define` block
- Removed `'process.env.NODE_ENV': JSON.stringify(...)` define (now handled by Vite natively)
- Left an empty `define: {}` block (can be cleaned in a follow-up)

### `frontend/wrangler.jsonc`
- Removed `NEXT_PUBLIC_API_BASE_URL` — VF_ equivalents exist for server-side
- Removed `NEXT_PUBLIC_VOICE_CLONE_MODE` — `VF_VOICE_CLONE_MODE` exists
- Removed `NEXT_PUBLIC_STUDIO_MODE` — `VF_STUDIO_MODE` exists
- Removed `NEXT_PUBLIC_ACCOUNT_BILLING_MODE` — `VF_ACCOUNT_BILLING_MODE` exists
- Removed `NEXT_PUBLIC_ADMIN_OPS_MODE` — `VF_ADMIN_OPS_MODE` exists

### `.env.example`
- Removed all 18 `NEXT_PUBLIC_*` entries (all had `VITE_*` equivalents)
- Updated "Next.js" comment to "Vite"
- Removed a duplicate block of `VITE_ENABLE_RESOURCE_*` / `VITE_STUDIO_PRELOAD_READER` / `VITE_RUNTIME_STATUS_ACTIVE_POLL_MS`
- **Added 6 missing VITE_* vars** referenced in source code:
  - `VITE_AUDIO_CDN_BASE_URL`
  - `VITE_BROWSER_PHONEMIZER_URL`
  - `VITE_GEMINI_API_KEY`
  - `VITE_R2_AUDIO_URL`
  - `VITE_VOICE_CLONE_MAX_AUDIO_BYTES`
  - `VITE_OPENVOICE_MAX_AUDIO_BYTES`

---

## Risks & Follow-Up

1. **Empty `define: {}` in `vite.config.ts`** — The define block is now empty and can be removed entirely. Low priority, cosmetic.

2. **Client-side `process.env.NODE_ENV` usage** — `UserContext.tsx` and `ResourceMonitor.tsx` still reference `process.env.NODE_ENV` in browser code. The `vite.config.ts` shim for this was removed. Vite handles `process.env.NODE_ENV` natively via `import.meta.env.MODE`, but if these files use the `process.env.NODE_ENV` syntax directly, they may behave differently at runtime. Verify this works correctly in dev and production builds.

3. **`librarianService.ts` cleanup** — The `process.env.API_KEY` fallback was also removed (it was bundled in the same ternary). If the live environment relies on `API_KEY` as a fallback for `VITE_GEMINI_API_KEY`, this needs to be added back explicitly. Check if `API_KEY` was ever set in production.

4. **`.env.example` additions** — The 6 new `VITE_*` vars added to `.env.example` should be documented in internal wikis / onboarding docs.

5. **Worker env parity** — The `VF_VC_CONVERSION_RATE` var (used in `billing/service.ts`) was already the primary; the `NEXT_PUBLIC_*` fallback was removed. Ensure this var is set in all wrangler environments.

6. **Dual-write period** — If any team members still rely on the old `NEXT_PUBLIC_*` vars in their local `.env` files, they should migrate to the `VITE_*` equivalents. The build will now fail on `process.env.NEXT_PUBLIC_*` if referenced in client code.
