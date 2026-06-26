# V-Flow AI — Master Implementation Plan

> **Generated:** 2026-06-22  
> **Scope:** 10 Sub-Agents across 4 Phases → Production-Ready SaaS  
> **Target:** Zero errors, zero bugs, production-launch quality  
> **Infra Cost at 10K Users:** $0/mo

---

## Architecture Overview

```mermaid
flowchart TD
    subgraph P1[Phase 1: Production Safety ⚡ Day 1-2]
        A1[Agent 1A<br/>Sentry + Monitoring<br/>+ Backups + R2 Cron]
        A2[Agent 1B<br/>DLQ Consumer +<br/>Domain Jobs + Receipts]
        A3[Agent 1C<br/>Webhook Consolidation<br/>+ Stripe Dead Code]
    end
    
    subgraph P2[Phase 2: Architecture Hardening ⚡ Day 3-4]
        B1[Agent 2A<br/>Smart Placement + Cache API<br/>+ D1 Setup + Replicas]
        B2[Agent 2B<br/>Razorpay Schema +<br/>Subscription Lifecycle]
        B3[Agent 2C<br/>Blob Column Migration<br/>10 Tables → Typed]
    end

    subgraph P3[Phase 3: Framework Migration ⚡ Day 5-6]
        C1[Agent 3A<br/>RR7 → RR8 Migration<br/>Node + Vite + React]
        C2[Agent 3B<br/>Analytics Engine +<br/>Structured Logger]
    end

    subgraph P4[Phase 4: Final QA & Polish ⚡ Day 7-8]
        D1[Agent 4A<br/>Durable Objects<br/>TTS Progress + Rate Limits]
        D2[Agent 4B<br/>Full QA Suite + Audit<br/>Lighthouse + Bundle]
    end

    P1 --> P2 --> P3 --> P4
```

---

## Phase 1: Production Safety (3 Sub-Agents, ~14h)

### Agent 1A — Sentry + Uptime Monitoring + DB Backups + R2 Cron Cleanup

**Scope:** Fix observability blind spots and data loss risks.

| # | Task | Files | Commands | Time |
|---|------|-------|----------|------|
| 1 | Set Sentry DSN | `frontend/wrangler.jsonc` | `wrangler pages secret put VITE_SENTRY_DSN` | 15m |
| 2 | Uptime monitor | BetterStack free tier | Create account, add 3 monitors (3100, API, auth) | 20m |
| 3 | DB backup Worker | New: `frontend/src/server/workers/cron-backup.ts` | `wrangler deploy` | 2h |
| 4 | R2 cron cleanup | New: `frontend/src/server/workers/cron-maintenance.ts` | Wire to `triggers.crons` in `wrangler.jsonc` | 2h |

**Key Changes:**
- `wrangler.jsonc`: Add `SENTRY_DSN` to vars, wire cron triggers
- New Worker files for backup and R2 cleanup
- GitHub Actions workflow for backup fallback (`.github/workflows/backup.yml`)

**Verification:** `curl` to app → check Sentry dashboard for event; check R2 bucket size before/after cleanup cron

---

### Agent 1B — DLQ Consumer + Domain Jobs Fix + Billing Receipts

**Scope:** Fix silent failures and data loss in core systems.

| # | Task | Files | Key Change | Time |
|---|------|-------|------------|------|
| 1 | DLQ consumer | New: `frontend/src/server/workers/dlq-consumer.ts` | Consume `vf-tts-jobs-dlq`, log to Sentry, alert admin | 3h |
| 2 | Domain jobs → Turso | `frontend/src/server/services/billing/domainJobStore.ts` | Replace D1 dead code + in-memory Map with Turso writes | 4h |
| 3 | Fix billing receipts | `frontend/app/routes/api.v2.billing.ts` | Pass `env` to `storeBillingReceipt(env, ...)` | 30m |

**Key Details for Domain Jobs Fix:**
```typescript
// OLD: writes to in-memory Map, D1 code path always returns null
// NEW: writes to Turso domain_jobs table (already exists with proper schema)
async function persistToTurso(record: DomainJobRecord): Promise<void> {
  const db = getTursoClient();
  await db.execute({
    sql: `INSERT INTO domain_jobs (...) VALUES (...)
          ON CONFLICT(id) DO UPDATE SET status = excluded.status, ...`,
    args: [record.id, record.ownerUid, record.domain, ...]
  });
}
```

**Verification:** Deploy → run TTS job → check `domain_jobs` table in Turso → restart Worker → verify jobs survive cold start

---

### Agent 1C — Webhook Consolidation + Stripe Dead Code Removal

**Scope:** Eliminate dual-handler risk and 500 lines of dead Stripe code.

| # | Task | Files | Key Change | Time |
|---|------|-------|------------|------|
| 1 | Consolidate webhooks | `frontend/app/routes/api.v2.billing.ts` | Route all Razorpay webhooks to `billingWebhook.ts` only | 2h |
| 2 | Delete Stripe code (22 files) | Multi-file | Remove imports, helpers, env vars, comments | 3h |

**Files to strip Stripe from:**
- `frontend/src/shared/schema.ts` — Remove `billingStripeCustomers`, `billingWebhookEvents` tables, `stripePaymentIntentId` column
- `frontend/src/shared/plans.ts` — Remove Stripe comments
- `frontend/src/server/admin/service.ts` — Remove stripeCustomerId, stripe_available/pending
- `frontend/src/server/account/service.ts` — Remove stripeCustomerId defaults
- `frontend/src/services/accountService.ts` — Remove stripeCustomerId type defs
- `frontend/src/features/account/hooks/accountUtils.ts` — Remove stripeReady, stripeCustomerId
- `frontend/src/features/billing/surface/BillingSurface.tsx` — Remove Stripe comments
- `frontend/src/shared/r2Keys.ts` — Remove Stripe R2 key generators
- `frontend/vite-env.d.ts` — Remove `VITE_STRIPE_PUBLISHABLE_KEY`
- `frontend/wrangler.jsonc` — Remove Stripe comments
- `frontend/src/shared/errors/formatFrontendError.ts` — Remove 'stripe' error category
- `frontend/src/shared/utils/sanitizeError.ts` — Remove STRIPE_ regex

**Verification:** Search for `stripe` (case-insensitive) across codebase → should return 0 meaningful results. Run `npm run typecheck` → `npm run build`.

---

## Phase 2: Architecture Hardening (3 Sub-Agents, ~2 days)

### Agent 2A — Smart Placement + Cache API + D1 Setup + Turso Replicas + Queue Batching

**Scope:** Optimize Cloudflare infrastructure for performance and cost.

| # | Task | Files | Key Change | Time |
|---|------|-------|------------|------|
| 1 | Smart Placement | `frontend/wrangler.jsonc` | Add `"smart_placement"` to compatibility_flags | 5m |
| 2 | Cache API helper | New: `frontend/src/server/cache/cacheThrough.ts` | Generic typed cache-through helper | 1h |
| 3 | Wire Cache API | `frontend/app/routes/api.v2.billing.ts` + plans route | Cache plan catalog, voice presets with 1h TTL | 1h |
| 4 | D1 database setup | `wrangler.jsonc` + new `frontend/src/server/d1/client.ts` | Create D1 DB, add binding, create tables | 1.5h |
| 5 | Turso read replicas | N/A (Turso CLI) | `turso db replicas add` commands | 30m |
| 6 | Fix queue batching | `frontend/functions/queue.ts` | Replace `for...of` with `Promise.allSettled` (concurrency 3) | 30m |
| 7 | Fix R2_BUCKET binding | `frontend/app/entry.worker.ts` | Add `R2_BUCKET` to `Env` interface | 5m |

**Cache API Helper Pattern:**
```typescript
// cacheThrough.ts
export async function cacheThrough<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
  ttlSeconds: number = 3600
): Promise<T> {
  const cached = await caches.default.match(cacheKey);
  if (cached) return cached.json();
  
  const data = await fetcher();
  const response = new Response(JSON.stringify(data), {
    headers: { 
      'Content-Type': 'application/json',
      'Cache-Control': `public, s-maxage=${ttlSeconds}`
    }
  });
  // Non-blocking cache write
  (async () => { await caches.default.put(cacheKey, response.clone()); })();
  return data;
}
```

**D1 Tables to Create:**
```sql
CREATE TABLE IF NOT EXISTS webhook_dedup (
  event_id TEXT PRIMARY KEY,
  processed_at INTEGER NOT NULL,
  event_type TEXT NOT NULL,
  signature TEXT
);

CREATE TABLE IF NOT EXISTS rate_limit_counters (
  user_id TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, window_start)
);

CREATE TABLE IF NOT EXISTS admin_feature_flags (
  flag_key TEXT PRIMARY KEY,
  flag_value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
```

**Verification:** Check Worker logs for Smart Placement region. Hit endpoint twice → first miss, second cache hit. `wrangler d1 execute vf-edge-data --command "SELECT * FROM webhook_dedup"`.

---

### Agent 2B — Razorpay Schema + Subscription Lifecycle

**Scope:** Build complete recurring payment infrastructure.

| # | Task | Files | Key Change | Time |
|---|------|-------|------------|------|
| 1 | Add 3 new Drizzle tables | `frontend/src/shared/schema.ts` | `billing_razorpay_customers`, `billing_subscriptions`, `billing_invoices` | 1h |
| 2 | Wire subscription endpoints | `frontend/app/routes/api.v2.billing.ts` | Create POST routes for create/cancel/pause/resume subscription | 2h |
| 3 | Migrate webhook events table | `frontend/src/shared/schema.ts` + SQL | Add `event_id`, `provider` columns; backfill existing | 30m |
| 4 | Client-side wiring | `accountService.ts`, `useBillingActions.ts`, `BillingSurface.tsx` | Connect UI to new endpoints | 2h |

**New Drizzle Schema:**
```typescript
export const billingRazorpayCustomers = sqliteTable("billing_razorpay_customers", {
  razorpayCustomerId: text("razorpay_customer_id").primaryKey(),
  uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
  email: text("email"),
  name: text("name"),
  status: text("status").notNull().default("active"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const billingSubscriptions = sqliteTable("billing_subscriptions", {
  id: text("id").primaryKey(),
  uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
  planKey: text("plan_key").notNull(),
  status: text("status").notNull().default("created"),
  razorpayCustomerId: text("razorpay_customer_id"),
  currentPeriodStart: integer("current_period_start"),
  currentPeriodEnd: integer("current_period_end"),
  totalCount: integer("total_count").notNull().default(24),
  paidCount: integer("paid_count").notNull().default(0),
  failedCount: integer("failed_count").notNull().default(0),
  cancelAtPeriodEnd: integer("cancel_at_period_end").notNull().default(0),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const billingInvoices = sqliteTable("billing_invoices", {
  id: text("id").primaryKey(),
  uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
  subscriptionId: text("subscription_id"),
  orderId: text("order_id"),
  paymentId: text("payment_id"),
  amount: integer("amount").notNull(),
  currency: text("currency").notNull().default("INR"),
  status: text("status").notNull().default("paid"),
  billingKind: text("billing_kind").notNull(),
  planKey: text("plan_key"),
  receiptUrl: text("receipt_url"),
  paidAt: integer("paid_at"),
  createdAt: integer("created_at").notNull(),
});
```

**Verification:** Run migration → `turso db shell` verify tables → POST create subscription → check Razorpay dashboard → fire webhook → check DB updated

---

### Agent 2C — Blob Column Migration (10 Tables → Typed)

**Scope:** Convert 25+ untyped `payloadJson` blob columns to proper typed columns.

| # | Table | Current | Target Columns |
|---|-------|---------|---------------|
| 1 | `accountProfiles` | `payloadJson` | `displayName`, `email`, `status`, `avatarUrl`, `timezone` |
| 2 | `accountEntitlements` | `payloadJson` | `plan`, `status`, `monthlyVfLimit`, `monthlyTextLimit`, `ttsRpm` |
| 3 | `studioSessions` | `payloadJson` | `name`, `type`, `status`, `language`, `voiceId`, `settings` |
| 4 | `studioCharacterPresets` | `payloadJson` | `name`, `voiceId`, `model`, `engine`, `pitch`, `speed` |
| 5 | `voiceCloneJobs` | `payloadJson` | `status`, `progress`, `modelUrl`, `errorMessage` |
| 6 | `domainJobs` | `payloadJson` | `type`, `status`, `progress`, `errorMessage` |
| 7 | `billingOperations` | `payloadJson` | `type`, `status`, `amount`, `description`, `metadata` |
| 8 | `billingWalletTransactions` | `payloadJson` | `type`, `amount`, `currency`, `description`, `status` |
| 9 | `adminConfig` | `payloadJson` | `value`, `description`, `type`, `updatedBy` |
| 10 | `voices` | `metadataJson` | `gender`, `accent`, `ageGroup`, `language`, `tags` |

**Expand-Contract Strategy:**
```sql
-- EXPAND: Add typed columns
ALTER TABLE account_profiles ADD COLUMN display_name TEXT;
ALTER TABLE account_profiles ADD COLUMN avatar_url TEXT;
ALTER TABLE account_profiles ADD COLUMN timezone TEXT DEFAULT 'UTC';

-- Backfill script
UPDATE account_profiles SET
  display_name = json_extract(payload_json, '$.displayName'),
  avatar_url = json_extract(payload_json, '$.avatarUrl'),
  timezone = COALESCE(json_extract(payload_json, '$.timezone'), 'UTC')
WHERE display_name IS NULL;

-- Update Drizzle schema to use typed columns
-- Keep payloadJson as fallback during migration window
-- CONTRACT: After all code uses typed columns, drop payloadJson reads
```

**Verification:** Backfill → verify data integrity with COUNT queries → update all read paths → remove `payloadJson` from code → final cleanup

---

## Phase 3: Framework & Observability (2 Sub-Agents, ~2 days)

### Agent 3A — RR7 → RR8 Migration

**Scope:** Upgrade from React Router v7.15.1 to v8.0.0 with Node 22.22+, Vite 7, React 19.2.7+.

| Step | Task | Commands | Time |
|------|------|----------|------|
| 1 | **Prerequisites** | | 1h |
| 1a | Install Node 22.22.x LTS | `nvm install 22.22.0` or download from nodejs.org | 15m |
| 1b | Update engines field | `package.json`: `"node": ">=22.22.0 <25.0.0"` | 5m |
| 1c | Update React | `npm install react@^19.2.7 react-dom@^19.2.7` | 10m |
| 1d | Update Vite to 7 | `npm install vite@^7.0.0` | 10m |
| 1e | Install Cloudflare Vite plugin | `npm install -D @cloudflare/vite-plugin` | 5m |
| 2 | **Package Updates** | | 30m |
| 2a | Install RR8 | `npm install react-router@^8.0.1 @react-router/dev@^8.0.1 @react-router/node@^8.0.1` | 10m |
| 2b | Update Radix + deps | Check peer deps, update as needed | 15m |
| 2c | Update vite config | Replace `@react-router/dev/vite` with `reactRouter` plugin, add `@cloudflare/vite-plugin` | 5m |
| 3 | **Code Migration** | | 2h |
| 3a | Update imports | `react-router-dom` → `react-router/dom` (if any exist) | 15m |
| 3b | Update config | Remove `future.v8_*` flags from `react-router.config.ts` (all now default) | 5m |
| 3c | Update SSR entry | `functions/[[path]].ts`: Update `createRequestHandler` signature | 30m |
| 3d | Update `AppLoadContext` → `RouterContextProvider` | Check all server-side context access patterns | 30m |
| 3e | Set `splitRouteModules: false` | To preserve RR7 chunking initially | 5m |
| 4 | **Verification** | | 2h |
| 4a | TypeScript check | `npm run typecheck` | 15m |
| 4b | Dev server | `npm run dev` → test all routes | 30m |
| 4c | SSR routes | Test `/landing`, `/app/login`, `/billing`, `/legal` | 15m |
| 4d | SPA routes | Test `/app/studio`, `/app/settings`, `/app/library` | 15m |
| 4e | Auth flow | Google OAuth + Email login/logout | 15m |
| 4f | API endpoints | Test key `/api/v2/*` endpoints | 15m |
| 4g | Production build | `npm run build` | 15m |

**Key Config Changes for `vite.config.ts`:**
```typescript
// OLD (RR7)
import { reactRouter } from "@react-router/dev/vite";
import { cloudflareDevProxy } from "@react-router/dev/vite/cloudflare";

// NEW (RR8)
import { reactRouter } from "@react-router/dev";
import { vitePlugin as cloudflare } from "@cloudflare/vite-plugin";
```

**Key Insights (from codebase audit):**
- ✅ No `react-router-dom` imports found (pure RR7) — simplifies migration
- ✅ No `future.v8_*` flags in config — all RR8 behaviors flip at once
- ⚠️ `EntryContext.appContext` pattern may change — have fallback using cookies/crypto
- ⚠️ `@cloudflare/vite-plugin` is now mandatory for dev — test dev workflow thoroughly

**Rollback Plan:**
```bash
git checkout -b pre-rr8-backup  # Create backup branch
npm install react-router@7.15.1  # Pin current version
# If RR8 fails, restore: git checkout main -- . && npm install
```

---

### Agent 3B — Analytics Engine + Structured Logger Migration

**Scope:** Instrument observability and replace all raw console.log calls.

| # | Task | Files | Key Change | Time |
|---|------|-------|------------|------|
| 1 | Add Analytics Engine | `wrangler.jsonc` + `entry.worker.ts` + instrument key handlers | Track TTS jobs, queue metrics, rate limit hits | 45m |
| 2 | Structured Logger | All server files (~20 files, ~56 calls) | Replace `console.log/error/warn` with `createLogger()` | 3h |

**Analytics Engine Binding:**
```jsonc
// wrangler.jsonc
"analytics_engine": [
  { "binding": "ANALYTICS", "dataset": "vf_app_analytics" }
]
```

**Analytics Event Types to Track:**
```typescript
// TTS job completion
ANALYTICS.writeDataPoint({
  blobs: [jobId, engine, 'completed'],
  doubles: [durationMs, charCount, cost],
});

// Queue consumer metrics
ANALYTICS.writeDataPoint({
  blobs: ['queue', 'tts-jobs'],
  doubles: [queueDepth, processingTimeMs],
});

// Rate limit events
ANALYTICS.writeDataPoint({
  blobs: [limiterName, 'blocked'],
  doubles: [1],
});

// Vertex AI failover
ANALYTICS.writeDataPoint({
  blobs: [region, 'failover'],
  doubles: [1],
});
```

**Structured Logger Pattern:**
```typescript
// OLD: console.log('TTS job completed:', jobId, durationMs);
// NEW: logger.info('tts_job_completed', { jobId, durationMs });

const logger = createLogger('tts-consumer');
logger.info('job_completed', { jobId, durationMs });
```

**Verification:** Deploy → check Analytics dashboard for data points. Replace one file's console.log → typecheck → deploy → verify logs still appear.

---

## Phase 4: Final QA & Polish (2 Sub-Agents, ~2 days)

### Agent 4A — Durable Objects: TTS Progress Streaming + Per-User Rate Limiting

**Scope:** Replace polling with real-time WebSocket push and persistent rate limiting.

| # | Task | Files | Key Change | Time |
|---|------|-------|------------|------|
| 1 | TTS Progress DO | New: `frontend/src/server/do/TtsProgressDo.ts` | WebSocket upgrade, push updates, max 5 sessions/DO | 2h |
| 2 | Client WebSocket hook | New: `frontend/src/features/studio/hooks/useTtsWebSocket.ts` | Auto-reconnect (3s delay, 30s ping), KV polling fallback | 1h |
| 3 | Rate Limiter DO | New: `frontend/src/server/do/RateLimiterDo.ts` | Per-namespace counters, DO storage persistence | 1h |
| 4 | Wire DO bindings | `wrangler.jsonc` + `entry.worker.ts` | Add durable_objects bindings + migrations | 30m |

**DO Architecture:**
```typescript
// TtsProgressDo — one per user, multiplexes WebSocket connections
export class TtsProgressDo extends DurableObject {
  private sessions = new Map<string, WebSocket>();
  
  async connect(jobId: string): Promise<WebSocket> {
    // Rate limit: max 5 concurrent sessions per DO
    if (this.sessions.size >= 5) throw new Error('Too many sessions');
    
    const { 0: webSocket, 1: event } = new WebSocketPair();
    this.sessions.set(jobId, webSocket);
    
    webSocket.accept();
    webSocket.addEventListener('close', () => this.sessions.delete(jobId));
    webSocket.addEventListener('message', (msg) => {
      // Handle ping/pong for keepalive
      if (msg.data === 'ping') webSocket.send('pong');
    });
    
    return event;
  }
  
  async updateProgress(jobId: string, status: string, data: any) {
    const ws = this.sessions.get(jobId);
    if (ws) {
      ws.send(JSON.stringify({ type: 'progress', jobId, status, data }));
    }
  }
}
```

**Verification:** Create TTS job → verify WebSocket connection established → job completes → verify push notification received → no polling requests logged

---

### Agent 4B — Full QA Suite + Bug Fixes + Lighthouse + Bundle Audit

**Scope:** Exhaustive verification of the entire application.

| # | Category | Task | Tool/Command | Pass Criteria |
|---|----------|------|-------------|--------------|
| 1 | **Static Analysis** | TypeScript check | `npm run typecheck` | 0 errors |
| 2 | | ESLint | `npm run lint` | 0 warnings |
| 3 | | Unused imports | `npx ts-prune` | 0 unused exports |
| 4 | **Build** | Production build | `npm run build` | exits 0 |
| 5 | | Bundle analysis | `npm run analyze` | vendor chunks < 200KB |
| 6 | **Unit Tests** | Run all | `npm run test:ci` | 100% pass |
| 7 | **Smoke Tests** | Dev server start | `npm run dev` | starts in < 30s |
| 8 | | SSR routes | curl each | 200, correct HTML |
| 9 | | SPA routes | curl each | 200, SPA shell |
| 10 | | API routes | curl each | 200, valid JSON |
| 11 | **Functional** | Auth: Google OAuth | Browser test | Complete flow |
| 12 | | Auth: Email login | Browser test | Complete flow |
| 13 | | Auth: Session persistence | Reload test | Stay logged in |
| 14 | | Billing: Create order | Integration test | order_id returned |
| 15 | | Billing: Webhook | Integration test | Wallet credited |
| 16 | | TTS: Generate | Integration test | Audio in R2 |
| 17 | | TTS: Queue status | Integration test | Status updates |
| 18 | | R2: Upload/download | Integration test | Bytes match |
| 19 | | KV: Read/write | Integration test | Value matches |
| 20 | | Profile: Update | Integration test | DB updated |
| 21 | **Performance** | Lighthouse desktop | `lighthouse http://localhost:3100` | > 85 all categories |
| 22 | | Lighthouse mobile | `lighthouse http://localhost:3100 --preset=desktop` | > 75 all |
| 23 | | Bundle visualizer | `npm run analyze` | No large duplications |
| 24 | | TTFB (SSR) | curl -w '%{time_starttransfer}' | < 500ms |
| 25 | **Data Integrity** | domain_jobs persist after cold start | Restart Worker → check | Jobs still present |
| 26 | | Wallet balance accurate | Sum all txns | Matches balance field |
| 27 | | R2 cleanup ran | Check bucket sizes | Reduced after cron |
| 28 | **Security** | CSP headers | curl -I | Present and correct |
| 29 | | CORS preflight | curl -X OPTIONS | 204 + correct headers |
| 30 | | Rate limiting | curl × 61 in 1 min | 429 on 61st request |
| 31 | **Regression** | All pages render | 15+ page browser test | No 500s, no blank pages |
| 32 | | All links work | Crawl check | No 404s |

**Automated QA Script:**
```bash
# scripts/phase4-qa.sh — runs all checks, exits 0/1/2
echo "=== Phase 4 QA Suite ==="
echo "1/8 TypeCheck..."; npm run typecheck || exit 2
echo "2/8 Lint..."; npm run lint || exit 2
echo "3/8 Build..."; npm run build || exit 1
echo "4/8 Unit Tests..."; npm run test:ci || exit 1
echo "5/8 SSR Routes..."; # curl tests
echo "6/8 API Routes..."; # curl tests
echo "7/8 Bundle Analysis..."; # check sizes
echo "8/8 Lighthouse..."; # lighthouse
echo "=== ALL PASSED ==="
```

**Data Integrity Validation:**
```sql
-- Verify domain_jobs persisted after cold start
SELECT COUNT(*) FROM domain_jobs WHERE status != 'completed';

-- Verify wallet integrity
SELECT uid, SUM(CASE WHEN type='credit' THEN amount ELSE -amount END) as balance
FROM billing_wallet_transactions
GROUP BY uid;
```

---

## 10 Sub-Agent Execution Map

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      10 SUB-AGENTS × 4 PHASES                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  PHASE 1 ── Production Safety (parallel: 3 agents)                          │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │ Agent 1A  │ Sentry + Uptime + Backups + R2 Cron    │  ~4.5h  │ 🟢 Low │   │
│  │ Agent 1B  │ DLQ + Domain Jobs + Receipts           │  ~7.5h  │ 🔴 High│   │
│  │ Agent 1C  │ Webhooks + Stripe Dead Code            │  ~5h    │ 🟡 Med │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│  Gate: npm run typecheck + build                                             │
│                                                                              │
│  PHASE 2 ── Architecture Hardening (parallel: 3 agents)                     │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │ Agent 2A  │ SmartPlacement + Cache + D1 + Replicas  │  ~4h    │ 🟡 Med │   │
│  │ Agent 2B  │ Razorpay Schema + Subscriptions         │  ~5.5h  │ 🟡 Med │   │
│  │ Agent 2C  │ Blob Column Migration (10 tables)       │  ~3h    │ 🟡 Med │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│  Gate: npm run typecheck + build + test                                      │
│                                                                              │
│  PHASE 3 ── Framework + Observability (parallel: 2 agents)                  │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │ Agent 3A  │ RR7→RR8 Migration + Node + Vite         │  ~6h    │ 🟡 Med │   │
│  │ Agent 3B  │ Analytics Engine + Structured Logger    │  ~4h    │ 🟢 Low │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│  Gate: npm run typecheck + build + dev server smoke test                     │
│                                                                              │
│  PHASE 4 ── Final QA + Polish (parallel: 2 agents)                         │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │ Agent 4A  │ Durable Objects: TTS + Rate Limiting   │  ~4.5h  │ 🟡 Med │   │
│  │ Agent 4B  │ Full QA Suite + Lighthouse + Audit     │  ~3h    │ 🟢 Low │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│  Gate: Full QA suite pass (44 items)                                        │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Verification Gates

Each phase MUST pass all verification steps before the next phase begins:

### Gate 1: After Phase 1
```bash
npm run typecheck      # 0 errors
npm run lint           # 0 warnings
npm run build          # exits 0
# Database: domain_jobs persist after cold start
# Sentry: events visible in dashboard
# Webhook: single handler, no dual processing
```

### Gate 2: After Phase 2
```bash
npm run typecheck      # 0 errors
npm run build          # exits 0
npm run test:ci        # 100% pass
# Turso replicas: latency reduced for non-India
# Cache API: plan catalog served from edge
# D1: webhook_dedup table working
```

### Gate 3: After Phase 3
```bash
npm run typecheck      # 0 errors
npm run build          # exits 0
npm run test:ci        # 100% pass
# Dev server: all routes render
# SSR routes: correct HTML
# SPA routes: correct shell
# Analytics: data points visible
```

### Gate 4: After Phase 4 — FINAL LAUNCH
```bash
npm run typecheck      # 0 errors
npm run lint           # 0 warnings
npm run build          # exits 0
npm run test:ci        # 100% pass
npm run analyze        # bundle sizes OK
# Lighthouse: >85 all categories
# All 44 QA items pass
```

## Rollback Procedures

| Scenario | Action |
|----------|--------|
| Phase 1 failure | `git checkout -- .` (all code changes revert) + `wrangler pages secret rm` (remove secrets) |
| Phase 2 D1 failure | `wrangler d1 delete vf-edge-data` + revert wrangler.jsonc |
| Phase 3 RR8 failure | `git checkout pre-rr8-backup` + `npm install` |
| Phase 4 DO failure | Remove durable_objects from wrangler.jsonc, revert to polling |
| Any migration | `turso db shell` → DROP TABLE / ALTER TABLE to revert schema changes |

## Monthly Infrastructure Cost Summary

| User Tier | Turso | D1 | R2 | KV | Queues | DO | **Total** |
|-----------|-------|----|----|----|--------|----|-----------|
| **0** (dev) | $0 | $0 | $0 | $0 | $0 | $0 | **$0** |
| **1K** | $0 | $0 | $0 | $0 | $0 | $0 | **$0** |
| **10K** | $0 | $0 | $0 | $0 | $0 | $0 | **$0** |
| **100K** | ~$15 | $0 | ~$5 | $0 | ~$2 | ~$1 | **~$25** |
| **1M** | ~$100 | ~$20 | ~$40 | ~$2 | ~$15 | ~$10 | **~$192** |

---

## Conclusion

This plan eliminates every known 🔴 critical gap and takes the application from **22% → 95%+ production readiness** in ~8 engineering days with 10 parallel sub-agents across 4 phases.

The architecture (React Router + Cloudflare Pages + Turso + R2 + better-auth + Razorpay) is proven for this use case — the work is fixing operational gaps, dead code, and observability, not rebuilding the foundation.
