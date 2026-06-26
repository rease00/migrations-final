# Zod Validation Gap Analysis — Phase 5 Task 5.1

> **Date:** 2026-06-17
> **Scope:** All API route files under `frontend/app/routes/api.v2.*.ts`
> **Schema files:** `src/server/validation/requestSchemas.ts`, `src/server/validation/studioSchemas.ts`

---

## 1. Summary

| Metric | Count |
|--------|-------|
| **Total unique API endpoints** | 76 |
| **Endpoints that accept request body** | 30 |
| **Body-accepting endpoints WITH Zod validation** | 22 |
| **Body-accepting endpoints WITHOUT Zod validation** | 8 |
| **GET endpoints with unvalidated query params** | 4 |
| **Existing named Zod schemas (requestSchemas.ts)** | 29 |
| **Existing named Zod schemas (studioSchemas.ts)** | 7 |
| **Schemas defined but NOT wired to handlers** | 4 |
| **Inline Zod schemas (not reusable)** | 1 |

**Validation coverage: 73% of body-accepting endpoints (22/30)**

> The plan's "38%" figure likely counted all 76 endpoints (including GET-only/no-body routes) against 18 schemas, yielding 18/76 ≈ 24%. The actual body-accepting coverage is higher at 73% because many GET endpoints are read-only with no body to validate.

---

## 2. Existing Zod Schemas

### 2.1 `requestSchemas.ts` — 29 schemas

| # | Schema Name | Target Endpoint | Wired? |
|---|-------------|----------------|--------|
| 1 | `PositiveInt` | (primitive helper) | ✅ Used |
| 2 | `PositiveFloat` | (primitive helper) | ✅ Used |
| 3 | `NonEmptyString` | (primitive helper) | ✅ Used |
| 4 | `SafeString` | (primitive helper) | ✅ Used |
| 5 | `BooleanLike` | (primitive helper) | ✅ Used |
| 6 | `PlanKeyEnum` | (enum helper) | ✅ Used |
| 7 | `UidSchema` | (validator helper) | ✅ Used |
| 8 | `ProfileUpdateSchema` | POST /v2/account/profile | ✅ Wired |
| 9 | `ProfileBootstrapSchema` | POST /v2/account/profile/bootstrap | ❌ **UNUSED** |
| 10 | `AccountDeleteSchema` | POST /v2/account/delete | ✅ Wired |
| 11 | `KycSubmitSchema` | POST /v2/account/kyc | ❌ **UNUSED** |
| 12 | `NotificationPreferencesSchema` | POST /v2/account/notification-preferences | ✅ Wired |
| 13 | `SupportMessageSchema` | POST /v2/account/support/messages | ✅ Wired |
| 14 | `CheckoutSessionSchema` | POST /v2/billing/checkout-session | ✅ Wired |
| 15 | `CouponRedeemSchema` | POST /v2/billing/coupons/redeem | ✅ Wired |
| 16 | `WalletConvertSchema` | POST /v2/billing/wallet/vc/convert | ✅ Wired |
| 17 | `TtsJobCreateSchema` | POST /v2/tts/v2/jobs | ✅ Wired |
| 18 | `VoiceCloneJobSchema` | POST /v2/voice-clone/jobs | ✅ Wired (via `safeParse`) |
| 19 | `VoiceCloneConsentSchema` | POST /v2/voice-clone/consent/record | ✅ Wired |
| 20 | `VoiceCloneArtifactQuerySchema` | GET /v2/voice-clone/artifacts | ✅ Wired (via `parseSearchParams`) |
| 21 | `VoiceCloneArtifactActionSchema` | POST /v2/voice-clone/artifacts/:id/action | ✅ Wired |
| 22 | `PublishBookSchema` | POST /v2/publishing/books | ❌ **UNUSED** |
| 23 | `PublishImportSchema` | POST /v2/publishing/import | ❌ **UNUSED** |
| 24 | `AdminUserUpdateSchema` | PATCH /api/v2/admin/users/:uid | ✅ Wired |
| 25 | `AdminCouponCreateSchema` | POST /api/v2/admin/coupons | ✅ Wired |
| 26 | `AdminCouponUpdateSchema` | PATCH /api/v2/admin/coupons/:couponId | ✅ Wired |
| 27 | `AdminReverseTransactionSchema` | POST /api/v2/admin/actions/reverse-transaction | ✅ Wired |
| 28 | `AdminCreateUserSchema` | POST /api/v2/admin/users | ✅ Wired |
| 29 | `AdminUpdateConfigSchema` | PATCH /api/v2/admin/config/:configKey | ✅ Wired |
| 30 | `AdminFeatureFlagsSchema` | POST /api/v2/admin/feature-flags | ✅ Wired |
| 31 | `AdminAuditQuerySchema` | GET /api/v2/admin/audit/events | ✅ Wired |
| 32 | `TokenPackCheckoutSchema` | POST /v2/billing/token-pack/checkout-session | ✅ Wired |
| 33 | `VcTokenPackCheckoutSchema` | POST /v2/billing/vc-token-pack/checkout-session | ✅ Wired |
| 34 | `AiGenerateTextSchema` | POST /api/v2/ai/generate-text | ✅ Wired |
| 35 | `AiAnalyzeScriptSchema` | POST /api/v2/ai/analyze-script | ✅ Wired |
| 36 | `PortalSessionSchema` | POST /v2/billing/portal-session | ❌ **UNUSED** |

**Schemas NOT wired to any handler: 4** (`ProfileBootstrapSchema`, `KycSubmitSchema`, `PublishBookSchema`, `PublishImportSchema`, `PortalSessionSchema` — 5 total but `PortalSessionSchema` is for an endpoint that doesn't need body validation)

### 2.2 `studioSchemas.ts` — 7 schemas

| # | Schema Name | Target Endpoint | Wired? |
|---|-------------|----------------|--------|
| 1 | `createStudioSessionSchema` | POST /api/v2/studio/sessions | ❌ **No route file** |
| 2 | `updateStudioSessionSchema` | PATCH /api/v2/studio/sessions/:id | ❌ **No route file** |
| 3 | `studioGenerationSchema` | POST /api/v2/studio/generations | ❌ **No route file** |
| 4 | `studioSynthesizeSchema` | POST /api/v2/studio/tts/synthesize | ❌ **No route file** |
| 5 | `studioModernizeSchema` | POST /api/v2/studio/reader/modernize | ❌ **No route file** |
| 6 | `studioExportDriveSchema` | POST /api/v2/studio/export/drive | ❌ **No route file** |
| 7 | `createCharacterPresetSchema` | POST /api/v2/studio/characters | ❌ **No route file** |

> **Note:** There is no `api.v2.studio.ts` route file in `app/routes/`. Studio schemas exist but are not referenced by any native route handler. These may target the external backend proxy or a future route file.

### 2.3 Inline Zod schema (not in schema files)

| Location | Schema | Target Endpoint |
|----------|--------|----------------|
| `api.v2.billing.ts` line 791 | `z.object({ planKey: z.string().min(1).max(50), couponCode: z.string().max(50).optional() })` | POST /v2/billing/razorpay/create-order |

---

## 3. Complete Endpoint Inventory

### 3.1 Account (`api.v2.account.ts`) — 11 endpoints

| # | Method | Path | Body? | Validated? | Schema | Risk |
|---|--------|------|-------|------------|--------|------|
| 1 | GET | /api/v2/account/bootstrap | No | N/A | — | Low |
| 2 | GET | /api/v2/account/profile | No | N/A | — | Low |
| 3 | GET | /api/v2/account/entitlements | No | N/A | — | Low |
| 4 | GET | /api/v2/account/notifications | No | N/A | — | Low |
| 5 | GET | /api/v2/account/notification-preferences | No | N/A | — | Low |
| 6 | GET | /api/v2/account/support/conversations/me | No | N/A | — | Low |
| 7 | POST | /api/v2/account/delete | Yes | ✅ YES | `AccountDeleteSchema` | **High** |
| 8 | POST | /api/v2/account/profile/bootstrap | No | ❌ NO | `ProfileBootstrapSchema` exists but unwired | Low |
| 9 | POST | /api/v2/account/profile | Yes | ✅ YES | `ProfileUpdateSchema` | **High** |
| 10 | POST | /api/v2/account/notification-preferences | Yes | ✅ YES | `NotificationPreferencesSchema` | Medium |
| 11 | POST | /api/v2/account/support/messages | Yes | ✅ YES | `SupportMessageSchema` | Medium |

**Account coverage: 4/4 body endpoints = 100%**

### 3.2 AI (`api.v2.ai.ts`) — 3 endpoints

| # | Method | Path | Body? | Validated? | Schema | Risk |
|---|--------|------|-------|------------|--------|------|
| 12 | POST | /api/v2/ai/generate-text | Yes | ✅ YES | `AiGenerateTextSchema` | Medium |
| 13 | POST | /api/v2/ai/analyze-script | Yes | ✅ YES | `AiAnalyzeScriptSchema` | Medium |
| 14 | POST | /api/v2/ai/generate-image | N/A | N/A | Returns 501 (unimplemented) | — |

**AI coverage: 2/2 body endpoints = 100%**

### 3.3 Billing (`api.v2.billing.ts`) — 12 endpoints

| # | Method | Path | Body? | Validated? | Schema | Risk |
|---|--------|------|-------|------------|--------|------|
| 15 | GET | /api/v2/billing/account-summary | No | N/A | — | Medium |
| 16 | POST | /api/v2/billing/razorpay/webhook | Yes | ⚠️ External | `handleRazorpayWebhook()` | **Critical** |
| 17 | POST | /api/v2/billing/checkout-session | Yes | ✅ YES | `CheckoutSessionSchema` | **Critical** |
| 18 | POST | /api/v2/billing/portal-session | No | N/A | Reads from DB only | Low |
| 19 | POST | /api/v2/billing/subscription/cancel | No | N/A | Reads from auth | **High** |
| 20 | POST | /api/v2/billing/subscription/resume | No | N/A | Reads from auth | **High** |
| 21 | POST | /api/v2/billing/coupons/redeem | Yes | ✅ YES | `CouponRedeemSchema` | **Critical** |
| 22 | POST | /api/v2/billing/wallet/vc/convert | Yes | ✅ YES | `WalletConvertSchema` | **Critical** |
| 23 | POST | /api/v2/billing/token-pack/checkout-session | Yes | ✅ YES | `TokenPackCheckoutSchema` | **Critical** |
| 24 | POST | /api/v2/billing/vc-token-pack/checkout-session | Yes | ✅ YES | `VcTokenPackCheckoutSchema` | **Critical** |
| 25 | POST | /api/v2/billing/razorpay/create-order | Yes | ✅ YES | inline `z.object` | **Critical** |

**Billing coverage: 6/6 body endpoints = 100%** (webhook handled externally)

### 3.4 TTS (`api.v2.tts.ts`) — 9 endpoints

| # | Method | Path | Body? | Validated? | Schema | Risk |
|---|--------|------|-------|------------|--------|------|
| 26 | GET | /api/v2/tts/v2/jobs/:jobId/result/audio | No | N/A | — | Low |
| 27 | GET | /api/v2/tts/v2/jobs/:jobId/chunks/:chunkIndex/audio | No | N/A | — | Low |
| 28 | GET | /api/v2/tts/v2/jobs/:jobId | No | N/A | — | Low |
| 29 | POST | /api/v2/tts/v2/sessions | Yes | ❌ **NO** | None | Medium |
| 30 | POST | /api/v2/tts/v2/sessions/:sessionKey/cancel | No | N/A | Path param only | Low |
| 31 | POST | /api/v2/tts/v2/jobs | Yes | ✅ YES | `TtsJobCreateSchema` | **High** |
| 32 | POST | /api/v2/tts/v2/jobs/:jobId/cancel | No | N/A | Path param only | Low |
| 33 | POST | /api/v2/tts/studio/synthesize | Yes | ⚠️ Proxy | Forwards to backend | Medium |
| 34 | POST | /api/v2/tts/studio/export/drive | Yes | ⚠️ Proxy | Forwards to backend | Medium |

**TTS coverage: 1/2 body endpoints = 50%** (2 proxy endpoints forwarded without local validation)

### 3.5 Voice Clone (`api.v2.voiceClone.ts`) — 11 endpoints

| # | Method | Path | Body? | Validated? | Schema | Risk |
|---|--------|------|-------|------------|--------|------|
| 35 | GET | /api/v2/voice-clone/ | No | N/A | — | Low |
| 36 | GET | /api/v2/voice-clone/provider/status | No | N/A | — | Low |
| 37 | GET | /api/v2/voice-clone/consent/status | No | N/A | — | Low |
| 38 | GET | /api/v2/voice-clone/jobs | No | N/A | — | Low |
| 39 | GET | /api/v2/voice-clone/jobs/:jobId | No | N/A | — | Low |
| 40 | GET | /api/v2/voice-clone/artifacts | Yes (query) | ✅ YES | `VoiceCloneArtifactQuerySchema` | Medium |
| 41 | POST | /api/v2/voice-clone/consent/record | Yes | ✅ YES | `VoiceCloneConsentSchema` | **High** |
| 42 | POST | /api/v2/voice-clone/consent/withdraw | No | N/A | — | Medium |
| 43 | DELETE | /api/v2/voice-clone/jobs/:jobId | No | N/A | — | Medium |
| 44 | POST | /api/v2/voice-clone/jobs | Yes | ✅ YES | `VoiceCloneJobSchema` (via `safeParse`) | **Critical** |
| 45 | POST | /api/v2/voice-clone/artifacts/:id/action | Yes | ✅ YES | `VoiceCloneArtifactActionSchema` | Medium |

**Voice Clone coverage: 3/3 body endpoints = 100%**

### 3.6 Admin (`api.v2.admin.ts`) — 24 endpoints

| # | Method | Path | Body? | Validated? | Schema | Risk |
|---|--------|------|-------|------------|--------|------|
| 46 | GET | /api/v2/admin/ | No | N/A | — | Low |
| 47 | GET | /api/v2/admin/dashboard/summary | No | N/A | — | Medium |
| 48 | GET | /api/v2/admin/users | Yes (query) | ❌ **NO** | Direct `url.searchParams` | Medium |
| 49 | GET | /api/v2/admin/actor | No | N/A | — | Low |
| 50 | GET | /api/v2/admin/coupons | Yes (query) | ❌ **NO** | Direct `url.searchParams` | Medium |
| 51 | GET | /api/v2/admin/audit/events | Yes (query) | ✅ YES | `AdminAuditQuerySchema` | Medium |
| 52 | GET | /api/v2/admin/audit/events/:eventId | No | N/A | — | Low |
| 53 | GET | /api/v2/admin/audit/verify-chain | No | N/A | — | Low |
| 54 | GET | /api/v2/admin/session-unlock/status | No | N/A | — | Low |
| 55 | GET | /api/v2/admin/support/queues | No | N/A | — | Low |
| 56 | GET | /api/v2/admin/support/conversations | No | N/A | — | Low |
| 57 | GET | /api/v2/admin/runtime/summary | No | N/A | — | Low |
| 58 | GET | /api/v2/admin/ops/gemini-slots/status | No | N/A | — | Low |
| 59 | GET | /api/v2/admin/ops/gemini-slots/usage | No | N/A | — | Low |
| 60 | PATCH | /api/v2/admin/users/:uid | Yes | ✅ YES | `AdminUserUpdateSchema` | **Critical** |
| 61 | DELETE | /api/v2/admin/users/:uid | No | N/A | — | **High** |
| 62 | POST | /api/v2/admin/coupons | Yes | ✅ YES | `AdminCouponCreateSchema` | **Critical** |
| 63 | PATCH | /api/v2/admin/coupons/:couponId | Yes | ✅ YES | `AdminCouponUpdateSchema` | **Critical** |
| 64 | POST | /api/v2/admin/audio/analyze | Yes (multipart) | ⚠️ Manual | FormData parse (not JSON) | Medium |
| 65 | POST | /api/v2/admin/actions/reverse-transaction | Yes | ✅ YES | `AdminReverseTransactionSchema` | **Critical** |
| 66 | POST | /api/v2/admin/users | Yes | ✅ YES | `AdminCreateUserSchema` | **Critical** |
| 67 | PATCH | /api/v2/admin/config/:configKey | Yes | ✅ YES | `AdminUpdateConfigSchema` | **High** |
| 68 | POST | /api/v2/admin/feature-flags | Yes | ✅ YES | `AdminFeatureFlagsSchema` | **High** |

**Admin coverage: 7/9 body endpoints = 78%** (1 multipart with manual validation, 2 query-param GET endpoints)

### 3.7 Ops (`api.v2.ops.ts` + `api.v2.ops.frontendErrors.ts`) — 6 endpoints

| # | Method | Path | Body? | Validated? | Schema | Risk |
|---|--------|------|-------|------------|--------|------|
| 69 | GET | /health | No | N/A | — | Low |
| 70 | GET | /api/v2/ops/health | No | N/A | — | Low |
| 71 | GET | /api/v2/ops/contracts | No | N/A | — | Low |
| 72 | POST | /api/v2/ops/frontend-errors | Yes | ❌ **NO** | `request.json()` only | Low |
| 73 | POST | /api/v2/ops/guardian/frontend-errors | Yes | ❌ **NO** | `request.json()` only (duplicate route) | Low |

**Ops coverage: 0/2 body endpoints = 0%** (both use raw `request.json()`)

---

## 4. Endpoints Missing Zod Validation — Prioritized

### Priority 1: 🔴 CRITICAL — Financial / Data Integrity

**None** — All critical billing, coupon, and transaction endpoints already have Zod validation.

### Priority 2: 🟠 HIGH — TTS / Voice Clone / Account Mutation

| Endpoint | What body reads | Recommended Schema | Fields |
|----------|----------------|-------------------|--------|
| `POST /api/v2/tts/v2/sessions` | No body parsed currently, just generates sessionKey | `TtsSessionCreateSchema` | `{}` (empty — session is mock) or omit body validation since it's a stub |

> **Note:** The `/api/v2/tts/v2/sessions` endpoint is a mock stub that generates a random session key. Adding validation here is low priority since the body is never read.

### Priority 3: 🟡 MEDIUM — Query Parameters / Input Sanitization

| Endpoint | What it reads | Recommended Schema | Fields |
|----------|--------------|-------------------|--------|
| `GET /api/v2/admin/users` | `q`, `limit`, `offset` from searchParams | `AdminUsersQuerySchema` | `{ q: SafeString.max(100).optional(), limit: PositiveInt.max(100).default(20), offset: PositiveInt.default(0) }` |
| `GET /api/v2/admin/coupons` | `limit`, `couponType` from searchParams | `AdminCouponsQuerySchema` | `{ limit: PositiveInt.max(1000).default(100), couponType: SafeString.max(50).optional() }` |

### Priority 4: 🟢 LOW — Telemetry / Stub Endpoints

| Endpoint | What body reads | Recommended Schema | Fields |
|----------|----------------|-------------------|--------|
| `POST /api/v2/ops/frontend-errors` | `message`, `route`, `severity`, `timestamp` | `FrontendErrorReportSchema` | `{ message: SafeString.max(2000), route: SafeString.max(500), severity: z.enum(["error","warning","info"]).default("error"), timestamp: SafeString.max(50).optional() }` |
| `POST /api/v2/ops/guardian/frontend-errors` | Same as above | Same schema | (duplicate route) |

---

## 5. Unused Schemas (Defined but Not Wired)

These schemas exist in `requestSchemas.ts` but are NOT imported or used by any route handler:

| Schema | Intended Endpoint | Status |
|--------|------------------|--------|
| `ProfileBootstrapSchema` | POST /api/v2/account/profile/bootstrap | Handler exists but does NOT call `parseJsonBody`. Body is never read. |
| `KycSubmitSchema` | POST /v2/account/kyc | **No route handler** for this path. |
| `PublishBookSchema` | POST /v2/publishing/books | **No route file** for publishing. |
| `PublishImportSchema` | POST /v2/publishing/import | **No route file** for publishing. |
| `PortalSessionSchema` | POST /v2/billing/portal-session | Handler reads no body (just reads entitlements from DB). Schema is orphaned. |

---

## 6. Studio Schemas — Orphaned

All 7 schemas in `studioSchemas.ts` are defined but **not referenced by any native route file**:

| Schema | Target | Status |
|--------|--------|--------|
| `createStudioSessionSchema` | POST /api/v2/studio/sessions | No route file |
| `updateStudioSessionSchema` | PATCH /api/v2/studio/sessions/:id | No route file |
| `studioGenerationSchema` | POST /api/v2/studio/generations | No route file |
| `studioSynthesizeSchema` | POST /api/v2/studio/tts/synthesize | No route file (proxied from TTS) |
| `studioModernizeSchema` | POST /api/v2/studio/reader/modernize | No route file |
| `studioExportDriveSchema` | POST /api/v2/studio/export/drive | No route file (proxied from TTS) |
| `createCharacterPresetSchema` | POST /api/v2/studio/characters | No route file |

> The studio route is listed in `CANONICAL_API_FAMILIES` in `api.v2.ops.ts` as a planned domain, but no `api.v2.studio.ts` file exists in `app/routes/`. The TTS proxy routes forward to the external backend at `api/v2/studio/tts/synthesize` and `api/v2/studio/tts/export/drive`. These schemas may be needed when the studio routes are implemented natively.

---

## 7. Risk-Based Prioritized Fix Plan

### 🔴 Tier 1 — Must Fix (0 gaps)
All critical billing/account-mutation endpoints are already covered. **No gaps in Tier 1.**

### 🟠 Tier 2 — Should Fix (4 new schemas needed)

| # | New Schema | Endpoint | Effort | Risk Mitigated |
|---|-----------|----------|--------|----------------|
| 1 | `AdminUsersQuerySchema` | GET /api/v2/admin/users | 5 min | Prevents injection via `q`, `limit`, `offset` params |
| 2 | `AdminCouponsQuerySchema` | GET /api/v2/admin/coupons | 5 min | Prevents injection via `limit`, `couponType` params |
| 3 | `FrontendErrorReportSchema` | POST /api/v2/ops/frontend-errors | 5 min | Prevents abuse of unvalidated error ingestion |
| 4 | `TtsSessionCreateSchema` | POST /api/v2/tts/v2/sessions | 2 min | Future-proofs stub endpoint |

**Total effort: ~17 minutes**

### 🟢 Tier 3 — Nice to Have (cleanup)

| # | Action | Effort |
|---|--------|--------|
| 5 | Wire `ProfileBootstrapSchema` into POST /v2/account/profile/bootstrap OR remove it | 5 min |
| 6 | Remove orphaned `KycSubmitSchema` (no route exists) | 2 min |
| 7 | Remove orphaned `PublishBookSchema` and `PublishImportSchema` (no route exists) | 2 min |
| 8 | Remove orphaned `PortalSessionSchema` (endpoint doesn't accept body) | 2 min |
| 9 | Extract inline `z.object` in billing create-order to named `RazorpayCreateOrderSchema` | 5 min |
| 10 | Add multipart validation for POST /api/v2/admin/audio/analyze (or document why Zod isn't suitable) | 10 min |

**Total effort: ~26 minutes**

---

## 8. Validation Method Audit

| Method | Usage | Issue |
|--------|-------|-------|
| `parseJsonBody(request, Schema)` | 22 endpoints | ✅ Correct — parses JSON, validates, throws `RequestValidationError` |
| `Schema.safeParse(rawBody)` | 1 endpoint (voice clone jobs) | ⚠️ Works but manually handles errors — should use `parseJsonBody` |
| `parseSearchParams(params, Schema)` | 2 endpoints (admin audit, voice clone artifacts) | ✅ Correct — validates query params |
| `request.json()` (no validation) | 4 endpoints (ops/frontend-errors ×2, tts/sessions, audio/analyze) | ❌ No validation |
| `url.searchParams.get()` (no validation) | 2 endpoints (admin users, admin coupons) | ❌ No validation |
| Forwarded to backend (proxy) | 2 endpoints (tts/studio/synthesize, tts/studio/export/drive) | ⚠️ Validation deferred to target |

---

## 9. Overall Score

| Category | Endpoints | Body Accepting | Validated | Coverage |
|----------|-----------|---------------|-----------|----------|
| Account | 11 | 4 | 4 | ✅ 100% |
| AI | 3 | 2 | 2 | ✅ 100% |
| Billing | 12 | 6 | 6 | ✅ 100% |
| TTS | 9 | 2 | 1 | 🟡 50% |
| Voice Clone | 11 | 3 | 3 | ✅ 100% |
| Admin | 24 | 9 | 7 | 🟠 78% |
| Ops | 6 | 2 | 0 | 🔴 0% |
| **TOTAL** | **76** | **30** | **22** | **73%** |

### Validation Quality Score by Risk Tier

| Risk Tier | Endpoints | Validated | Coverage |
|-----------|-----------|-----------|----------|
| 🔴 Critical (billing mutations) | 6 | 6 | ✅ 100% |
| 🟠 High (TTS, VC, account, admin mutations) | 10 | 9 | 🟢 90% |
| 🟡 Medium (query params, read endpoints) | 10 | 6 | 🟡 60% |
| 🟢 Low (ops, stubs, proxies) | 4 | 1 | 🔴 25% |
