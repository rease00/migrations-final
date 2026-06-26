# 🔥 V-Flow AI — Destructive Mode Rebuild Plan

> **Generated:** 2026-06-22  
> **Codebase:** 576 files, ~80-100K LOC, 379 TS + 197 TSX  
> **Goal:** Burn the cruft, harden the foundation, ship production-ready

---

## Current State Assessment

```
┌─────────────────────────────────────────────────────────┐
│              CODEBASE HEALTH SCORECARD                    │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  Framework (RR7 + Vite + Tailwind)     9/10  ✅ Keep    │
│  Auth (better-auth + Turso)            7/10  ✅ Keep    │
│  Payments (Razorpay)                   5/10  ⚠️ Fix     │
│  Database (Turso)                      6/10  ⚠️ Optimize│
│  Schema quality                        4/10  🔴 Rebuild │
│  Dead code                            3/10  🔴 Destroy  │
│  Rate limiting                        2/10  🔴 Missing  │
│  Edge caching                         1/10  🔴 Missing  │
│  Job persistence                      1/10  🔴 Broken   │
│  Webhook routing                      2/10  🔴 Broken   │
│                                                          │
│  OVERALL                               4.2/10           │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

---

## Phase 0: SURVEY (Day 1) — Know Exactly What You're Killing

### 0.1 Stripe Corpse Removal (51 references across 22 files)

| File | What to Kill | Lines |
|------|-------------|-------|
| `shared/schema.ts` | `billingWebhookEvents` table (zombie) | 405-422 |
| `shared/schema.ts` | `billingStripeCustomers` table (zombie) | 428-443 |
| `shared/schema.ts` | `billingWalletTransactions.stripePaymentIntentId` column | 510 |
| `server/admin/service.ts` | `stripe_available`, `stripe_pending` account types; `stripeCustomerId` refs | 87-97, 318, 1270, 1819, 2025-2030 |
| `server/account/service.ts` | `stripeCustomerId: null` defaults; DELETE FROM billing_stripe_customers | 443, 880, 1438 |
| `services/accountService.ts` | `stripeCustomerId`, `stripeReady` type defs | 146, 231, 234 |
| `features/account/hooks/accountUtils.ts` | `stripeReady: false`, `stripeCustomerId: null` | 95, 98 |
| `features/billing/surface/BillingSurface.tsx` | Comments: "Stripe checkout session flow" | 26, 636 |
| `vite-env.d.ts` | `VITE_STRIPE_PUBLISHABLE_KEY` env type | 11 |
| `shared/r2Keys.ts` | R2 key generators for Stripe webhook/session | 55, 153 |
| `shared/plans.ts` | "Stripe metadata", "Stripe status string" comments | 28, 54 |
| `shared/errors/formatFrontendError.ts` | `'stripe'` in error category | 124 |
| `shared/utils/sanitizeError.ts` | Regex matching `STRIPE_` prefix | 28 |
| `lib/r2-native.ts` | Comment: Stripe webhook events | 33 |
| `server/services/r2-lifecycle.ts` | Comment: Stripe session ID | 151 |
| `server/replatform/contracts.ts` | Comment: Stripe + Razorpay | 33 |
| `server/services/billing/walletService.ts` | Warning comment | 2 |
| `server/services/billing/dunningService.ts` | Warning comment | 2 |
| `wrangler.jsonc` | Comments about STRIPE_SECRET_KEY removal | ~140 |

### 0.2 Dead Webhook Route

```
/shared/api/routes.ts line 35:
  webhook: /api/v2/billing/webhook  →  NO HANDLER EXISTS

/server/workers/tts-consumer.ts lines 224-233:
  handleBillingWebhook() writes to billing_webhook_events via raw SQL
  → D1 binding missing → silently fails
  → Even if D1 existed, no business logic triggered
```

### 0.3 Schema Blob Audit (25 untyped columns)

| Table | Blob Column | Typed Columns |
|-------|------------|---------------|
| `accountProfiles` | `payloadJson` | uid, userId, displayName, email, status |
| `accountEntitlements` | `payloadJson` | plan, status, monthlyVfLimit, monthlyTextLimit, ttsRpm |
| `accountNotificationInbox` | `payloadJson` | notificationId, uid |
| `accountSupportConversations` | `payloadJson` | conversationId, uid, subject, status, lastMessageAt |
| `accountSupportMessages` | `payloadJson` | messageId, conversationId, uid |
| `accountCharacters` | `payloadJson` | uid, charId |
| `studioSessions` | `payloadJson` | id, uid, type, status, name |
| `studioCharacterPresets` | `payloadJson` | id, uid, name, voiceId, model, engine |
| `voiceCloneJobs` | `payloadJson` | id, ownerUid, status |
| `domainJobs` | `payloadJson` | id, uid, type, status, errorMessage, completedAt |
| `billingOperations` | `payloadJson` | id, uid, type, status, amount, description |
| `billingWebhookEvents` | `payloadJson` | id, stripeEventId, type, status, processedAt |
| `billingStripeCustomers` | `payloadJson` | customerId, uid, email, name, status, paymentMethodId |
| `billingCoupons` | `payloadJson` | code, type, value, maxRedemptions, currentRedemptions, status, expiresAt |
| `billingCouponRedemptions` | `payloadJson` | redemptionId, uid, couponCode, creditedVf, channel, status |
| `billingWalletTransactions` | `payloadJson` | transactionId, uid, type, amount, currency, description, status, stripePaymentIntentId |
| `adminAuditEvents` | `payloadJson` | eventId, sequence, ts, actorUid, action, resourceType, subjectUid |
| `adminRbacAssignments` | `payloadJson` | uid, role, permissions, grantedBy |
| `adminRecords` | `payloadJson` | recordId, collection |
| `adminConfig` | `payloadJson` | configKey, value, description |
| `voices` | `metadataJson` | id, name, ... |
| `generations` | `settingsJson` | id, uid, ... |
| `studioQueue` | `settingsJson` | id, uid, ... |
| `watermarkMetadata` | `extraJson` | id, ... |

---

## Phase 1: DESTROY (Days 1-3) — Remove Everything Dead

### 1.1 Delete Stripe Dead Code

**Effort:** 2-3 hours  
**Impact:** 🔴 Removes 51 zombie references, 2 dead tables, simplifies schema

```
ACTIONS:
1. Delete billingStripeCustomers table from schema.ts
2. Delete billingWebhookEvents table from schema.ts
3. Remove stripePaymentIntentId column from billingWalletTransactions
4. Remove all stripeCustomerId, stripeReady references from:
   - admin/service.ts
   - account/service.ts
   - accountService.ts
   - accountUtils.ts
5. Remove VITE_STRIPE_PUBLISHABLE_KEY from vite-env.d.ts
6. Remove Stripe R2 key generators from r2Keys.ts
7. Remove 'stripe' from error category array
8. Remove STRIPE_ regex from sanitizeError.ts
9. Clean all Stripe comments from plans.ts, r2-native.ts, r2-lifecycle.ts,
   contracts.ts, walletService.ts, dunningService.ts, BillingSurface.tsx
10. Clean wrangler.jsonc comments about STRIPE_ env vars
11. Run drizzle migration to drop dead tables + columns
12. Verify: grep -r "stripe\|Stripe\|STRIPE" frontend/src/ → 0 results
```

### 1.2 Fix Domain Job Store

**Effort:** 2-3 hours  
**Impact:** 🔴 Prevents data loss on every cold start

```
OPTION A (Recommended): Use Turso consistently
1. Remove D1 code path from domainJobStore.ts (getD1Database, ensureD1Schema)
2. Ensure domain_jobs table in schema.ts has all typed columns
3. Add Turso migration for domain_jobs if missing
4. Verify all CRUD operations go through Turso client

OPTION B: Add D1 binding
1. Create D1 database: wrangler d1 create vf-jobs
2. Add to wrangler.jsonc:
   "d1_databases": [{ "binding": "JOB_DB", "database_name": "vf-jobs", "database_id": "..." }]
3. Create migration for domain_jobs table on D1
4. Wire D1 client in domainJobStore.ts
5. Test: create job → Worker restart → job persists

DECISION: Option A is simpler. D1 is only worth it if job write throughput
exceeds 10K writes/day (free tier limit). At your current stage, Turso handles this.
```

### 1.3 Fix Webhook Routing

**Effort:** 3-5 hours  
**Impact:** 🔴 Payments may not process correctly

```
CURRENT STATE:
- /api/v2/billing/webhook → declared in routes.ts → NO HANDLER → 404
- tts-consumer.ts handleBillingWebhook() → writes to D1 → silently fails
- Actual Razorpay webhooks → unclear where they land

REQUIRED:
1. Create /api/v2/billing/razorpay/webhook handler:
   - Verify Razorpay signature (HMAC SHA256)
   - Idempotent processing (check event_id in billing_webhook_events)
   - Handle events: payment.captured, payment.failed, payment.refunded,
     subscription.activated, subscription.paused, subscription.cancelled
   - Return 200 immediately, process async via Queue

2. Register route in routes.ts:
   razorpayWebhook: `${API_ROUTE_FAMILIES.billing}/razorpay/webhook`

3. Add billing queue producer + consumer for async processing

4. Remove dead handleBillingWebhook from tts-consumer.ts

5. Test with Razorpay test mode:
   - Create test order → pay → verify webhook arrives
   - Verify wallet credit on payment.captured
   - Verify idempotency (send same event twice → only processed once)
```

---

## Phase 2: HARDEN (Days 3-7) — Make It Production-Ready

### 2.1 Enable Smart Placement (5 minutes, FREE)

```jsonc
// In frontend/wrangler.jsonc, change:
"compatibility_flags": ["nodejs_compat", "global_fetch_strictly_public"]
// To:
"compatibility_flags": ["nodejs_compat", "global_fetch_strictly_public", "smart_placement"]
```

**Impact:** Worker routes closer to Turso (ap-south-1). 30-50ms latency reduction for non-India users. Zero cost. Zero code change.

### 2.2 Deploy All Rate Limiters

**Effort:** 2-3 hours  
**Impact:** 🟡 Per-user protection against abuse

```
CURRENT: 1 WAF rule (GLOBAL_LIMITER, 60 req/min/IP)
DEFINED BUT UNDEPLOYED: 6 limiters in rateLimitConfig.ts

REQUIRED:
1. Deploy all 7 limiters in wrangler.jsonc:
   - GLOBAL_LIMITER: 60 req/min/IP (already deployed)
   - TTS_LIMITER: 15 req/min/user
   - VOICE_CLONE_LIMITER: 15 req/min/user
   - API_LIMITER: 60 req/min/user
   - ADMIN_LIMITER: 30 req/min/user
   - AUTH_LIMITER: 5 req/min/user
   - PUBLIC_LIMITER: 30 req/min/user

2. Wire better-auth rate limiting:
   - In better-auth.ts, configure actual limits instead of {}
   - Use built-in better-auth rateLimit plugin

3. Add application-level per-user rate checks in apiWrapper.ts
   (fallback if WAF rule is bypassed)
```

### 2.3 Schema Cleanup — Typed Columns for Top 10 Tables

**Effort:** 3-5 days  
**Impact:** 🟡 Type safety, query performance, no more JSON parsing

```
PRIORITY ORDER (by query frequency):

Week 1:
1. domainJobs — add typed columns for type, status, payload (partially done)
2. billingOperations — add typed columns for type, amount, status
3. billingWalletTransactions — add typed columns for type, amount, currency
4. accountEntitlements — add typed columns for plan, status, limits

Week 2:
5. studioSessions — add typed columns for config
6. studioCharacterPresets — add typed columns for voiceId, model, engine
7. voiceCloneJobs — add typed columns for progress, result
8. accountProfiles — add typed columns for preferences, metadata
9. adminConfig — add typed columns for value, description
10. adminAuditEvents — add typed columns for action, resourceType

APPROACH (expand-contract):
1. Add new typed columns (ALTER TABLE ADD COLUMN)
2. Write migration script to copy payloadJson → typed columns
3. Update application code to read/write typed columns
4. Keep payloadJson as fallback for unmigrated data
5. After all data migrated, DROP payloadJson column

Drizzle migration pattern:
- New migration file: 0006_typed-columns.sql
- ALTER TABLE domain_jobs ADD COLUMN payload_json TEXT;  -- already exists
- UPDATE domain_jobs SET type = json_extract(payload_json, '$.type');
- ... (for each column)
```

### 2.4 Add Cloudflare Cache API

**Effort:** 4-6 hours  
**Impact:** 🟢 30-50% reduction in Turso reads for SSR pages

```
WHERE TO CACHE:
1. Landing page responses (cache 5 min)
2. Plan catalog queries (cache 1 hour)
3. Voice preset queries (cache 30 min)
4. Public API responses (cache 1 min)

IMPLEMENTATION:
// In entry.server.tsx or route handlers:
const cacheKey = new Request(url.toString(), request);
const cached = await caches.default.match(cacheKey);
if (cached) return cached;

// ... generate response ...

const response = new Response(html, { headers: { 'Cache-Control': 'public, max-age=300' } });
await caches.default.put(cacheKey, response.clone());
return response;

COST: $0 (Cache API is free on Cloudflare)
```

### 2.5 Turso Read Replicas

**Effort:** 1-2 hours  
**Impact:** 🟢 Global low-latency reads

```
Turso supports read replicas via embedded replicas:
1. Create replica in another region (e.g., us-east-1 for US users)
2. Update client config:

   client = createClient({
     url: primaryUrl,
     authToken: token,
     syncUrl: replicaUrl,        // embedded replica sync
     syncInterval: 60,           // sync every 60 seconds
   });

3. Reads go to local embedded replica (50ms)
4. Writes go to primary (ap-south-1)

COST: Free tier includes 3 replicas
```

---

## Phase 3: BUILD (Days 7-14) — Add What's Missing

### 3.1 Razorpay Subscription Lifecycle

**Effort:** 3-5 days  
**Impact:** 🔴 Enables recurring revenue

```
NEW TABLES:
1. billing_razorpay_customers (user_id, razorpay_customer_id, created_at)
2. billing_subscriptions (id, user_id, plan, razorpay_subscription_id,
   status, current_period_start, current_period_end, created_at)

NEW ENDPOINTS:
1. POST /api/v2/billing/razorpay/subscription/create
   - Create Razorpay customer (if not exists)
   - Create subscription with plan_id
   - Return subscription_id + checkout URL

2. POST /api/v2/billing/razorpay/subscription/cancel
   - Cancel at period end (don't interrupt current access)

3. POST /api/v2/billing/razorpay/subscription/pause
   - Pause subscription

4. POST /api/v2/billing/razorpay/subscription/resume
   - Resume paused subscription

WEBHOOK HANDLERS:
- subscription.activated → update status to active, enable premium
- subscription.charged → renew billing cycle, generate invoice
- subscription.paused → downgrade access, schedule grace period
- subscription.cancelled → disable premium at period end
- subscription.failed → retry payment, notify user

CLIENT UI:
- Subscription management page (/app/billing/subscriptions)
- Show current plan, next billing date, cancel/pause buttons
- Payment history from Razorpay API
```

### 3.2 Billing Queue (Async Processing)

**Effort:** 2-3 days  
**Impact:** 🟡 Faster API responses, reliable processing

```
NEW QUEUE: vf-billing-jobs

PRODUCER:
- Webhook handler enqueues events immediately after signature verification
- Types: payment_captured, payment_failed, subscription_activated, etc.

CONSUMER:
- Processes events sequentially (batch=1)
- Handles: wallet credit, invoice generation, email notifications,
  subscription status updates, dunning

BENEFIT:
- Webhook handler returns 200 in <100ms (vs 2-5s for full processing)
- Failed events automatically retry (max 3 retries → DLQ)
- No data loss on Worker restart
```

### 3.3 Per-User Rate Limiting (In-Memory)

**Effort:** 4-6 hours  
**Impact:** 🟡 Prevents abuse

```
IMPLEMENTATION:
- In-memory Map<userId, { count: number, windowStart: number }>
- Reset window every 60 seconds
- Check at start of every API request in apiWrapper.ts

LIMITS:
- TTS: 15 req/min
- Voice Clone: 15 req/min
- General API: 60 req/min
- Auth: 5 req/min

FALLBACK: If Worker restarts, rate limits reset (acceptable —
abusers hit the WAF IP-based limit anyway)

FUTURE: Replace with DO-backed rate limiter at 10K+ users
```

### 3.4 Analytics Engine (Optional)

**Effort:** 1 day  
**Impact:** 🟢 Usage metrics without DB queries

```
NEW BINDING:
"analytics_engine": [{ "binding": "ANALYTICS", "dataset": "vf-usage" }]

TRACK:
- TTS generation count, latency, tokens used
- Billing funnel (view → checkout → payment → success)
- Feature adoption (studio, voices, characters, reader)
- Error rates by endpoint

FREE TIER: 1M datapoints/month
```

---

## Phase 4: SCALE (Days 14-30) — Prepare for 10K+ Users

### 4.1 Durable Objects for Real-time (When Needed)

**Trigger:** When TTS polling generates >1000 requests/minute

```
USE CASE: WebSocket-based TTS progress streaming

IMPLEMENTATION:
- Create TtsProgressDO class (Durable Object)
- Each DO tracks one user's active TTS jobs
- Client connects via WebSocket → DO pushes updates
- On TTS completion, consumer writes to DO → DO pushes to client

COST:
- Free: 1M requests/mo
- At 100 concurrent users: ~200K requests/mo (free tier covers it)
- At 1K concurrent users: ~2M requests/mo ($1.35 overage)

DO NOT ADD until you have paying users generating TTS frequently.
```

### 4.2 D1 for High-Frequency Edge Data (When Needed)

**Trigger:** When Turso row reads exceed 500M/month

```
MIGRATE TO D1:
- domain_jobs (high-frequency writes)
- billing_webhook_events (dedup store)
- rate_limit counters (if using DO-backed limiter)
- admin_config (rarely changing, read-heavy)

DO NOT ADD until Turso free tier is stressed.
```

### 4.3 Multi-Region Turso Replicas

**Trigger:** When users outside India exceed 20% of traffic

```
ADD REPLICAS:
- us-east-1 (US users)
- eu-west-1 (EU users)

USE: Turso embedded replicas with syncInterval=60
```

### 4.4 Queue Consumer Monitoring

**Effort:** 4 hours  
**Impact:** 🟡 Alerting on failed TTS jobs

```
IMPLEMENTATION:
- Add DLQ consumer that logs failed jobs to Sentry
- Add Cloudflare Workers Analytics for queue depth monitoring
- Alert when DLQ depth > 10 (meaning TTS pipeline is broken)
```

---

## Execution Timeline

```
┌─────────────────────────────────────────────────────────┐
│                    30-DAY REBUILD PLAN                    │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  WEEK 1: DESTROY + HARDEN                                │
│  ├── Day 1: Delete all Stripe dead code (2-3 hrs)        │
│  ├── Day 1: Enable Smart Placement (5 min)               │
│  ├── Day 1-2: Fix domain job store (2-3 hrs)             │
│  ├── Day 2-3: Fix webhook routing (3-5 hrs)              │
│  ├── Day 3-4: Deploy all rate limiters (2-3 hrs)         │
│  └── Day 4-5: Add Cloudflare Cache API (4-6 hrs)         │
│                                                          │
│  WEEK 2: SCHEMA + RAZORPAY                               │
│  ├── Day 6-7: Typed columns for top 10 tables (3-5 days) │
│  ├── Day 8-9: Razorpay subscription endpoints (3-5 days) │
│  └── Day 10: Billing queue + consumer (2-3 days)         │
│                                                          │
│  WEEK 3: POLISH + TEST                                   │
│  ├── Day 11-12: Per-user rate limiting (4-6 hrs)         │
│  ├── Day 13: Turso read replicas (1-2 hrs)               │
│  ├── Day 14: E2E testing of all flows                    │
│  └── Day 15: Load test at 1K concurrent                   │
│                                                          │
│  WEEK 4: DEPLOY + MONITOR                                │
│  ├── Day 16: Production deploy                           │
│  ├── Day 17-18: Monitor + fix issues                     │
│  ├── Day 19-20: Analytics Engine (optional)              │
│  └── Day 21-30: Iterate based on real user data          │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

---

## Cost Projections

### Current (Broken)
| Item | Monthly Cost |
|------|-------------|
| Turso (single region) | $0 (free tier) |
| R2 (5 buckets) | $0 (free tier) |
| KV | $0 (free tier) |
| Queues | $0 (free tier) |
| Workers | $0 (free tier, 500K req/mo) |
| **Total** | **$0** |

### After Rebuild (Still Free)
| Item | Monthly Cost |
|------|-------------|
| Turso (primary + 2 replicas) | $0 (free tier) |
| R2 (5 buckets) | $0 (free tier) |
| KV | $0 (free tier) |
| Queues (TTS + billing) | $0 (free tier) |
| Workers + Smart Placement | $0 (free tier) |
| Rate Limiting (7 rules) | $0 (free tier) |
| Cache API | $0 (free) |
| **Total** | **$0** |

### At 10K Users
| Item | Monthly Cost |
|------|-------------|
| Turso (approaching row-read limit) | ~$5 |
| R2 (audio storage growing) | ~$2 |
| Workers (exceeding free tier) | ~$5 |
| **Total** | **~$12** |

### At 100K Users
| Item | Monthly Cost |
|------|-------------|
| Turso | ~$15 |
| R2 | ~$5 |
| Workers | ~$15 |
| Durable Objects (if added) | ~$1.35 |
| Analytics Engine | $0 (free tier) |
| **Total** | **~$36** |

---

## Success Criteria

| Metric | Before | After |
|--------|--------|-------|
| Stripe references | 51 | 0 |
| Dead tables | 2 | 0 |
| Untyped blob columns | 25 | 15 (top 10 migrated) |
| Rate limiters deployed | 1/7 | 7/7 |
| Smart Placement | ❌ | ✅ |
| Webhook routing | Broken | Working |
| Job persistence | In-memory | Turso |
| Cache API | ❌ | ✅ |
| Edge latency (US user) | ~200ms | ~80ms |
| Monthly cost (10K users) | $0 (broken) | $12 (working) |

---

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Schema migration breaks existing data | Low | High | Test on staging first; keep payloadJson as fallback |
| Webhook handler misses edge cases | Medium | High | Idempotent processing + daily reconciliation cron |
| Rate limiter blocks legitimate users | Low | Medium | Start with generous limits, tighten based on data |
| Cache API serves stale data | Low | Low | Short TTLs (5 min for pages, 1 hour for config) |
| Turso replica lag causes inconsistency | Low | Low | Only use replicas for reads; writes always go to primary |

---

## Final Word

This plan is aggressive but realistic. The **Phase 1 destroy work** (Stripe cleanup + job store fix + webhook routing) is the most critical — without it, you have broken payments and data loss. Everything else is optimization.

**Start with Phase 1. Ship it. Then decide if Phase 2-4 is worth doing before launch or after.**

The beauty of your stack is that it's already correct at the framework level. You don't need to rebuild the house — you need to clean the basement, fix the plumbing, and paint the walls.
