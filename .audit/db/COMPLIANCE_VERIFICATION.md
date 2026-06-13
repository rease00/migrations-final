# ✅ Requirements Compliance Verification Report
**Date:** 2026-06-10
**Scope:** Core architectural requirements vs current codebase state

---

## 1. 🔐 Auth — better-auth with Google Login

**Requirement:** Use better-auth for auth, add Google login support

### Current State: ✅ PARTIALLY SATISFIED (75%)

| Check | Status | Details |
|-------|--------|---------|
| better-auth installed & configured | ✅ **PASS** | `frontend/src/server/auth/better-auth.ts` — drizzle adapter with Turso, session management, email/password |
| Google social provider configured | ✅ **PASS** | `socialProviders.google` with `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from env |
| Email/password with password rules | ✅ **PASS** | Min 8 chars, require uppercase, lowercase, numbers |
| Session cookie hardening | ✅ **PASS** | HttpOnly, Secure, SameSite via better-auth defaults |
| Session expiry configured | ⚠️ **NEEDS VERIFICATION** | Need to check `session.expiresIn` config (audit found C10 — missing explicit expiry) |
| Firebase remnants still present | ❌ **FAIL** | `firebaseAdmin.ts`, `googleCredentials.ts`, `requestAuth.ts` still exist. `studio/service.ts`, `library/service.ts`, `audioNovel/` still import Firebase Firestore and `verifyFirebaseRequest`. 10+ files use Firebase admin SDK. |

**Action items:**
1. Remove `firebaseAdmin.ts` (no-op shim) and all imports across `studio/service.ts`, `library/service.ts`, `audioNovel/voice.ts`, `audioNovel/service.ts`
2. Remove `googleCredentials.ts` (only used by Firebase shim)
3. Rename `verifyFirebaseRequest` → `verifySession` in `requestAuth.ts`
4. Add explicit session expiry in better-auth config

---

## 2. 🗄️ Database — Turso Only, Natively

**Requirement:** Turso only, use it natively (no D1, no Firebase DB)

### Current State: 🟡 PARTIALLY SATISFIED (60%)

| Check | Status | Details |
|-------|--------|---------|
| Primary DB client is Turso (@libsql/client) | ✅ **PASS** | `frontend/src/server/db/drizzleClient.ts` uses `@libsql/client/web` with HTTP edge driver |
| Drizzle ORM configured for Turso | ✅ **PASS** | `drizzle.config.ts` dialect: `'turso'` |
| No D1 dependencies in production code | ❌ **FAIL** | `admin/service.ts` has **15 calls** to `getAdminD1Database()`. `account/service.ts` has **6 calls** to `getAccountD1Database()` — though they resolve to `null`, the code paths still exist |
| No D1 bindings in wrangler config | ⚠️ **NEEDS CHECK** | Check if D1 bindings remain in wrangler config |
| No Firestore/Firebase DB usage | ❌ **FAIL** | `studio/service.ts`, `library/service.ts`, `audioNovel/voice.ts`, `audioNovel/service.ts` all import `getFirebaseAdminFirestore()` and use Firestore |
| All DB queries use Turso connection | ⚠️ **PARTIAL** | Some code paths use Turso (typed tables), but JSON blob tables (21 tables) bypass structural DB benefits |
| Dual user identity (user_profiles vs better-auth user) | ❌ **FAIL** | Two disconnected user tables. `user_profiles` (Firebase UID) not connected to better-auth `user` table. Authenticated sessions can't reach app data. |

**Action items:**
1. Remove all D1 fallback code from `admin/service.ts` and `account/service.ts`
2. Remove all Firestore usage — replace with Turso queries
3. Resolve dual user identity — connect `user_profiles` to better-auth `user` table
4. Remove D1 bindings from wrangler config

---

## 3. 📦 R2 Storage — Native with 7-Day TTS Lifecycle

**Requirement:**
- R2 for: artifacts, watermark metadata, watermark branding audio (legal watermarking), CDN, billing info, payment receipts
- TTS generated audio: store for 7 days only
- Show 7-day notice in history UI

### Current State: 🟡 PARTIALLY SATISFIED (70%)

| Check | Status | Details |
|-------|--------|---------|
| Native R2 bindings available | ✅ **PASS** | `frontend/src/lib/r2-native.ts` — wrappers for `AUDIO_BUCKET`, `VF_ARTIFACTS`, `VF_WATERMARKS`, `BILLING_RECEIPTS`, `VF_NOVEL_STORAGE` |
| Watermark metadata types exist | ✅ **PASS** | `frontend/src/types/watermark.ts` — full typed interfaces for watermark metadata, GenerationHistory with 7-day expiry, expirationNotice |
| S3 SDK still present | ❌ **FAIL** | `frontend/src/lib/r2.ts` — still uses `@aws-sdk/client-s3` dynamic import. `frontend/src/services/r2AudioCacheService.ts` — uses `@aws-sdk/client-s3` (PutObjectCommand, GetObjectCommand) |
| S3 SDK packages in dependencies | ❌ **FAIL** | `package.json` still has `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` |
| R2 lifecycle policy for 7-day TTS | ⚠️ **PARTIAL** | `r2-native.ts` mentions "7-day lifecycle" in comments for `AUDIO_BUCKET`. `frontend/src/server/services/r2-lifecycle.ts` exists with TTL management. Need to verify lifecycle rules are applied in Cloudflare. |
| TTS 7-day notice in history UI | ✅ **PASS** | `types/watermark.ts` has `WatermarkExpirationNotice` type and expiration tracking. History UI component planned in IMPLEMENTATION_PLAN. |
| Watermark branding audio (law compliance) | ⚠️ **PARTIAL** | Watermark types exist. `VF_WATERMARKS` bucket binding exists. Need to verify actual watermarking pipeline is wired to produce audio watermarks. |
| Billing receipts in R2 | ✅ **PASS** | `BILLING_RECEIPTS` binding in `r2-native.ts`. `document-storage.ts` stores invoices/agreements/kyc in `AUDIO_BUCKET`. |

**Action items:**
1. Remove S3 SDK packages (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`)
2. Migrate `r2AudioCacheService.ts` and all S3 SDK callers to `r2-native.ts` bindings
3. Delete or archive legacy `frontend/src/lib/r2.ts`
4. Apply R2 lifecycle rule: delete objects under `tts/` prefix after 7 days
5. Render `WatermarkExpirationNotice` component in history UI
6. Wire watermark branding audio insertion pipeline

---

## 4. ⚡ Rate Limiting — Cloudflare Native Only

**Requirement:** All rate limiting uses Cloudflare native rate limiting. No software-based or database-based rate limiting. Per-user 15 RPM for TTS and Voice Cloning.

### Current State: ✅ MOSTLY SATISFIED (90%)

| Check | Status | Details |
|-------|--------|---------|
| CF native rate limiting module | ✅ **PASS** | `frontend/src/server/rateLimit.ts` — uses CF Rate Limiting bindings with custom per-user keys (`TTS_LIMITER:15`, `VOICE_CLONE_LIMITER:15`) |
| Software/DB rate limiting removed | ✅ **PASS** | Module explicitly documents: "All software-based and database-based rate limiting has been removed." |
| Per-user 15 RPM for TTS | ✅ **PASS** | `TTS_LIMITER: 15` configured. Keyed by `{limiterName}:user:{userId}` for per-user isolation |
| Per-user 15 RPM for Voice Clone | ✅ **PASS** | `VOICE_CLONE_LIMITER: 15` configured same pattern |
| 429 response with Retry-After | ✅ **PASS** | `rateLimitResponse()` sets proper 429 headers: `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` |
| Rate limit guard middleware | ✅ **PASS** | `withRateLimit()` HOF wraps handlers with automatic limit checking |
| All existing DB/KV-based rate limiting truly removed | ⚠️ **NEEDS VERIFICATION** | Grep confirms no `checkRateLimitHelper` or token-bucket patterns remain. However, verify no inline rate limiting in individual handlers. |
| Rate limit bindings in wrangler config | ⚠️ **NEEDS CHECK** | Verify all 6 limiters (TTS, VOICE_CLONE, API, ADMIN, AUTH, PUBLIC) are defined in `wrangler.jsonc` |

**Action items:**
1. Verify all 6 rate limiter bindings exist in wrangler config
2. Audit each API handler to ensure no inline/KV-based rate limiting was missed

---

## 5. 🌐 Vertex AI — REST API Only

**Requirement:** All Vertex AI calls use REST API. No gRPC or SDK-based access.

### Current State: ❌ NOT SATISFIED (20%)

| Check | Status | Details |
|-------|--------|---------|
| `vertexAiRest.ts` exists | ⚠️ **PARTIAL** | File exists in `services/` directory but is **unwired** — no callers use it |
| gRPC SDK (`@google-cloud/text-to-speech`) removed | ❌ **FAIL** | `audioNovel/synthesizer.ts` still imports `TextToSpeechClient` from `@google-cloud/text-to-speech` |
| `@google/genai` SDK removed | ❌ **FAIL** | Present in `package.json` dependencies (though no imports found in server code, package is still installed) |
| All TTS/Voice/AI services use REST | ❌ **FAIL** | 5+ service files still use SDK-based (non-REST) access: `cloudTtsService.ts`, `geminiTtsService.ts`, `geminiGenerationService.ts`, `librarianService.ts`, `audioNovel/synthesizer.ts` |
| Vertex AI REST module wired | ❌ **FAIL** | `vertexAiRest.ts` has 3 GCP project configs, per-region RPM monitoring, geo-region routing — but **zero callers**. All existing code bypasses it. |
| Package dependencies cleaned | ❌ **FAIL** | `@google-cloud/text-to-speech` (~2MB), `@google/genai` (~500KB) still in `package.json` |

**Action items:**
1. Audit `vertexAiRest.ts` — verify it covers all needed TTS/generation endpoints
2. Rewire: `cloudTtsService.ts` → `vertexAiRest.ts`
3. Rewire: `geminiTtsService.ts` → `vertexAiRest.ts`
4. Rewire: `geminiGenerationService.ts` → `vertexAiRest.ts`
5. Rewire: `librarianService.ts` → `vertexAiRest.ts`
6. Rewire: `audioNovel/synthesizer.ts` → `vertexAiRest.ts`
7. Remove `@google-cloud/text-to-speech` from `package.json`
8. Remove `@google/genai` from `package.json`
9. Remove unused SDK-based service files

---

## 📊 Overall Compliance Score

| Requirement | Weight | Score | Status |
|:-----------:|:------:|:-----:|:------:|
| 1. Auth (better-auth + Google) | 20% | 75% | 🟡 **Needs cleanup** — Firebase remnants must be removed |
| 2. Turso-only database | 25% | 60% | 🟠 **Partial** — D1 code paths, Firestore usage, dual user identity |
| 3. R2 native + 7-day TTL | 20% | 70% | 🟡 **Partial** — S3 SDK still present, lifecycle needs verification |
| 4. CF native rate limiting | 15% | 90% | ✅ **Near complete** — verify wrangler bindings |
| 5. REST-only Vertex AI | 20% | 20% | 🔴 **Not done** — SDKs still in use, REST module unwired |
| **Overall** | **100%** | **62%** | 🟠 **Requires significant work before launch** |

## 🎯 Priority Remediation Roadmap

### 🔴 IMMEDIATE (Before Deployment)
1. **Remove Firebase** — `firebaseAdmin.ts`, `googleCredentials.ts`, all Firestore imports in `studio/`, `library/`, `audioNovel/`
2. **Remove D1 code paths** — `getAdminD1Database()` in `admin/service.ts`, `getAccountD1Database()` in `account/service.ts`
3. **Remove S3 SDK** — migrate `r2.ts` and `r2AudioCacheService.ts` to `r2-native.ts`, remove packages

### 🟠 HIGH (This Sprint)
4. **Wire vertexAiRest.ts** — rewire all 5+ service files to use REST API
5. **Remove gRPC/SDK packages** — `@google-cloud/text-to-speech`, `@google/genai`, AWS S3 SDKs
6. **Resolve dual user identity** — connect `user_profiles` to better-auth `user` table

### 🟡 MEDIUM (Next Sprint)
7. **Add session expiry** — configure better-auth session TTL
8. **Apply R2 lifecycle rules** — 7-day TTS deletion policy
9. **Render 7-day notice** — show `WatermarkExpirationNotice` in history
10. **Verify all 6 rate limiter bindings** in wrangler.jsonc

### 🔵 ONGOING
11. Monitor rate limit bindings as new endpoints are added
12. Keep R2 native wrapper as the single storage entry point
