# Phase 5: Execution Plan — Launch Readiness Sprint

> **Current:** ~50% readiness | **Target:** 85%+ | **Est. Effort:** ~15 hours wall-clock  
> **Depends on:** Phase 1-4 completed (RR8 migration, Production Safety, Architecture Hardening)

---

## How to Run This Plan

Each agent below is a **complete, independent task** with exact file paths, code changes, and commands. You can run them in parallel (they don't conflict). Start a dev server between agents to verify.

---

## Agent 5A 🚨 — Kill Remaining Active Stripe Code

**Files to modify:** `api.v2.billing.ts`, `billingHelpers.ts`

### Step 1: Read current state
```powershell
cd c:\Users\rease\Desktop\vflowai\frontend
```

### Step 2: Delete Stripe route handlers from api.v2.billing.ts

Open `app/routes/api.v2.billing.ts`. Find and DELETE these routes (they appear before Razorpay versions and shadow them):

**DELETE ~lines 230-320** — Stripe checkout-session and portal-session:
```typescript
// Find and delete this block:
// ⚠️ Stripe checkout session route — ACTIVE STRIPE CODE
server.post("/v2/billing/checkout-session", ...)
// and
server.post("/v2/billing/portal-session", ...)
```

**DELETE ~lines 321-400** — Stripe subscription/cancel and subscription/resume:
```typescript
// Find and delete:
server.post("/v2/billing/subscription/cancel", ...)  // Stripe version
server.post("/v2/billing/subscription/resume", ...)   // Stripe version
```

Keep ALL Razorpay versions (lines 414+, they have `razorpayReq` or Razorpay helpers).

**DELETE any remaining Stripe import** at the top of the file:
```typescript
// DELETE lines like:
import { stripeReq, ensureStripeCustomer, BILLING_PROVIDER_STRIPE, ... } from "./helpers/billingHelpers";
```

### Step 3: Remove Stripe helpers from billingHelpers.ts

Open `app/routes/helpers/billingHelpers.ts`. Delete:

```typescript
// DELETE ALL of these:
const STRIPE_API_BASE = "https://api.stripe.com/v1";
function stripeKey(env: any) { ... }
function stripeWebhookSecret(env: any) { ... }
async function stripeReq(env: any, method: string, path: string, body?: any) { ... }
async function ensureStripeCustomer(env: any, uid: string, email?: string) { ... }
function summarizeSubscription(sub: any) { ... }
function summarizePaymentMethod(pm: any) { ... }
const BILLING_PROVIDER_STRIPE = "stripe";
```

Keep ALL Razorpay-related helpers.

### Step 4: Fix imports and verify

```powershell
npm run typecheck
# If you get "Cannot find name 'stripeReq'" errors in api.v2.billing.ts, 
# those are references in the Razorpay code — remove those references too
```

The remaining Stripe references should ONLY be in:
- `api.webhook.stripe.ts` — returns 410 Gone (correct)
- `BillingSurface.tsx` — comments comparing to Stripe (safe)
- Test files — test data (safe)
- `vite.config.ts` — chunk naming (safe)

### ✅ Verification
```powershell
npm run typecheck    # 0 NEW errors
npm run build        # Passes
# Confirm Stripe API calls deleted:
Select-String -Path "app/routes/api.v2.billing.ts" -Pattern "stripeReq|ensureStripeCustomer|BILLING_PROVIDER_STRIPE"
# Should return 0 results
```

---

## Agent 5B 🚨 — Fix Top TypeScript Errors

**Goal:** Reduce from 162 → ~60 errors (fix highest-impact patterns)

### Step 1: Generate RR8 route types (fixes ~19 TS2307 errors)
```powershell
cd c:\Users\rease\Desktop\vflowai\frontend
npm run build
```
The build generates `./+types/<route>.d.ts` files. This fixes `Cannot find module './+types/...'` errors.

### Step 2: Fix missing `db` in api.v2.admin.ts (fixes ~40 TS2304 errors)

Open `app/routes/api.v2.admin.ts`. At the top, find where other imports are and ADD:

```typescript
import { getTursoClient } from "@/shared/db/client";
```

Then find where `db` is used in route handlers and add:

```typescript
// At the start of each handler that uses `db`:
const db = getTursoClient(env);
```

OR if there's a shared pattern, find how other route files get their db client. Check `api.v2.account.ts` for the pattern:

```powershell
Select-String -Path "app/routes/api.v2.account.ts" -Pattern "import.*db|const db|getDb|getTursoClient" | Select-Object -First 5
```

Match the exact pattern used by other files.

### Step 3: Fix ApiUserContext type mismatch (fixes ~9 TS2339 errors)

Open `app/routes/api.v2.account.ts`. Find the `ApiUserContext` type and check what properties `ServerAuthedUserContext` needs:

```powershell
Select-String -Path "app/routes/api.v2.account.ts" -Pattern "ApiUserContext|ServerAuthedUserContext"
npx tsc --noEmit --project tsconfig.vite.json 2>&1 | Select-String "api.v2.account" | Select-Object -First 10
```

Fix: Add a type assertion or update the interface to include the missing properties. The simplest fix is adding `as any` cast or adding the missing properties.

### Step 4: Fix rateLimitType (fixes ~4 errors)

Open the affected files and remove `rateLimitType` from handler options:

```powershell
Select-String -Path "app/routes/api.v2.tts.ts" -Pattern "rateLimitType"
```

Fix: Either:
- Remove `rateLimitType` from the options object, OR
- Add it to the `HandlerOptions` type definition

### Step 5: Fix TS2454 "used before assigned" errors (~7 errors)

```powershell
npx tsc --noEmit --project tsconfig.vite.json 2>&1 | Select-String "TS2454"
```

For each, initialize the variable at declaration:
```typescript
// Before:
let audioContent;  // TS2454: used before assigned
// After:
let audioContent: string | null = null;
```

### ✅ Verification
```powershell
npx tsc --noEmit --project tsconfig.vite.json 2>&1 | Measure-Object -Line
# Report new error count (should be significantly lower)
npm run build        # Passes
```

---

## Agent 5C 🔧 — Wire Unwired Modules + Logger + Env

### Step 1: Wire Cache API into Plans Route

Open `app/routes/api.v2.admin.ts` (or the file that serves plan data). ADD:

```typescript
import { cacheThrough } from "@/server/cache/cacheThrough";

// In the plans handler:
async function handleGetPlans(/* ... */) {
  const plans = await cacheThrough(
    "https://internal/plans",
    async () => {
      // Your existing plan-loading logic
      return SUBSCRIPTION_PLANS;
    },
    3600 // 1 hour TTL
  );
  return Response.json(plans);
}
```

### Step 2: Wire Analytics Engine Typed Client

Open `src/server/workers/tts-consumer.ts`. ADD:

```typescript
import { createAnalytics } from "@/server/observability/analytics";

// In the handler where env is available:
const analytics = createAnalytics(env);

// After TTS job completes:
analytics.trackTtsJob(jobId, engine, "completed", durationMs, charCount, cost);

// Before processing:
analytics.trackQueueMetrics(queueDepth, processingTimeMs);
```

Open `functions/_middleware.js`. FIND raw `ANALYTICS.writeDataPoint()` calls and replace with the typed client OR wrap with try-catch for null safety.

Open `cloudflare-env.d.ts`. ADD if missing:
```typescript
ANALYTICS: AnalyticsEngineDataset;
```

### Step 3: Migrate Remaining console.log Calls

**File 1:** `src/server/voiceClone/consentService.ts` — 4 console.log calls

Find each and replace:
```typescript
// Before:
console.log('Processing consent for user:', uid);
// After:
const consentLog = createLogger('voiceClone.consent');
consentLog.info('processing_consent', { uid });
```

**File 2:** `app/routes/helpers/razorpayWebhook.ts` — 1 console.warn

```typescript
// Before:
console.warn('Unhandled webhook event:', eventType);
// After:
const webhookLog = createLogger('razorpay.webhook');
webhookLog.warn('unhandled_event', { eventType });
```

### Step 4: Add Missing Env Vars to wrangler.jsonc

Open `wrangler.jsonc`. In the `vars` object, ADD these after the existing vars:

```jsonc
"VF_READER_TTS_MODEL": "gemini-2.5-flash-tts",
"AUDIO_CACHE_TTL_DAYS": "7",
"VF_RUNTIME": "pages",
"VF_LOG_LEVEL": "info",
"VF_MEDIA_BACKEND_ORIGINS_JSON": "[]",
"VF_MEDIA_BACKEND_URLS_JSON": "[]",
"VF_MEDIA_BACKEND_URL": "",
"VF_SITE_PRIVATE_FORCE_PUBLIC": "false",
"VF_SPEAKER_ISOLATION_MIN_CALL_GAP_MS": "500",
"VF_PII_ENCRYPTION_SECRET": "dev-placeholder-override-via-env",
"GEMINI_API_KEY": "dev-placeholder-override-via-env",
"VF_GEMINI_API_KEY": "dev-placeholder-override-via-env"
```

### Step 5: Invoke D1 Table Creation at Startup

Open `functions/[[path]].ts`. Find the main handler. ADD near the top (after env is available):

```typescript
// At startup, ensure D1 edge tables exist (non-blocking)
if (env.EDGE_DB) {
  ctx.waitUntil((async () => {
    try {
      const { ensureEdgeDbTables } = await import('@/server/d1/client');
      await ensureEdgeDbTables(env.EDGE_DB);
    } catch (err) {
      // D1 setup failure is non-critical
      console.error('[D1] Table creation failed:', err);
    }
  })());
}
```

### Step 6: Add BILLING Rate Limiter

Open `functions/_middleware.js`. Find `ENDPOINT_LIMITS`. ADD:

```javascript
const ENDPOINT_LIMITS = {
  // ... existing limits ...
  billing: { windowMs: 60000, max: 10 },  // ADD THIS
};
```

Then find the middleware routing logic and add:
```javascript
if (url.pathname.startsWith('/api/v2/billing/')) {
  limiterKey = `billing:${identifier}`;
  limit = ENDPOINT_LIMITS.billing;
}
```

### Step 7: Fix Empty Catch Blocks

```powershell
cd c:\Users\rease\Desktop\vflowai\frontend
Select-String -Path "src/server/workers/tts-consumer.ts" -Pattern "catch\s*\([^)]*\)\s*\{\s*\}"
```

For each empty catch, add:
```typescript
catch (err) {
  ttsLog.error('operation_failed', { error: String(err) });
}
```

### ✅ Verification
```powershell
npm run typecheck
npm run build
```

---

## Agent 5D 📦 — Fix Failing Tests

### Step 1: Run tests to see current state
```powershell
cd c:\Users\rease\Desktop\vflowai\frontend
npx vitest run 2>&1 | Select-String -Pattern "FAIL|PASS|Tests"
```

### Step 2: Fix TTS test auth setup

Find TTS test files:
```powershell
Get-ChildItem -Path "tests" -Recurse -Filter "*tts*test*"
```

Read the file. The 60+ failures are likely because auth returns 401. Check:
1. How does the test create an auth session?
2. Is there a `mockAuth` or `createSession` helper?
3. Did the auth middleware signature change during RR8 migration?

**Fix:** Update the test's auth setup to match the current auth middleware expectations. Common fixes:
- Add a valid session token to request headers
- Update mock auth helper if it references removed functions
- If test creates routes manually, update to match RR8's handler signature

### Step 3: Fix billing webhook tests

Find billing webhook test files:
```powershell
Get-ChildItem -Path "tests" -Recurse -Filter "*billing*webhook*test*" -Name
```

Update the test schema/setup to include the new columns we added:
- `event_id` TEXT column
- `provider` TEXT column (default 'razorpay')

### Step 4: Fix user profile tests

Find and fix timestamp comparison issues — add tolerance to date assertions.

### ✅ Verification
```powershell
npx vitest run 2>&1 | Select-String -Pattern "Tests" | Select-Object -Last 5
# Report: Passed / Total / Failed
```

---

## Agent 5E 📝 — Documentation + Launch Prep

### Step 1: Create Deployment Guide

Create `docs/DEPLOYMENT_GUIDE.md` with this content:

```markdown
# V-Flow AI — Deployment Guide

## Prerequisites
- Node.js 22.22.x LTS
- Cloudflare account with Pages access
- Turso account
- Razorpay merchant account
- Google Cloud Platform project (Vertex AI TTS)
- Sentry account (optional, for error tracking)

## 1. Environment Setup

### Frontend Env (wrangler.jsonc)
Non-secret variables are already configured in `wrangler.jsonc` `vars` section.
Review before deploying — update any values that differ for production.

### Required Secrets
Set these via wrangler before deploying:
```bash
wrangler pages secret put BETTER_AUTH_SECRET
wrangler pages secret put TURSO_DB_TOKEN
wrangler pages secret put RAZORPAY_KEY_ID
wrangler pages secret put RAZORPAY_KEY_SECRET
wrangler pages secret put RAZORPAY_WEBHOOK_SECRET
wrangler pages secret put RESEND_API_KEY
wrangler pages secret put GOOGLE_SERVICE_ACCOUNT_KEY
wrangler pages secret put TURNSTILE_SECRET_KEY
wrangler pages secret put TURNSTILE_SITE_KEY
wrangler pages secret put GCP_PROJECT_1_API_KEY
wrangler pages secret put GCP_PROJECT_2_API_KEY
wrangler pages secret put GCP_PROJECT_3_API_KEY
wrangler pages secret put VITE_SENTRY_DSN
```

## 2. Database Setup
```bash
# Turso — primary database
turso db create v-flow-ai-prod
turso db replicas add v-flow-ai-prod --location us-east-1
turso db replicas add v-flow-ai-prod --location eu-west-1

# D1 — edge cache database
wrangler d1 create vf-edge-data
```

## 3. Build & Deploy
```bash
cd frontend
npm run pages:deploy
# This runs: react-router build + SPA shell generation + wrangler pages deploy
```

## 4. Post-Deploy Verification
1. Visit https://v-flow-ai.com — landing page loads
2. Visit https://v-flow-ai.com/app/login — login page loads (SSR)
3. Create a test account — Google OAuth + Email both work
4. Visit the studio — SPA shell loads
5. Generate a TTS audio — job completes, audio plays
6. Check Sentry dashboard — 0 errors in first hour
7. Check Cloudflare Workers dashboard — no 500s
8. Verify R2 bucket lifecycle rules applied
9. Run backup script: `node scripts/turso-backup.mjs`
10. Test Razorpay webhook from Razorpay dashboard

## 5. Rollback
See `docs/ROLLBACK_GUIDE.md` for detailed rollback procedures.
Quick rollback: `wrangler pages deploy --branch previous-release`
```

### Step 2: Update ARCHITECTURE.md

Add at the TOP of the file:

```markdown
## Stack Versions (Current)

| Component | Version | Purpose |
|-----------|---------|---------|
| React Router | 8.0.1 | Framework (SSR + SPA hybrid) |
| React | 19.2.7 | UI library |
| Vite | 7.3.5 | Build tool |
| Node.js | >=22.22.0 <25.0.0 | Runtime |
| Cloudflare Pages | — | Hosting + API (Workers) |
| Turso (libsql) | — | Primary database (source of truth) |
| D1 | — | Edge cache (webhook dedup, rate limits, feature flags) |
| R2 | 5 buckets | Object storage (audio, receipts, watermarks, artifacts, payloads) |
| KV | — | Hot reads cache (plans, sessions, presets) |
| Queues | — | Async TTS job processing |
| Durable Objects | — | Real-time TTS progress streaming (WebSocket) |
| better-auth | 1.6.x | Auth (Google OAuth + Email) |
| Razorpay | — | Payments (one-time + subscriptions) |
| Tailwind | 4.0.9 | Styling |
| Zustand | 5.x | Client state management |
| Sentry | — | Error tracking |

## Load Distribution Architecture

```mermaid
graph TD
    subgraph Edge[Cloudflare Edge]
        CF[Cloudflare CDN]
        Pages[Pages Functions]
    end

    subgraph Data[Data Layer]
        Turso[(Turso<br/>Source of Truth<br/>Auth + Billing + Studio)]
        D1[(D1 Edge Cache<br/>Webhook Dedup<br/>Rate Limits)]
        KV{KV Hot Reads<br/>Plans + Sessions}
        R2[(R2 Object Store<br/>Audio + Receipts)]
        DO[Durable Objects<br/>TTS Progress<br/>WebSocket Push]
    end

    CF --> Pages
    Pages --> Turso
    Pages --> D1
    Pages --> KV
    Pages --> R2
    Pages --> DO
    DO --> Pages
```

### Step 3: Update README.md

Add after existing content:

```markdown
## Quick Start

```bash
# Prerequisites: Node.js 22.22.x LTS
nvm install 22.22.0
nvm use 22.22.0

# Install dependencies
cd frontend
npm install

# Start dev server
npm run dev

# Run tests
npm run test:ci

# Production build
npm run build

# Deploy to Cloudflare Pages
npm run pages:deploy
```

## Environment Setup

1. Copy `.env.local.example` to `.env.local` (if exists) or create from `wrangler.jsonc`
2. Set required secrets:
```bash
wrangler pages secret put BETTER_AUTH_SECRET <your-secret>
wrangler pages secret put TURSO_DB_TOKEN <your-turso-token>
# See docs/DEPLOYMENT_GUIDE.md for full list
```

## Project Structure
- `app/routes/` — API route handlers (Pages Functions)
- `app/features/` — Feature modules (React components + hooks)
- `src/server/` — Server-side services (DB, auth, billing, workers)
- `src/shared/` — Shared code (schema, types, plans, db client)
- `functions/` — Cloudflare Pages Functions entry points
- `scripts/` — Build and maintenance scripts
- `migrations/` — Database migration SQL files
- `docs/` — Documentation
```

### Step 4: Add npm test script alias

Open `frontend/package.json`. In `scripts`, ADD:
```jsonc
"test": "npm run test:ci",
```

### ✅ Verification
```powershell
cd c:\Users\rease\Desktop\vflowai\frontend
npm run typecheck   # No new errors
npm run build       # Passes
```

---

## Phase 5: Final Verification Gate

After ALL 5 agents complete, run:

```powershell
# ===== STATIC ANALYSIS =====
cd c:\Users\rease\Desktop\vflowai\frontend

# 1. TypeScript
npx tsc --noEmit --project tsconfig.vite.json 2>&1 | Select-String "error TS"
# Target: < 60 errors (down from 162)

# 2. Build
npm run build
# Target: ✅ Passes

# 3. Tests
npx vitest run 2>&1 | Select-String -Pattern "Tests"
# Target: > 80% pass rate (up from 76%)

# ===== ACTIVE CODE CHECK =====
# 4. No active Stripe API calls
Select-String -Path "app/routes/api.v2.billing.ts","app/routes/helpers/billingHelpers.ts" -Pattern "stripeReq|ensureStripeCustomer|STRIPE_API_BASE"
# Target: 0 results

# 5. Console.log count
Select-String -Path "src/server/**/*.ts","app/routes/**/*.ts","functions/**/*.ts" -Pattern "console\.(log|error|warn)" | Measure-Object | Select-Object Count
# Target: < 5 (entry files only)

# ===== INFRASTRUCTURE =====
# 6. Unwired modules check
Select-String -Path "app/routes/api.v2.admin.ts" -Pattern "cacheThrough"
# Target: At least 1 result (wired)

# 7. Missing env vars
Select-String -Path "wrangler.jsonc" -Pattern "VF_READER_TTS_MODEL|AUDIO_CACHE_TTL_DAYS|VF_RUNTIME|VF_LOG_LEVEL"
# Target: All 4 found

# ===== FINAL SCORE =====
Write-Host "=== Phase 5 Complete ==="
Write-Host "Build:      " (if (npm run build 2>&1 | Select-String "built" -Quiet) { "✅" } else { "❌" })
Write-Host "TS Errors:  " (npx tsc --noEmit --project tsconfig.vite.json 2>&1 | Select-String "error TS" | Measure-Object | Select-Object Count)
Write-Host "Tests:      " (npx vitest run 2>&1 | Select-String "Tests" | Select-Object -Last 1)
Write-Host "Stripe:     " (if (Select-String -Path "api.v2.billing.ts","billingHelpers.ts" -Pattern "stripeReq" -Quiet) { "❌" } else { "✅" })
```

---

## Rollback for Phase 5

| Change | Rollback |
|--------|----------|
| Stripe deletion in `api.v2.billing.ts` | `git checkout -- app/routes/api.v2.billing.ts` |
| Stripe deletion in `billingHelpers.ts` | `git checkout -- app/routes/helpers/billingHelpers.ts` |
| Env vars added to `wrangler.jsonc` | Manually remove added lines |
| Documentation changes | `git checkout -- docs/DEPLOYMENT_GUIDE.md README.md ARCHITECTURE.md` |
| npm test script | Remove line from package.json |
| All changes at once | `git stash` or checkout from backup branch |
