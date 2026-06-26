# 🔧 Phase 2: Architecture Hardening — Detailed Fix Implementation Plan

> **Generated:** 2026-06-22
> **Codebase:** `c:\Users\rease\Desktop\vflowai` (single frontend/ project)
> **Prerequisite:** Phase 1 (Survey/Destroy) completed — all dead code mapped
> **Dependencies:** Items 1→5→3→6→7→2→4 (execute in this order: Stripe cleanup first, Smart Placement last)

---

## Dependency Graph

```mermaid
flowchart TD
    A[1. Delete Stripe Dead Code] --> B[5. Turso Read Replicas]
    B --> C[3. Cache API]
    C --> D[6. Fix Queue Batch Processing]
    D --> E[7. Fix R2_BUCKET Orphaned Binding]
    E --> F[2. Smart Placement]
    F --> G[4. D1 Database Setup]
    
    A -.-> H[Tests must pass]
    C -.-> I[Type check must pass]
    F -.-> J[Build must pass]
```

---

## Item 1: Delete Stripe Dead Code

### Objective
Remove all Stripe-related schema tables, columns, env vars, imports, helper functions, webhook handlers, type definitions, and comments across the codebase — Razorpay is the sole payment provider.

### Risk Level: **MEDIUM-HIGH**
SQLite schema migrations require careful handling (no native DROP COLUMN). 22 files affected. Must not break Razorpay billing.

### Estimated Time: **120-150 min**

### Files to Modify (in execution order)

#### 1a. Schema — Remove Tables & Column (`frontend/src/shared/schema.ts`)

**Remove** `billingWebhookEvents` table (lines ~405-422):
```typescript
// DELETE entirely:
export const billingWebhookEvents = sqliteTable(
  "billing_webhook_events",
  { ... },
  (t) => ({ ... }),
);
```

**Remove** `billingStripeCustomers` table (lines ~425-443):
```typescript
// DELETE entirely:
export const billingStripeCustomers = sqliteTable(
  "billing_stripe_customers",
  { ... },
  (t) => ({ ... }),
);
```

**Remove** `stripePaymentIntentId` column from `billingWalletTransactions` (line ~510):
```diff
-    stripePaymentIntentId: text("stripe_payment_intent_id"),
```

#### 1b. Remove All Stripe Helper Functions (`frontend/app/routes/helpers/billingHelpers.ts`)

**Remove** these exports and their implementations (lines ~430-625):
- `STRIPE_API_BASE`
- `BILLING_PROVIDER_STRIPE`
- `stripeKey()`
- `stripeWebhookSecret()`
- `encodeStripeForm()`
- `stripeReq()`
- `ensureStripeCustomer()`
- `constantTimeEqual()`
- `verifyStripeSignature()`
- `summarizeSubscription()`
- `summarizePaymentMethod()`

**Remove** these imports at top of file (lines ~1-20):
```diff
- import { stripeReq, stripeWebhookSecret, verifyStripeSignature } from ...
```

#### 1c. Remove Stripe Webhook Handler (`frontend/app/routes/helpers/billingWebhook.ts`)

**Remove** these imports (lines ~27-29):
```diff
- import { stripeReq, stripeWebhookSecret, verifyStripeSignature } from "./billingHelpers";
```

**Remove** entire Stripe webhook section (lines ~568-810+):
```typescript
// DELETE all of:
// ═══════════════════════════════════════════════════════════════════════════
// STRIPE WEBHOOK HANDLER — coexists with Razorpay during migration
// ═══════════════════════════════════════════════════════════════════════════
//
// export async function handleStripeWebhook(...) { ... }
// async function handleCheckoutSessionCompleted(...) { ... }
// async function handleSubscriptionChanged(...) { ... }
// async function handleChargeDispute(...) { ... }
```

#### 1d. Remove Stripe from Billing Routes (`frontend/app/routes/api.v2.billing.ts`)

**Remove imports** (lines ~27-48):
```diff
- import { stripeReq, handleStripeWebhook, ensureStripeCustomer, BILLING_PROVIDER_STRIPE,
-   summarizeSubscription, summarizePaymentMethod } from './helpers/billingHelpers';
```

**Rewrite `loader` function** — remove all Stripe account-summary logic. Keep Razorpay-only.

Before (stripeReady, stripeCustomerId, invoices, paymentMethod, subscription from Stripe):
```typescript
// Current lines ~92-236: 144 lines of Stripe account-summary
```

After (Razorpay-only):
```typescript
// Simplified to return billing.provider = 'razorpay' with empty subscription/invoices
// ~30 lines max
```

**Rewrite action handlers** (lines ~240-500):
- Remove `/checkout-session` Stripe checkout creation
- Remove `/portal-session` Stripe portal session
- Remove `/subscription/cancel` and `/subscription/resume` (Stripe API calls)
- All token-pack checkout sessions (remove `ensureStripeCustomer` + `stripeReq` calls)

**Remove webhook routing at top of action** (lines ~240-270):
```diff
- // 1b. Stripe webhook (legacy)
- if (normalizedPath.endsWith("/v2/billing/webhook")) { ... }
```

#### 1e. Remove Stripe from Admin Routes (`frontend/app/routes/api.v2.admin.ts`)

**Replace** line ~403:
```diff
-      stripeCustomerId: asString(row?.stripeCustomerId) || null,
+      // Removed: stripeCustomerId was for Stripe (deprecated)
```

#### 1f. Remove Stripe from Admin Service (`frontend/src/server/admin/service.ts`)

**Remove** account types (lines ~87-97):
```diff
- { accountId: 'stripe_available', name: 'Stripe Available', type: 'stripe_available', ... },
- { accountId: 'stripe_pending', name: 'Stripe Pending', type: 'stripe_pending', ... },
```

**Remove** `stripeCustomerId` from billing response (line ~318):
```diff
- stripeCustomerId: asString(entitlementsDoc?.stripeCustomerId) || null,
```

**Remove** Stripe integration metrics (line ~1270):
```diff
- { integration: 'stripe', windows: { ... } },
```

**Remove** Stripe invoice source status (line ~1819):
```diff
- sourceStatus: { stripeInvoices: 'native', cloudRunCpu: 'native', usageEvents: 'native' },
+ sourceStatus: { cloudRunCpu: 'native', usageEvents: 'native' },
```

**Remove** stripe available/pending balance calc (lines ~2025-2030):
```diff
- const stripeAvailableInr = findBalance('stripe_available');
- const stripePendingInr = findBalance('stripe_pending');
- ...
- const availableCashInr = roundTwo(bankCashInr + stripeAvailableInr);
- const pendingCashInr = roundTwo(stripePendingInr);
+ const availableCashInr = roundTwo(bankCashInr);
+ const pendingCashInr = 0;
```

#### 1g. Remove Stripe from Account Service (`frontend/src/server/account/service.ts`)

**Remove** `stripeCustomerId: null` default (line ~443):
```diff
-    stripeCustomerId: null,
```

**Remove** `stripeCustomerId` from read mapping (line ~880):
```diff
- stripeCustomerId: asString(entitlementDoc.stripeCustomerId) || null,
```

**Remove** DELETE query (line ~1438):
```diff
- sql: "DELETE FROM billing_stripe_customers WHERE uid = ?",
```

#### 1h. Remove Stripe from Client Account Service (`frontend/src/services/accountService.ts`)

**Remove** type definitions (lines ~146, 231, 234):
```diff
- stripeCustomerId?: string | null;   // line 146
- stripeReady?: boolean | undefined;  // line 231
- stripeCustomerId?: string | null | undefined;  // line 234
```

#### 1i. Remove Stripe from Account Utils Hook (`frontend/src/features/account/hooks/accountUtils.ts`)

**Remove** Stripe defaults (lines ~95, 98):
```diff
- stripeReady: false,
- stripeCustomerId: null,
```

#### 1j. Remove Stripe Env Type (`frontend/src/vite-env.d.ts`)

**Remove** line ~11:
```diff
-  readonly VITE_STRIPE_PUBLISHABLE_KEY?: string
```

#### 1k. Clean Stripe Comments from Shared Files

- `frontend/src/shared/r2Keys.ts` — Remove comment lines 55, 153
- `frontend/src/shared/plans.ts` — Remove "Stripe metadata" and "Stripe status string" comments (lines ~28, 54)
- `frontend/src/shared/errors/formatFrontendError.ts` — Remove `'stripe'` from error category array (line ~124)
- `frontend/src/shared/utils/sanitizeError.ts` — Remove `STRIPE_` regex pattern (line ~28)
- `frontend/src/lib/r2-native.ts` — Remove Stripe comment (line ~33)
- `frontend/src/server/services/r2-lifecycle.ts` — Remove Stripe comment (line ~151)
- `frontend/src/server/replatform/contracts.ts` — Remove Stripe comment (line ~33)
- `frontend/src/server/services/billing/walletService.ts` — Remove warning comment (line ~2)
- `frontend/src/server/services/billing/dunningService.ts` — Remove warning comment (line ~2)

#### 1l. Clean wrangler.jsonc Stripe Comments

Remove/update all Stripe-related comments in `frontend/wrangler.jsonc` (lines ~130-195):
- Update "REMOVED" comment to be definitive (already done but clean up any remaining)
- Remove `wrangler pages secret delete STRIPE_*` command references
- Remove Stripe from env inventory

#### 1m. Remove Stripe from Env Example Files

- `c:\Users\rease\Desktop\vflowai\.env.example` — Remove STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET (lines ~253-254)
- `c:\Users\rease\Desktop\vflowai\frontend\.env.example` — Remove STRIPE_* vars (lines ~41-46)
- `c:\Users\rease\Desktop\vflowai\frontend\.dev.vars.example` — Remove STRIPE_* vars (lines ~32-33)

#### 1n. Remove Stripe from README.md (lines ~213-214, 320)

Remove these table rows and descriptions referencing Stripe.

#### 1o. Remove Stripe from Tests (`frontend/tests/api.v2.billing.test.ts`)

Remove or rewrite:
- Mock: `stripeReq`, `ensureStripeCustomer`, `BILLING_PROVIDER_STRIPE`, `handleStripeWebhook`
- Tests: "creates a Stripe checkout session", "creates a Stripe billing portal session"
- All `stripeCustomerId: ""` data

#### 1p. Remove Dead handleBillingWebhook from tts-consumer (`frontend/src/server/workers/tts-consumer.ts`)

**Remove** entire `handleBillingWebhook` function (lines ~224-240):
```typescript
// DELETE:
async function handleBillingWebhook(job: JobPayload, env: any): Promise<void> {
  const eventType = String(job.payload.eventType || '')
  ...
}
```

**Remove** the `case 'billing:webhook'` dispatch (line ~277):
```diff
-        case 'billing:webhook': {
-          await handleBillingWebhook(job, env)
-          break
-        }
```

### Commands to Run

```powershell
# Step 1: Generate Drizzle migration for schema changes
cd frontend
npx drizzle-kit generate --name=0007_remove_stripe_tables

# Step 2: Apply migration to dev DB
npx drizzle-kit migrate

# Step 3: Apply migration to production Turso
npx drizzle-kit migrate --remote

# Step 4: Drop dead tables (SQL migration — run manually if Drizzle doesn't handle DROP)
# Using execute SQL on Turso:
#   DROP TABLE IF EXISTS billing_stripe_customers;
#   DROP TABLE IF EXISTS billing_webhook_events;
#   (stripe_payment_intent_id column kept in table — SQLite can't drop columns)

# Step 5: Verify no Stripe references remain
cd ..
rg -i "stripe" frontend/src/ frontend/app/ frontend/functions/ --type ts --type tsx

# Step 6: Run tests
cd frontend
npm run typecheck
npm run test:ci -- --run related=billing
```

### Verification Steps

1. ✅ `rg -i "stripe\|Stripe\|STRIPE" frontend/src/ frontend/app/ frontend/functions/ --type ts --type tsx` returns 0 results (excluding generated migration files)
2. ✅ TypeScript compiles: `npx tsc --noEmit --project tsconfig.vite.json`
3. ✅ Billing tests pass: `npm run test:ci -- --run related=billing`
4. ✅ Dev server starts: `npm run dev` and billing page renders without errors
5. ✅ Drizzle migration applies without errors

### SQLite ALTER TABLE Note

SQLite **cannot** drop columns (version < 3.35.1) or does so with limitations. For `stripe_payment_intent_id` on `billingWalletTransactions`:
- **Option A (Recommended):** Remove from schema.ts only. Column stays in DB but is never read/written. Migration: `npx drizzle-kit generate` will handle this as a table recreation if Drizzle detects the column removal.
- **Option B:** Keep the column, ignore it. Simple, zero-risk.
- **Option C:** Full table recreation via migration SQL. Only if you need Schema-as-truth.

---

## Item 2: Enable Smart Placement

### Objective
Add `"smart_placement"` compatibility flag to route Worker execution closer to Turso (ap-south-1), reducing latency for non-India users by 30-50ms.

### Risk Level: **LOW**
Zero code change. Zero cost. Reversible instantly.

### Estimated Time: **5 min**

### Files to Modify

**File:** `frontend/wrangler.jsonc` (line ~5)

```diff
-  "compatibility_flags": ["nodejs_compat", "global_fetch_strictly_public"],
+  "compatibility_flags": ["nodejs_compat", "global_fetch_strictly_public", "smart_placement"],
```

### Commands to Run

```powershell
# Deploy to production
cd frontend
npx wrangler pages deploy --project-name v-flow-ai

# Verify in Cloudflare Dashboard → Pages → v-flow-ai → Compatibility Flags
```

### Verification Steps

1. ✅ Deploy succeeds without errors
2. ✅ `npx wrangler pages deploy --dry-run` shows `smart_placement` in output
3. ✅ After deploy: Cloudflare Dashboard → v-flow-ai → Settings → Compatibility Flags → "Smart Placement" listed
4. ✅ API response times decrease ~30-50ms for non-India users

---

## Item 3: Add Cache API for Plan Catalog, Voice Presets, Admin Config

### Objective
Cache frequently-read but rarely-changed data (subscription plans, voice presets, admin config) using Cloudflare's `caches.default` API with 1-hour TTL, reducing Turso reads and improving response times.

### Risk Level: **LOW**
Read-through cache pattern. Stale data expires automatically. No writes through cache.

### Estimated Time: **45-60 min**

### Files to Modify

#### 3a. Create Cache Helper (`frontend/src/server/utils/cache.ts`) — NEW FILE

```typescript
/**
 * Cloudflare Cache API helper for read-through caching.
 * 
 * Cache API is FREE on Cloudflare Workers/Pages.
 * Uses caches.default which is a per-isolate cache.
 * Stale responses are NOT served — we only cache fresh data with explicit TTL.
 */

export const CACHE_TTL = {
  PLANS: 3600,        // 1 hour — subscription plans change rarely
  VOICE_PRESETS: 1800, // 30 min — admin may add new presets
  ADMIN_CONFIG: 3600,  // 1 hour — feature flags, exchange rates
  PUBLIC_API: 60,      // 1 min — public-facing responses
};

interface CacheOptions {
  ttl: number;        // TTL in seconds
  key?: string;       // Custom cache key (default: URL-based)
}

/**
 * Try to read from cache. Returns null if miss or error.
 */
export async function cacheGet<T>(
  cacheKey: string,
): Promise<T | null> {
  try {
    const request = new Request(cacheKey);
    const cached = await caches.default.match(request);
    if (cached) {
      const data = await cached.json();
      return data as T;
    }
  } catch {
    // Cache errors are non-fatal — fall through to origin
  }
  return null;
}

/**
 * Write to cache with TTL via Cache-Control header.
 */
export async function cacheSet<T>(
  cacheKey: string,
  data: T,
  ttl: number,
): Promise<void> {
  try {
    const response = new Response(JSON.stringify(data), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': `public, max-age=${ttl}`,
      },
    });
    await caches.default.put(new Request(cacheKey), response);
  } catch {
    // Cache write failures are non-fatal
  }
}

/**
 * Read-through cache: check cache first, call fetcher on miss, store result.
 */
export async function cacheThrough<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
  ttl: number,
): Promise<T> {
  const cached = await cacheGet<T>(cacheKey);
  if (cached !== null) return cached;

  const fresh = await fetcher();
  // Fire-and-forget cache write (don't block response)
  cacheSet(cacheKey, fresh, ttl).catch(() => {});
  return fresh;
}

/**
 * Invalidate a cached entry by key.
 */
export async function cacheInvalidate(cacheKey: string): Promise<void> {
  try {
    await caches.default.delete(new Request(cacheKey));
  } catch {
    // Non-fatal
  }
}
```

#### 3b. Add Cache to Plan Catalog Queries

**File:** Wherever plan catalog is read from DB (e.g., `frontend/app/routes/api.v2.admin.ts` or `frontend/src/server/admin/service.ts`)

```typescript
import { cacheThrough, CACHE_TTL } from '~/server/utils/cache';

// Before:
const plans = await db.select().from(schema.billingPlans);

// After:
const plans = await cacheThrough(
  'cache://plans/catalog',
  () => db.select().from(schema.billingPlans),
  CACHE_TTL.PLANS,
);
```

**File:** `frontend/app/routes/api.v2.billing.ts` — Cache `SUBSCRIPTION_PLANS` lookup:
```typescript
const plans = await cacheThrough(
  'cache://plans/subscription-plans',
  () => Promise.resolve(SUBSCRIPTION_PLANS),
  CACHE_TTL.PLANS,
);
```

> Note: `SUBSCRIPTION_PLANS` is already an in-memory constant, so caching it is redundant UNLESS it's read from DB. If it's hardcoded, skip cache and add a comment. The real value is for DB-backed queries.

#### 3c. Cache Voice Presets

**File:** Find voice preset query endpoint (likely `frontend/app/routes/api.v2.voices.ts` or similar)

```typescript
const presets = await cacheThrough(
  `cache://voices/presets`,
  () => db.select().from(schema.voices).where(eq(schema.voices.isCloned, false)),
  CACHE_TTL.VOICE_PRESETS,
);
```

#### 3d. Cache Admin Config

**File:** `frontend/app/routes/api.v2.admin.ts` or the config fetching service

```typescript
const config = await cacheThrough(
  'cache://admin/config',
  () => fetchAllAdminConfig(db),  // existing function
  CACHE_TTL.ADMIN_CONFIG,
);
```

### Commands to Run

```powershell
# No special commands — Cache API is implicitly available in Cloudflare Workers
# Verify it works by checking response headers
cd frontend
npm run typecheck
```

### Verification Steps

1. ✅ TypeScript compiles without errors
2. ✅ After deploy, first request returns from origin, subsequent requests within TTL return from cache (check `CF-Cache-Status: HIT` header)
3. ✅ Cache invalidation works: calling an update endpoint (e.g., admin config change) can call `cacheInvalidate('cache://admin/config')` to clear stale entry
4. ✅ No console errors about `caches` being undefined in local dev (use try/catch as implemented)

---

## Item 4: Set Up D1 Database

### Objective
Create a D1 database (`vf-edge-data`) for high-frequency edge data that doesn't belong in Turso: webhook deduplication IDs, rate limit counters, and admin feature flags. This offloads write-heavy, ephemeral data from Turso.

### Risk Level: **MEDIUM**
New binding introduces operational complexity. Must not create dual-write confusion with Turso. D1 free tier: 5M reads/mo, 100K writes/mo, 1GB storage.

### Estimated Time: **60-90 min**

### Files to Modify

#### 4a. Create D1 Database

```powershell
npx wrangler d1 create vf-edge-data
# → Returns database_id (e.g., "abc123...")
```

#### 4b. Add D1 Binding to wrangler.jsonc

```jsonc
// Add alongside kv_namespaces section:
"d1_databases": [
  {
    "binding": "EDGE_DB",
    "database_name": "vf-edge-data",
    "database_id": "abc123..."
  }
],
```

#### 4c. Add D1 to Env Interface (`frontend/app/entry.worker.ts`)

```typescript
interface Env {
  // ... existing bindings ...
  EDGE_DB: D1Database;  // ← ADD
  // ...
}
```

#### 4d. Create D1 Schema (New Migration)

**File:** Create `frontend/drizzle/d1/0001_edge_data.sql` or run directly:

```sql
-- Webhook deduplication: event IDs that have been processed
CREATE TABLE IF NOT EXISTS webhook_dedup (
  event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'razorpay',
  processed_at INTEGER NOT NULL,
  ttl INTEGER NOT NULL DEFAULT 86400  -- 24h TTL for automatic cleanup
);

-- Per-user rate limit counters (in-memory alternative)
CREATE TABLE IF NOT EXISTS rate_limit_counters (
  counter_key TEXT PRIMARY KEY,  -- "ratelimit:{uid}:{endpoint}:{window}"
  count INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Admin feature flags (read in every request path)
CREATE TABLE IF NOT EXISTS feature_flags (
  flag_key TEXT PRIMARY KEY,
  flag_value TEXT NOT NULL DEFAULT 'false',
  description TEXT,
  updated_at INTEGER NOT NULL,
  updated_by TEXT
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_webhook_dedup_provider ON webhook_dedup(provider);
CREATE INDEX IF NOT EXISTS idx_rate_limit_window ON rate_limit_counters(window_start);
```

#### 4e. Apply Schema to D1

```powershell
# Apply init schema
npx wrangler d1 execute vf-edge-data --file=frontend/drizzle/d1/0001_edge_data.sql

# For subsequent changes:
npx wrangler d1 migrations create vf-edge-data add_feature_flags
npx wrangler d1 migrations apply vf-edge-data
```

#### 4f. Write D1 Client Helper (`frontend/src/shared/d1/client.ts`) — NEW FILE

```typescript
/**
 * D1 database client for edge data (webhook dedup, rate limits, feature flags).
 * 
 * This is COMPLEMENTARY to Turso — D1 handles high-frequency edge writes
 * where Turso latency (ap-south-1) is prohibitive, and where the data is
 * ephemeral (auto-expiring) rather than persistent user data.
 */

let edgeDb: D1Database | null = null;

export function getEdgeDb(env?: { EDGE_DB?: D1Database }): D1Database {
  if (edgeDb) return edgeDb;
  if (env?.EDGE_DB) {
    edgeDb = env.EDGE_DB;
    return edgeDb;
  }
  throw new Error('EDGE_DB binding not available. Ensure D1 is configured in wrangler.jsonc and env is passed.');
}

export function resetEdgeDb(): void {
  edgeDb = null;
}

// ── Webhook Dedup ──────────────────────────────────────────────────

export async function isWebhookProcessed(db: D1Database, eventId: string): Promise<boolean> {
  const result = await db.prepare(
    'SELECT 1 FROM webhook_dedup WHERE event_id = ?'
  ).bind(eventId).first();
  return result !== null;
}

export async function markWebhookProcessed(
  db: D1Database,
  eventId: string,
  provider: string = 'razorpay',
): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  await db.prepare(
    'INSERT OR IGNORE INTO webhook_dedup (event_id, provider, processed_at, ttl) VALUES (?, ?, ?, 86400)'
  ).bind(eventId, provider, now).run();
}

// ── Rate Limit Counters ────────────────────────────────────────────

export async function checkAndIncrementRateLimit(
  db: D1Database,
  key: string,
  maxCount: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; current: number }> {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % windowSeconds);
  
  const existing = await db.prepare(
    'SELECT count FROM rate_limit_counters WHERE counter_key = ? AND window_start = ?'
  ).bind(key, windowStart).first<{ count: number }>();
  
  if (!existing) {
    await db.prepare(
      'INSERT INTO rate_limit_counters (counter_key, count, window_start, updated_at) VALUES (?, 1, ?, ?)'
    ).bind(key, windowStart, now).run();
    return { allowed: true, current: 1 };
  }
  
  if (existing.count >= maxCount) {
    return { allowed: false, current: existing.count };
  }
  
  await db.prepare(
    'UPDATE rate_limit_counters SET count = count + 1, updated_at = ? WHERE counter_key = ? AND window_start = ?'
  ).bind(now, key, windowStart).run();
  
  return { allowed: true, current: existing.count + 1 };
}

// ── Feature Flags ──────────────────────────────────────────────────

export async function getFeatureFlag(db: D1Database, flagKey: string): Promise<boolean> {
  const result = await db.prepare(
    'SELECT flag_value FROM feature_flags WHERE flag_key = ?'
  ).bind(flagKey).first<{ flag_value: string }>();
  return result?.flag_value === 'true';
}

export async function setFeatureFlag(
  db: D1Database,
  flagKey: string,
  value: boolean,
  updatedBy?: string,
): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  await db.prepare(
    `INSERT INTO feature_flags (flag_key, flag_value, updated_at, updated_by)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(flag_key) DO UPDATE SET
       flag_value = excluded.flag_value,
       updated_at = excluded.updated_at,
       updated_by = excluded.updated_by`
  ).bind(flagKey, value ? 'true' : 'false', now, updatedBy || 'system').run();
}
```

### Commands to Run

```powershell
# Create D1 database
cd frontend
npx wrangler d1 create vf-edge-data
# → Copy the returned database_id

# Apply initial schema
npx wrangler d1 execute vf-edge-data --file=drizzle/d1/0001_edge_data.sql

# Verify
npx wrangler d1 execute vf-edge-data --command="SELECT COUNT(*) as cnt FROM webhook_dedup"

# For local dev, create a local D1:
npx wrangler d1 create vf-edge-data --preview
# Then use preview_id in wrangler.jsonc
```

### Verification Steps

1. ✅ D1 database is accessible: `npx wrangler d1 execute vf-edge-data --command="SELECT 1 AS test"` returns a row
2. ✅ All three tables exist: `webhook_dedup`, `rate_limit_counters`, `feature_flags`
3. ✅ Dev server starts with D1 binding (may need `--remote` flag)
4. ✅ Webhook dedup works: same event ID inserted twice → second insert is IGNORED
5. ✅ Rate limit counters increment correctly per window

---

## Item 5: Add Turso Read Replicas

### Objective
Deploy Turso read replicas in `us-east-1` and `eu-west-1`, and update the libsql client to use nearest-replica routing via embedded replicas. Reduces read latency for US/EU users from ~200ms to ~50ms.

### Risk Level: **LOW-MEDIUM**
Read replicas are read-only. Writes still go to primary (ap-south-1). Embedded replicas sync asynchronously (stale reads possible within sync interval).

### Estimated Time: **30-45 min**

### Files to Modify

#### 5a. Create Replicas via Turso CLI

```powershell
# Login to Turso
turso auth login

# Add replicas
turso db replicas add v-flow-ai --location us-east-1
turso db replicas add v-flow-ai --location eu-west-1

# Verify replicas
turso db replicas list v-flow-ai
```

#### 5b. Update Turso Client Config (`frontend/src/shared/db/client.ts`)

**Current (line ~54):**
```typescript
client = createClient({ url, authToken: token });
```

**After — Nearest-Replica Routing with Embedded Replica:**
```typescript
import { createClient, type Client, type InArgs, type InValue } from '@libsql/client/web';

// ── Replica Config ──────────────────────────────────────────────
// Turso read replicas for global low-latency reads.
// Reads go to nearest replica; writes go to primary (ap-south-1).
// Sync interval determines read-after-write consistency.
const REPLICA_SYNC_INTERVAL = 60; // seconds — max staleness for reads

interface TursoReplicaConfig {
  primaryUrl: string;
  authToken: string;
  syncUrl?: string;       // embedded replica sync URL (nearest replica)
  syncInterval?: number;  // seconds between syncs
}

/**
 * Get the nearest replica URL based on Cloudflare region (via colo header) or
 * falls back to primary. Uses embedded replica sync for read affinity.
 * 
 * Note: The `syncUrl` is dynamically determined. For simplicity, we use
 * the primary URL with `syncInterval` to let the embedded replica handle
 * nearest-node routing transparently via Turso's libsql-server discovery.
 * 
 * For explicit region routing, you would do:
 *   if (colo === 'LHR' || colo === 'FRA' || ...) use eu-west-1 URL;
 *   if (colo === 'IAD' || colo === 'LAX' || ...) use us-east-1 URL;
 *   else use primary (ap-south-1);
 */
function getTursoConfig(url: string, token: string): TursoReplicaConfig {
  return {
    primaryUrl: url,
    authToken: token,
    // For embedded replicas — set syncUrl to primary, libsql handles replication
    // This enables read-scale without explicit replica URLs
    syncUrl: url.replace('libsql://', 'libsyncreplica://'),
    syncInterval: REPLICA_SYNC_INTERVAL,
  };
}

// In getTursoClient() — update createClient call:
export function getTursoClient(env?: DbEnv, options?: TursoClientOptions): Client {
  // ... existing logic ...
  
  const config = getTursoConfig(url, token);
  
  // Use createClient with syncUrl for embedded replica support
  client = createClient({
    url: config.primaryUrl,
    authToken: config.authToken,
    syncUrl: config.syncUrl,
    syncInterval: config.syncInterval,
  });
  
  // ... rest of existing logic ...
}
```

> **IMPORTANT:** `syncUrl` with `libsyncreplica://` protocol requires `@libsql/client` version ≥0.14.0. Verify with `npm ls @libsql/client-web`. If the SDK doesn't support it, use the simpler "syncInterval only" approach below.

**Fallback approach (no embedded replica):**
```typescript
client = createClient({ 
  url, 
  authToken: token,
  // Turso server-side routing: requests automatically go to nearest replica
  // when using the standard HTTP URL. No client config change needed!
});
```

> **Reality check:** Turso's HTTP endpoint (`libsql://`) already routes to the nearest available replica via anycast DNS. So for the HTTP `@libsql/client/web`, you may NOT need any client changes — the routing is handled at the network level. The replicas are still valuable because they add read capacity. Consider documenting this rather than changing client code.

### Commands to Run

```powershell
# Step 1: Check current LibSQL client version
cd frontend
npm ls @libsql/client-web

# Step 2: Create replicas
turso db replicas add v-flow-ai --location us-east-1
turso db replicas add v-flow-ai --location eu-west-1

# Step 3: Verify
turso db replicas list v-flow-ai

# Step 4: Check current schema on all replicas (should match primary)
turso db shell v-flow-ai -r us-east-1 ".schema"
turso db shell v-flow-ai -r eu-west-1 ".schema"

# Step 5: If SDK doesn't support syncUrl, update to latest
npm install @libsql/client-web@latest
```

### Verification Steps

1. ✅ `turso db replicas list v-flow-ai` shows 3 replicas (ap-south-1, us-east-1, eu-west-1)
2. ✅ Read latency from US-based `curl` decreases measurably (was ~200ms, now ~50-80ms)
3. ✅ Writes still succeed (write to primary, propagate to replicas)
4. ✅ Read-your-write consistency: after write, read from replica returns updated data within `syncInterval` (default 60s)
5. ✅ No errors in Worker logs related to replica sync

---

## Item 6: Fix Queue Batch Processing

### Objective
The queue consumer declares `max_batch_size: 10` but processes messages **one-by-one** in a `for...of` loop. Fix to process messages in parallel using `Promise.all` with a concurrency limit of 3 to respect TTS engine rate limits.

### Risk Level: **LOW-MEDIUM**
Race conditions possible if two messages for the same user/session arrive in the same batch. `handleTtsQueue` must be idempotent.

### Estimated Time: **20-30 min**

### Files to Modify

#### 6a. Fix `frontend/functions/queue.ts` (lines ~177-195)

**Before (sequential processing):**
```typescript
const { handleTtsQueue } = await import('../src/server/workers/tts-consumer');

let processed = 0;
let failed = 0;
let lastError: Error | null = null;

for (const message of batch.messages) {
  try {
    await handleTtsQueue({ messages: [message] }, env);
    processed++;
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({
      type: 'queue_error',
      jobType: message.body.type,
      uid: message.body.uid,
      error: errMsg,
      timestamp: new Date().toISOString(),
    }));
    failed++;
    lastError = error instanceof Error ? error : new Error(errMsg);
  }
}
```

**After (parallel with concurrency limit):**
```typescript
const { handleTtsQueue } = await import('../src/server/workers/tts-consumer');

/**
 * Process messages with a concurrency limit.
 * 
 * Why limit to 3?: TTS engines have per-project rate limits.
 * Vertex AI allows ~60 requests/min per project. With 3 projects
 * configured, 3 concurrent messages stay safely within limits.
 * If only 1 project, set limit to 1 (fallback below).
 */
const CONCURRENCY_LIMIT = 3;

async function processBatchWithConcurrency(
  messages: QueueMessage[],
  env: Record<string, unknown>,
): Promise<{ processed: number; failed: number; lastError: Error | null }> {
  const results: { processed: number; failed: number; lastError: Error | null } = {
    processed: 0,
    failed: 0,
    lastError: null,
  };

  // Process in chunks of CONCURRENCY_LIMIT
  for (let i = 0; i < messages.length; i += CONCURRENCY_LIMIT) {
    const chunk = messages.slice(i, i + CONCURRENCY_LIMIT);
    
    const outcomes = await Promise.allSettled(
      chunk.map((message) =>
        handleTtsQueue({ messages: [message] }, env).then(() => ({
          success: true as const,
          message,
        })).catch((error: unknown) => ({
          success: false as const,
          message,
          error: error instanceof Error ? error : new Error(String(error)),
        }))
      ),
    );

    for (const outcome of outcomes) {
      if (outcome.status === 'rejected') {
        // Should not happen since we catch inside the map
        results.failed++;
        results.lastError = new Error('Unexpected rejection');
      } else if (outcome.value.success) {
        results.processed++;
      } else {
        results.failed++;
        results.lastError = outcome.value.error;
        console.error(JSON.stringify({
          type: 'queue_error',
          jobType: outcome.value.message.body.type,
          uid: outcome.value.message.body.uid,
          error: outcome.value.error.message,
          timestamp: new Date().toISOString(),
        }));
      }
    }
  }

  return results;
}
```

**Replace the execution block:**
```typescript
const { processed, failed, lastError } = await processBatchWithConcurrency(
  batch.messages,
  env,
);

// If any messages failed, throw so CF Queue retries the batch
if (lastError) {
  throw lastError;
}
```

> **⚠️ Important:** This change means a single failed message in a chunk causes ALL messages in that chunk to be retried (since CF Queue retries the entire batch on throw). This is acceptable because:
> 1. TTS jobs are idempotent (safe to re-process)
> 2. CF Queue's `max_retries: 5` and DLQ handle permanent failures
> 3. The 3-message limit minimizes blast radius

### Commands to Run

```powershell
cd frontend
npm run typecheck
npm run lint
```

### Verification Steps

1. ✅ TypeScript compiles
2. ✅ Linter passes
3. ✅ Deploy to staging, send 10 messages to queue, verify all 10 are processed (check `processed: 10` in metrics log)
4. ✅ Processing time for 10 messages drops from `10 × avg_latency` to `⌈10/3⌉ × avg_latency` (~67% reduction)
5. ✅ If one message fails, verify others in chunk are still processed (Promise.allSettled guarantees this)

---

## Item 7: Fix R2_BUCKET Orphaned Binding

### Objective
The 5th R2 bucket (`vflow-payloads`, binding name `R2_BUCKET`) is declared in `wrangler.jsonc` but missing from the `Env` interface in `entry.worker.ts`. The `cloudflare-env.d.ts` already has it. Add the missing declaration.

### Risk Level: **LOW**
No business logic currently uses `R2_BUCKET` at runtime (it's orphaned). This fix simply completes the interface.

### Estimated Time: **5-10 min**

### Files to Modify

#### 7a. Add to `frontend/app/entry.worker.ts` (lines ~227-260)

```diff
 interface Env {
   ASSETS: { fetch: (req: Request) => Promise<Response> };
   CACHE: {
     get: (key: string) => Promise<string | null>;
     put: (
       key: string,
       value: string,
       options?: { expirationTtl?: number },
     ) => Promise<void>;
   };
   JOB_QUEUE: { send: (msg: unknown) => Promise<void> };
   AUDIO_BUCKET: { ... };
   VF_WATERMARKS: { ... };
   VF_ARTIFACTS: { ... };
   BILLING_RECEIPTS: { ... };
+  R2_BUCKET: {
+    get: (key: string) => Promise<{ body: ReadableStream | null } | null>;
+    put: (key: string, body: ArrayBuffer | ReadableStream) => Promise<void>;
+  };
   // ... rest of interface ...
 }
```

> **Note:** The `cloudflare-env.d.ts` (generated by `wrangler types`) already includes `R2_BUCKET: R2Bucket`. The `entry.worker.ts` has its own `Env` interface with looser types. This fix makes them consistent. The `cloudflare-env.d.ts` is the canonical runtime type; `entry.worker.ts` is a manually maintained subset for the Worker entry point.

### Commands to Run

```powershell
# Regenerate canonical types (optional — confirms consistency)
cd frontend
npx wrangler types --env-interface=CloudflareEnv cloudflare-env.d.ts

# Verify
npm run typecheck
```

### Verification Steps

1. ✅ TypeScript compiles: `npx tsc --noEmit --project tsconfig.vite.json`
2. ✅ `grep "R2_BUCKET" frontend/app/entry.worker.ts` shows the declaration
3. ✅ `grep "R2_BUCKET" frontend/cloudflare-env.d.ts` already has it (generated by wrangler)
4. ✅ No runtime errors when code accesses `env.R2_BUCKET`

---

## Execution Order (Day 2)

```mermaid
gantt
    title Phase 2: Architecture Hardening — Day 2 Execution
    dateFormat  HH:mm
    axisFormat  %H:%M
    
    section Schema & Cleanup
    1a. Schema table removal         :a1, 09:00, 30min
    1b-1d. Helpers + Routes + Webhook :a2, after a1, 45min
    1e-1o. Service + Client + Config  :a3, after a2, 45min
    1p. tts-consumer cleanup         :a4, after a3, 15min
    Migration apply + verify         :a5, after a4, 30min
    
    section Data Layer
    5. Turso read replicas           :b1, 09:30, 30min
    4a-4b. D1 create + binding      :b2, 10:30, 20min
    4c-4f. D1 schema + client       :b3, after b2, 40min
    
    section Performance
    3. Cache API implementation      :c1, 11:30, 60min
    6. Queue batch fix               :c2, 12:30, 30min
    7. R2_BUCKET binding fix         :c3, 13:00, 10min
    2. Smart Placement               :c4, 13:10, 5min
    
    section Verification
    TypeScript check                 :v1, after c4, 10min
    Test suite run                   :v2, after v1, 20min
    Dev server smoke test            :v3, after v2, 15min
```

## Rollback Plan

| Item | Rollback Strategy |
|------|-------------------|
| **1. Stripe Dead Code** | `git revert` the schema/route commits. Restore deleted migration files. Re-run migrations. |
| **2. Smart Placement** | Remove `"smart_placement"` from `compatibility_flags` and redeploy. Instant revert. |
| **3. Cache API** | Remove cache helper imports and revert to direct fetcher calls. Cache automatically expires per TTL. |
| **4. D1 Database** | Remove D1 binding from `wrangler.jsonc` and Env interface. D1 data persists if needed later. |
| **5. Turso Replicas** | `turso db replicas remove v-flow-ai us-east-1` — no code revert needed if client unchanged. |
| **6. Queue Batch** | Revert to `for...of` loop. Simple single-file revert. |
| **7. R2_BUCKET Binding** | Remove declaration from Env interface. No runtime impact since binding isn't currently used. |
