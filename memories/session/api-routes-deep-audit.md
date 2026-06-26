# API Routes — Deep Full-Stack Audit Report

**Date:** 2026-06-13  
**Scope:** All 8 API route handlers (frontend monolith) + middleware infrastructure  
**Total Endpoints:** ~45+ across 8 route families

---

## 1. ARCHITECTURE OVERVIEW

### Route Map

| Pattern | File | Type | Middleware |
|---------|------|------|------------|
| `/api/v2/tts/*` | `api.v2.tts.ts` | TTS Generation | `apiHandler({ rateLimitType: 'tts', enforceTokenLimit: true })` |
| `/api/v2/billing/*` | `api.v2.billing.ts` | Stripe Billing | `apiHandler` (webhook bypasses auth) |
| `/api/v2/ai/*` | `api.v2.ai.ts` | AI Generation | `apiHandler({ enforceTokenLimit: true, rateLimitType: 'none' })` |
| `/api/v2/publishing/*` | `api.v2.publishing.ts` | Book Publishing | `apiHandler` |
| `/api/v2/voice-clone/*` | `api.v2.voiceClone.ts` | Voice Cloning | `apiHandler({ rateLimitType: 'vc' })` |
| `/api/v2/admin/*` | `api.v2.admin.ts` | Admin Panel | `apiHandler({ rateLimitType: 'admin' })` + RBAC |
| `/api/v2/ops/*` | `api.v2.ops.ts` | Health/Operations | `apiHandler({ bypassAuth: true })` |
| `/api/auth/*` | `api.auth.ts` | Authentication | Raw React Router (no apiHandler) |

### Middleware Chain (apiHandler)

```
Request → OPTIONS check (CORS preflight → 204)
        → Auth check (better-auth session)
        → Lazy profile sync (5-min cache, upsert user profile + wallet)
        → Entitlements cache (30s in-memory TTL)
        → Rate limiting (Cloudflare native)
        → Token limit enforcement (monthlyTokens table)
        → Route handler execution
        → CORS headers merge
        → Cache-Control headers
```

---

## 2. TTS API (`api.v2.tts.ts`) — DETAILED AUDIT

### Endpoints

| Method | Route | Description | Rate Limited |
|--------|-------|-------------|-------------|
| GET | `/api/v2/tts/v2/jobs/:jobId/result/audio` | Raw audio binary | ✅ TTS 15 rpm |
| GET | `/api/v2/tts/v2/jobs/:jobId/chunks/:chunkIndex/audio` | Chunk audio binary | ✅ TTS 15 rpm |
| GET | `/api/v2/tts/v2/jobs/:jobId` | Job status + base64 audio | ✅ TTS 15 rpm |
| GET | `/api/v2/tts/novel/jobs/:jobId` | Proxy to backend | ✅ TTS 15 rpm |
| POST | `/api/v2/tts/v2/sessions` | Create mock session | ✅ TTS 15 rpm |
| POST | `/api/v2/tts/v2/sessions/:sessionKey/cancel` | Cancel session | ✅ TTS 15 rpm |
| POST | `/api/v2/tts/v2/jobs` | **Main TTS synthesis** | ✅ TTS 15 rpm |
| POST | `/api/v2/tts/v2/jobs/:jobId/cancel` | Cancel cached job | ✅ TTS 15 rpm |
| POST | `/api/v2/tts/studio/synthesize` | Proxy to backend | ✅ TTS 15 rpm |
| POST | `/api/v2/tts/studio/export/drive` | Proxy to backend | ✅ TTS 15 rpm |
| POST | `/api/v2/tts/novel/jobs` | Proxy to backend | ✅ TTS 15 rpm |

### Validation

- **Text**: Required, trimmed, max **50,000 chars** (returns 413 if exceeded)
- **Engine**: Only `VECTOR` or `PRIME` allowed — `PRIME_V2` is MISSING from the validation check
- **Voice**: Fetched through `cloudTtsService.synthesize()` — no validation at this layer
- **Speed**: Passed through to Vertex — no range clamp at this layer

### Auth & Security

- ✅ Auth required on all endpoints (via `apiHandler`)
- ✅ Ownership check on job retrieval (`parsed.uid !== uid` → undefined)
- ✅ 50K char hard cap prevents abuse
- ✅ VF deduction on synthesis (`deductVfFromBalance`)
- ✅ Token usage recording (`recordTokenUsage`)
- ⚠️ **Missing: Engine validation does not include `PRIME_V2`** — line 277 only checks `PRIME` or `VECTOR`

### Proxy Forwarding (`forwardToBackend`)

- ✅ Strips 15 sensitive headers (authorization, cookie, x-dev-*, cf-*, x-forwarded-*)
- ✅ Injects `x-vf-service-token` for service-to-service auth
- ✅ Sets `x-vf-internal-proxy: vflow-frontend`
- ⚠️ **Hardcoded default URL**: `https://v-flow-ai-api.1wasim9851229685.workers.dev` — should be env-configured
- ⚠️ **Token env var**: Uses `VF_SERVICE_TOKEN || INTERNAL_SERVICE_TOKEN` — two potential names

### Data Flow

```
POST /api/v2/tts/v2/jobs
  → cloudTtsService.synthesize()
    → vertexAiRest.synthesizeSpeech()
      → Vertex AI REST API (gemini-2.5-flash-tts)
  → deductVfFromBalance()
  → recordTokenUsage()
  → setCachedJob() (kvStore table, 5-min TTL)
  → Return jobId + audio (base64)
```

### Key Finding ⚠️

The engine validation on line 277 (`body.engine === 'PRIME' || body.engine === 'VECTOR'`) **blocks `PRIME_V2` from being used**. Must be updated to:
```typescript
const engine = ['PRIME_V2', 'PRIME', 'VECTOR'].includes(body.engine) ? body.engine : 'VECTOR';
```

---

## 3. BILLING API (`api.v2.billing.ts`) — DETAILED AUDIT

### Endpoints (~1300 lines — largest file)

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/v2/billing/account-summary` | ✅ Required | Full account: profile, plan, subscription, invoices, wallet |
| POST | `/api/v2/billing/webhook` | ❌ Bypassed | Stripe webhook — HMAC-verified |
| POST | `/api/v2/billing/checkout-session` | ✅ Required | Create Stripe checkout for subscription |
| POST | `/api/v2/billing/portal-session` | ✅ Required | Create Stripe billing portal session |
| POST | `/api/v2/billing/subscription/cancel` | ✅ Required | Cancel at period end |
| POST | `/api/v2/billing/subscription/resume` | ✅ Required | Resume cancelled subscription |
| POST | `/api/v2/billing/coupons/redeem` | ✅ Required | Redeem coupon (DB transaction) |
| POST | `/api/v2/billing/wallet/vc/convert` | ✅ Required | Convert VF → VC credits |
| POST | `/api/v2/billing/token-pack/checkout-session` | ✅ Required | Buy VF token pack |
| POST | `/api/v2/billing/vc-token-pack/checkout-session` | ✅ Required | Buy VC token pack |

### Security Highlights

- ✅ **Webhook verification**: Hand-rolled HMAC-SHA256 via Web Crypto API (constant-time comparison)
- ✅ **Replay protection**: 5-min window check on webhook timestamps
- ✅ **Idempotency keys**: Passed to Stripe API to prevent duplicate charges
- ✅ **DB transaction isolation**: Coupon redemption + VF conversion use `db.transaction()`
- ✅ **Atomic balance updates**: Uses SQL `json_set()` with balance checks for VC conversion
- ⚠️ **Webhook deduplication**: Checks `billingWebhookEvents` table but only for `event.id` — if Stripe retries with same event ID, it's skipped

### Notable Patterns

- **Stripe SDK replaced with raw REST calls**: `stripeReq()` helper using `fetch()` to `api.stripe.com/v1` — avoids Node.js SDK dependency
- **`as any` casts**: All schema imports are cast to `any` — complete type safety loss
- **Webhook-in-action pattern**: The webhook handler is nested INSIDE the action handler via `bypassAuth: true`, and other routes use the standard `apiHandler` — unusual layered architecture
- **Dev mock mode**: `IS_DEV_MOCK()` immediately credits VF in dev without Stripe payment

### Schema (all JSON blob columns)

| Table | Purpose |
|-------|---------|
| `billingOperations` | Operation log |
| `billingWebhookEvents` | Webhook deduplication |
| `billingStripeCustomers` | Customer ID mappings |
| `billingCoupons` | Coupon definitions |
| `billingCouponRedemptions` | Redemption records |
| `billingWalletTransactions` | Wallet transaction log |
| `accountEntitlements` | User entitlements (JSON blob) |

### Issues

- **`as any` on ALL schema imports** — ~5 lines of `as any` casts
- **Hardcoded VF limits** (10_000) in webhook handler for free plan fallback
- **No Stripe SDK** — raw REST means no auto-retry, no SDK-level error parsing
- **Receipt storage is fire-and-forget** — `storeBillingReceipt().catch()` — failures silently swallowed

---

## 4. AI API (`api.v2.ai.ts`) — DETAILED AUDIT

### Endpoints

| Method | Route | Description | Rate Limited |
|--------|-------|-------------|-------------|
| POST | `/api/v2/ai/generate-text` | Text generation via Vertex AI Gemini | ❌ None |
| POST | `/api/v2/ai/analyze-script` | Script analysis for TTS | ❌ None |
| POST | `/api/v2/ai/generate-image` | **Not implemented** (501) | ❌ None |

### Auth

- ✅ Auth required
- ✅ Token limit enforcement
- ❌ **No rate limiting** — `rateLimitType: 'none'`. Despite having `enforceTokenLimit: true`, there's no RPM cap on AI generation

### Vertex AI Integration

- **3 service accounts**: Loaded from env, randomly selected (simple load balancing)
- **JWT token generation**: RSA-SHA256 self-signed JWT for OAuth2
- **In-memory token cache**: 1hr expiry minus 60s buffer
- **Model**: `gemini-2.5-flash-lite` (hardcoded)
- **Region**: `us-central1` (hardcoded)
- **No retry logic on `generate-text`** — single attempt only
- **Script analysis has retries** (2 retries) — inconsistent with `generate-text`

### Security

- ✅ Mandatory base system prompt enforces safety guidelines
- ✅ Temperature clamped to `[0, 1]`
- ⚠️ **No output validation** — raw AI output returned directly to client
- ⚠️ **No content filtering** on generated text

### Script Analysis

- Max 15K input characters
- Supports 15 emotions
- Returns structured `[Speaker|emotion|pace|cue]: text` format
- Regex-based parsing with 3 fallback patterns
- `splitLongLine()` helper prevents overly long lines

---

## 5. PUBLISHING API (`api.v2.publishing.ts`) — DETAILED AUDIT

### Endpoints

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/v2/publishing/books/:bookId/chapters` | ✅ | List chapters for a book |
| GET | `/api/v2/publishing/books` | ✅ | List user's books |
| POST | `/api/v2/publishing/books` | ✅ | Create book |
| PATCH | `/api/v2/publishing/books` | ✅ | Update book metadata |
| POST | `/api/v2/publishing/books/:bookId/chapters` | ✅ | Upsert chapters (max 200) |
| POST | `/api/v2/publishing/books/:bookId/publish` | ✅ | Publish book (30K char min) |
| POST | `/api/v2/publishing/import/extract` | ✅ | File import (TXT/PDF/image, 24MB max) |
| POST | `/api/v2/publishing/import/split` | ✅ | Split text into chapters |

### Security Highlights

- ✅ Ownership checks on all book operations (403 if not author)
- ✅ Cross-book chapter hijacking prevention (403 on mismatched `bookId`)
- ⚠️ **Weak XSS sanitization** — `sanitize()` only strips `"`, `` ` ``, `${`, `}` — does NOT strip `<`, `>`, `&`, `'`, preventing only template injection, not HTML/JS injection
- ✅ 24MB file size limit on imports
- ✅ File type validation (must be txt, pdf, or image mime type)

### Notable

- **Dynamic DDL**: `ensurePublishingSchema()` creates tables on first request — bypasses Drizzle migrations
- **As any casts**: All schema imports cast to `any`
- **N+1 query**: Chapter upsert loops with individual DB lookups for cross-book check
- **PDF parsing**: Hand-rolled regex-based text extraction from PDF operators — fragile

---

## 6. VOICE CLONE API (`api.v2.voiceClone.ts`) — DETAILED AUDIT

### Endpoints

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/v2/voice-clone/` | Provider status (stub) |
| GET | `/api/v2/voice-clone/provider` | Provider status (stub) |
| GET | `/api/v2/voice-clone/status` | Provider status (stub) |
| GET | `/api/v2/voice-clone/jobs` | List user's VC jobs |
| GET | `/api/v2/voice-clone/jobs/:jobId` | Single job status |
| POST | `/api/v2/voice-clone/jobs` | Create VC job |
| DELETE | `/api/v2/voice-clone/jobs/:jobId` | Delete VC job |

### Security

- ✅ Auth required
- ✅ Rate limited (15 rpm)
- ✅ Ownership check on job access
- ⚠️ **Fire-and-forget Modal invocation** — no retry mechanism. If Modal is down, job stays "queued" forever

### Notable

- R2 upload for reference audio
- Signed URL generation
- `runtime.v-flow-ai.com` Modal endpoint
- **No pagination** on job listing
- Deterministic job IDs via `sha256` truncated to 24 hex chars

---

## 7. ADMIN API (`api.v2.admin.ts`) — DETAILED AUDIT

### Endpoints (18 routes)

| Method | Route | Permission | Description |
|--------|-------|-----------|-------------|
| GET | `/api/v2/admin/` | none | Root check |
| GET | `/api/v2/admin/dashboard/summary` | `analytics.read` | Dashboard aggregations |
| GET | `/api/v2/admin/users` | `users.read` | List/search users |
| GET | `/api/v2/admin/actor` | none | Current actor info |
| GET | `/api/v2/admin/coupons` | `coupons.read` | List coupons |
| GET | `/api/v2/admin/audit/events` | `audit.read` | Audit event list |
| GET | `/api/v2/admin/audit/events/:eventId` | `audit.read` | Single event |
| GET | `/api/v2/admin/audit/verify-chain` | `audit.read` | **STUB** |
| GET | `/api/v2/admin/session-unlock/status` | none | **STUB** |
| GET | `/api/v2/admin/support/queues` | none | **STUB** |
| GET | `/api/v2/admin/support/conversations` | none | **STUB** |
| GET | `/api/v2/admin/runtime/summary` | none | **STUB** |
| GET | `/api/v2/admin/ops/gemini-slots/status` | none | **STUB** |
| GET | `/api/v2/admin/ops/gemini-slots/usage` | none | **STUB** |
| PATCH | `/api/v2/admin/users/:uid` | `users.write` | Update user |
| DELETE | `/api/v2/admin/users/:uid` | `users.write` | Delete user |
| POST | `/api/v2/admin/coupons` | `coupons.write` | Create coupon |
| PATCH | `/api/v2/admin/coupons/:couponId` | `coupons.write` | Update coupon |
| POST | `/api/v2/admin/audio/analyze` | `ops.mutate` | Audio forensics |
| POST | `/api/v2/admin/actions/reverse-transaction` | `billing.write` | One-shot reversal |

### RBAC System (22 permissions)

| Permission | super_admin | support | billing_admin | custom |
|-----------|-------------|---------|---------------|--------|
| `users.read` | ✅ | ✅ | ✅ | ✅ |
| `users.write` | ✅ | ❌ | ❌ | ✅ |
| `coupons.read` | ✅ | ❌ | ✅ | ✅ |
| `coupons.write` | ✅ | ❌ | ✅ | ✅ |
| `billing.read` | ✅ | ❌ | ✅ | ✅ |
| `billing.write` | ✅ | ❌ | ❌ | ✅ |
| `analytics.read` | ✅ | ❌ | ❌ | ✅ |
| `audit.read` | ✅ | ✅ | ❌ | ✅ |
| ... others | ✅ | ❌ | ❌ | ✅ |

### Security

- ✅ RBAC with 22 granular permissions
- ✅ Audit trail with before/after state on mutations
- ✅ Admin rate limit (30 rpm)
- ⚠️ `super_admin` automatically gets ALL permissions
- ⚠️ **`as any` on ALL schema imports** — complete type safety loss
- ⚠️ **Stub endpoints return fabricated data** — could mislead operators
- ⚠️ **Reverse-transaction doesn't actually reverse** — only marks a state record

---

## 8. AUTH API (`api.auth.ts`) — DETAILED AUDIT

### Endpoints

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/auth/me` | Current user profile |
| GET | `/api/auth/*` | better-auth handlers |
| POST | `/api/auth/*` | better-auth handlers + Turnstile |

### Security

- ✅ Turnstile bot protection on sign-up/sign-in
- ✅ Better-auth session management
- ⚠️ **Hardcoded admin emails**: `admin1@vflowai.com`, `admin@voiceflow.local` — production security risk
- ⚠️ **Hardcoded super admin uid**: `"super-admin-1999"` in uid fallback
- ⚠️ **Turnstile silently disabled** when `TURNSTILE_SECRET_KEY` is not configured
- ⚠️ **Body double-read pattern** — fragile, could break with React Router updates

---

## 9. HELTH/OPS API (`api.v2.ops.ts`) — DETAILED AUDIT

### Endpoints

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/v2/ops/health` | Runtime health info |
| GET | `/api/v2/ops/contracts` | Re-platform contract inventory |

- ✅ Public endpoints (bypassAuth)
- ✅ Clean, simple implementation
- ❌ No rate limiting on public health endpoints (possible DOS vector)
- ⚠️ Health endpoint exposes internal architecture details (deployment targets, CF capabilities)

---

## 10. MIDDLEWARE INFRASTRUCTURE AUDIT

### `apiWrapper.ts` — Central Middleware

| Layer | Status | Notes |
|-------|--------|-------|
| CORS | ✅ **Good** | Whitelist-based origin check, Vary: Origin, proper preflight handling |
| Auth | ✅ **Good** | better-auth session, 401 on missing |
| Profile sync | ⚠️ **Note** | 5-min cache, up to 10K entries, clears all on overflow |
| Rate limiting | ✅ **Good** | Cloudflare native, fail-open on missing binding |
| Token enforcement | ✅ **Good** | Monthly token usage check, returns 429 |
| Cache-Control | ✅ **Good** | Public: 60s/300s, Auth: 10s, Mutations: no-store |
| Error handling | ✅ **Good** | Catches all errors, returns 500 JSON |
| Dev admin bypass | ⚠️ **Note** | VF_DEV_ADMIN_BYPASS_UIDS env var — production must be empty |

### `rateLimit.ts` — Rate Limiting Module

| Limiter | Limit | Target |
|---------|-------|--------|
| TTS_LIMITER | 10 rpm | TTS generation |
| VOICE_CLONE_LIMITER | 15 rpm | Voice cloning |
| API_LIMITER | 60 rpm | General API |
| ADMIN_LIMITER | 30 rpm | Admin endpoints |
| AUTH_LIMITER | 10 rpm | Auth endpoints |
| PUBLIC_LIMITER | 30 rpm | Unauthenticated |

- ✅ Fail-open design (correct for dev)
- ⚠️ No software/DB fallback if CF binding is missing

### `entitlements.ts` — Entitlements Caching

- ✅ 30s in-memory TTL
- ✅ Max 10K entries with eviction
- ✅ Manual invalidation via `invalidateEntitlements()`
- ⚠️ 30s stale window after plan changes

---

## 11. ⚠️ PRIORITY ISSUES INDEX

| # | Severity | File | Issue | Impact |
|---|----------|------|-------|--------|
| 1 | **HIGH** | `api.v2.tts.ts:277` | Engine validation missing `PRIME_V2` | `PRIME_V2` engine unusable via TTS API route |
| 2 | **HIGH** | `api.auth.ts` | Hardcoded admin emails + super admin uid | Production auth bypass risk |
| 3 | **MEDIUM** | All billing/admin/publishing | `as any` casts on schema imports | Complete TypeScript type safety loss |
| 4 | **MEDIUM** | `api.v2.billing.ts` | 1300-line god file | Maintenance burden, hard to test |
| 5 | **MEDIUM** | `api.v2.voiceClone.ts` | Fire-and-forget Modal call | Jobs stuck in "queued" if Modal down |
| 6 | **MEDIUM** | `api.v2.publishing.ts` | Weak XSS sanitization | Stored XSS possible in book metadata |
| 7 | **MEDIUM** | `api.v2.admin.ts` | 6 stub endpoints return fake data | Misleading operators |
| 8 | **MEDIUM** | `api.v2.ai.ts` | No rate limiting on AI generation | Unbounded Vertex AI costs |
| 9 | **LOW** | `api.v2.tts.ts` | Hardcoded proxy backend URL | Wrong in non-production environments |
| 10 | **LOW** | `api.v2.publishing.ts` | N+1 query in chapter upsert | Performance issue with 200 chapters |
| 11 | **LOW** | `api.v2.admin.ts` | Reverse-transaction doesn't reverse | Only marks state, doesn't undo |
| 12 | **LOW** | `apiHandler` | Dev admin bypass env var | Production must keep this empty |
| 13 | **LOW** | `api.v2.ops.ts` | No rate limiting on public health | Minor DOS vector |
| 14 | **LOW** | `api.v2.billing.ts` | Fire-and-forget receipt storage | Receipt loss on R2 write failure |
| 15 | **LOW** | `api.v2.voiceClone.ts` | No pagination on jobs list | Slow with many jobs |

---

## 12. DATA FLOW DIAGRAM

```mermaid
graph TD
    Client["Client Browser"]
    
    subgraph "Cloudflare Workers"
        CF["Cloudflare Edge<br/>Rate Limiters<br/>6 × [[rate_limiting]]"]
        
        subgraph "React Router SSR"
            AH["apiHandler Middleware<br/>① CORS<br/>② Auth (better-auth)<br/>③ Profile Sync (5min cache)<br/>④ Rate Limiting<br/>⑤ Token Enforcer<br/>⑥ Cache-Control"]
        end
        
        subgraph "Route Handlers"
            TTS["api.v2.tts.ts<br/>11 endpoints<br/>VP: VECTOR/PRIME/PRIME_V2"]
            BILL["api.v2.billing.ts<br/>10 endpoints<br/>1300 lines"]
            AI["api.v2.ai.ts<br/>3 endpoints<br/>Vertex AI calls"]
            PUB["api.v2.publishing.ts<br/>8 endpoints<br/>Books/Chapters"]
            VC["api.v2.voiceClone.ts<br/>7 endpoints<br/>Modal runtime"]
            ADMIN["api.v2.admin.ts<br/>20 endpoints<br/>RBAC (22 permissions)"]
            OPS["api.v2.ops.ts<br/>2 endpoints<br/>Public health"]
            AUTH["api.auth.ts<br/>better-auth<br/>Turnstile"]
        end
        
        subgraph "External Services"
            VERTEX["Vertex AI<br/>Gemini TTS<br/>Gemini Text"]
            STRIPE["Stripe API<br/>Checkout<br/>Billing"]
            MODAL["Modal Runtime<br/>Voice Clone"]
            TURNSTILE["Cloudflare<br/>Turnstile"]
        end
        
        subgraph "Storage"
            TURSO[("Turso (SQLite)<br/>kvStore, users,<br/>entitlements, etc.")]
            R2[("R2 Buckets<br/>audio, voice-clone,<br/>billing-receipts")]
            KV[("KV<br/>CACHE")]
        end
    end
    
    Client --> CF
    CF --> AH
    AH --> TTS
    AH --> BILL
    AH --> AI
    AH --> PUB
    AH --> VC
    AH --> ADMIN
    AH --> OPS
    AH --> AUTH
    
    TTS --> VERTEX
    TTS --> TURSO
    TTS --> R2
    
    BILL --> STRIPE
    BILL --> TURSO
    BILL --> R2
    
    AI --> VERTEX
    AI --> TURSO
    
    PUB --> TURSO
    PUB --> VERTEX
    
    VC --> MODAL
    VC --> R2
    VC --> TURSO
    
    ADMIN --> TURSO
    
    AUTH --> TURNSTILE
    AUTH --> TURSO
```

---

## 13. FILE SIZES & MAINTENANCE

| File | Lines | Complexity |
|------|-------|-----------|
| `api.v2.billing.ts` | ~1300 | **HIGH** — god file |
| `api.v2.admin.ts` | ~900 | **HIGH** — many endpoints |
| `api.v2.publishing.ts` | ~450 | **MEDIUM** — complex import logic |
| `api.v2.tts.ts` | ~450 | **MEDIUM** — caching + proxy |
| `api.v2.voiceClone.ts` | ~150 | **LOW** |
| `api.v2.ai.ts` | ~300 | **MEDIUM** |
| `api.v2.ops.ts` | ~70 | **LOW** |
| `api.auth.ts` | ~200 | **MEDIUM** |
| **Total** | **~3820 lines** | |

---

## 14. RECOMMENDATIONS

### Immediate Fix (HIGH Priority)
1. **Fix engine validation in `api.v2.tts.ts:277`** — add `PRIME_V2` support
2. **Remove hardcoded admin emails from `api.auth.ts`** — move to env vars

### Medium Priority
3. **Split `api.v2.billing.ts`** — extract webhook handler into separate file
4. **Add rate limiting to AI API** — prevent runaway Vertex AI costs
5. **Add XSS sanitization to publishing** — strip `<`, `>`, `&` from book metadata
6. **Replace stub admin endpoints with real implementations or 501**
7. **Add retry mechanism to voice-clone Modal requests** — use queue instead of fire-and-forget

### Low Priority
8. **Fix `as any` casts** — properly type schema imports
9. **Parametrize proxy backend URL** — read from env instead of hardcoding
10. **Add pagination to voice-clone job listing**
11. **Add fallback rate limiting** — software-based when CF binding missing
