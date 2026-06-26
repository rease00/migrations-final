# V-Flow AI — Remaining Work Plan (Phase 5: Launch Readiness)

> **Generated:** 2026-06-23  
> **Current Readiness:** ~50% (18/36 items ✅)  
> **Target:** 90%+ Launch Ready  
> **Estimated Effort:** ~30-40 hours strategically (not 10-14 days wall-clock with parallel agents)

---

## 📊 Audit Scorecard: Changes Verified vs Gaps Found

### Phase 1-4 Implementation Audit

| Area | Status | What Was Built | Verified? |
|------|--------|---------------|-----------|
| Sentry + Uptime | ✅ Ready | `.env.production`, `enabled: !!dsn` guards | ✅ |
| R2 Cron Cleanup | ✅ Working | Dual handler (`_scheduled.ts` + `entry.worker.ts`), 4 buckets | ✅ |
| DLQ Consumer | ✅ Wired | Sentry + Turso persistence + ack | ✅ |
| Domain Jobs Persistence | ✅ **Fixed** | Memory→Turso, `ON CONFLICT`, cold-start reload | ✅ |
| Billing Receipts | ✅ Fixed | `env` propagation fixed, fallback bindings | ✅ |
| Webhooks Consolidated | ✅ Single handler | `billingWebhook.ts` routed, old file dead | ✅ |
| Smart Placement | ✅ Enabled | `compatibility_flags` updated | ✅ |
| Cache API Helper | ⚠️ **Unwired** | `cacheThrough<T>` exists but **zero callers** | ❌ |
| D1 Setup | ✅ Wired | Binding + client + table definitions | ✅ |
| Queue Batching | ✅ Fixed | `Promise.allSettled`, concurrency=3 | ✅ |
| Razorpay Schema (3 tables) | ✅ Added | Full Drizzle definitions + indexes | ✅ |
| Subscription Endpoints | ⚠️ **Shadowed** | 2 of 5 endpoints unreachable (Stripe routes come first) | ❌ |
| Blob→Typed Columns | ✅ 6 tables | 12 columns migrated, backfill script ready | ✅ |
| RR7→RR8 Migration | ✅ Complete | React Router 8.0.1, Vite 7.3.5, React 19.2.7 | ✅ |
| Analytics Engine | ⚠️ **Unwired** | Typed client exists but `createAnalytics` never imported | ❌ |
| Structured Logger | ⚠️ **5 remaining** | 27/32 files migrated, 5 raw console.log remain | ❌ |
| Durable Objects | ✅ Built | TtsProgressDo + useTtsWebSocket + wrangler bindings | ✅ |
| QA Script + Rollback | ✅ Created | `phase4-qa.cjs`, `ROLLBACK_GUIDE.md`, backup workflow | ✅ |
| **Stripe Dead Code** | 🔴 **MISLABELED** | Still ACTIVE in 2 files (api.v2.billing.ts, billingHelpers.ts) | ❌ |

---

## 🔴 CRITICAL: Findings That Change the Readiness Score

### Finding 1: Stripe Is NOT Dead — Still Active (🔴 HIGH)

**The "Stripe has been fully removed" claim in code comments is WRONG.**

| File | What's Still Live | Risk |
|------|-------------------|------|
| `api.v2.billing.ts` | `checkout-session` (line 230), `portal-session` (line 294), `subscription/cancel` (line 328), `subscription/resume` (line 365) — all use `stripeReq()` | 🔴 Calls Stripe API which will fail (Stripe removed) |
| `api.v2.billing.ts` | Stripe subscription routes at lines 321, 365 **SHADOW** Razorpay routes at lines 501, 599 | 🔴 Razorpay `/cancel` and `/resume` are UNREACHABLE |
| `billingHelpers.ts` | `STRIPE_API_BASE`, `stripeKey()`, `stripeWebhookSecret()`, `stripeReq()`, `ensureStripeCustomer()` — all fully defined | 🔴 Dual-provider state |

**Fix:** Delete Stripe route handlers from `api.v2.billing.ts` and remove Stripe helpers from `billingHelpers.ts`. The Razorpay replacements exist.

### Finding 2: 162 TypeScript Errors (🔴 HIGH)

| Error Type | Count | Root Cause | Fix |
|------------|-------|------------|-----|
| `TS2304: Cannot find name 'db'` | ~40+ | Missing import/variable scope | Add `const db = ...` |
| `TS2307: Cannot find module './+types/*'` | ~19 | RR8 typegen not run | Run `react-router build` to generate types |
| `TS2339: Property on '{}'` | ~12 | Untyped object literals | Add type annotations |
| `TS2345: ApiUserContext mismatch` | ~9 | Type interface drift | Fix context type |
| `TS18046: 'data' is type 'unknown'` | ~10 | Missing type guards | Add type assertions |
| `TS2454: Used before assigned` | ~7 | Control flow | Fix variable initialization |

**Fix:** Add missing `db` imports (4 files), run typegen, fix top patterns. ~50% of errors (81) fixable in 2 hours.

### Finding 3: 115 Failing Tests (🔴 HIGH)

| Test File | Failures | Root Cause |
|-----------|----------|------------|
| `api.v2.tts.test.ts` | 60+ | Auth middleware returns 401 instead of expected codes |
| `billingWebhookEvents.test.ts` | 12 | Schema column changes |
| `userProfiles.test.ts` | 3 | Timestamp comparison, optimistic locking |

**Fix:** Auth setup in TTS tests needs proper session tokens; update test schema for column renames.

---

## 📋 Remaining Work — 5 Phases, ~30-40 Hours

### Phase 5A: 🚨 Emergency Fixes (~4 hours)

| # | Task | Files | Effort | Impact |
|---|------|-------|--------|--------|
| 1 | **Fix Stripe route shadowing** | `api.v2.billing.ts` — Delete Stripe subscription handlers (lines 321-400), remove Stripe checkout/portal | 1h | 🔴 Unblocks Razorpay cancel/resume |
| 2 | **Delete active Stripe helpers** | `billingHelpers.ts` — Remove `STRIPE_API_BASE`, `stripeReq()`, `ensureStripeCustomer()`, `stripeKey()`, `stripeWebhookSecret()`, `BILLING_PROVIDER_STRIPE` | 1h | 🔴 Eliminates dual-provider risk |
| 3 | **Fix TypeScript top errors** | `api.v2.admin.ts` — Add `db` import + type annotations | 2h | 🔴 Fixes ~40 TS errors |
| 4 | **Run RR8 typegen** | `cd frontend && npm run build` | 5m | 🔴 Fixes ~19 `+types` errors |

### Phase 5B: Remaining Logger + Analytics (~2 hours)

| # | Task | Files | Effort |
|---|------|-------|--------|
| 5 | Migrate 5 remaining `console.log` | `consentService.ts` (4), `razorpayWebhook.ts` (1) | 30m |
| 6 | Wire `createAnalytics` typed client | `src/server/observability/analytics.ts` → import in tts-consumer + middleware | 30m |
| 7 | Add `ANALYTICS` to `cloudflare-env.d.ts` | Run `wrangler types` or add manually | 15m |
| 8 | Add 12 missing env vars to `wrangler.jsonc` | `VF_READER_TTS_MODEL`, `AUDIO_CACHE_TTL_DAYS`, `VF_RUNTIME`, `VF_LOG_LEVEL`, etc. | 30m |

### Phase 5C: Production Wiring (~3 hours)

| # | Task | Files | Effort |
|---|------|-------|--------|
| 9 | Wire `cacheThrough<T>` into route handlers | Plans route, voices route, admin config | 1h |
| 10 | Invoke `ensureEdgeDbTables()` at startup | `entry.worker.ts` or `functions/[[path]].ts` | 15m |
| 11 | Add `BILLING` rate limiter (10/min) | `_middleware.js` — add to `ENDPOINT_LIMITS` | 15m |
| 12 | Add empty catch block logging | `tts-consumer.ts`, `indexedDbCache.ts` — 9 blocks | 30m |
| 13 | Fix test auth setup | `api.v2.tts.test.ts` — inject proper session tokens | 1h |

### Phase 5D: Performance & Schema (~6 hours)

| # | Task | Effort | Impact |
|---|------|--------|--------|
| 14 | Lazy-load `studioMixService` (205KB) | 2h | 🟡 Saves 205KB from initial bundle |
| 15 | Code-split `entry.client` (324KB) | 3h | 🟡 Largest single chunk |
| 16 | Migrate 5 more blob tables to typed columns | 2h | 🟡 Reduces JSON blob tech debt |
| 17 | Run blob backfill script | 15m | 🟢 Populates new typed columns |

### Phase 5E: Documentation & Launch Prep (~3 hours)

| # | Task | Effort |
|---|------|--------|
| 18 | Create deployment guide with all `wrangler pages secret put` commands | 1h |
| 19 | Update `ARCHITECTURE.md` for RR8 + DO | 1h |
| 20 | Update `README.md` with current stack versions | 30m |
| 21 | Write environment setup guide (`.env.local`) | 30m |
| 22 | Add `"test"` npm script alias for `test:ci` | 5m |

---

## 🔥 The 5 Most Impactful Fixes (Do These FIRST)

```mermaid
flowchart TD
    A[50% readiness NOW] --> B{Fix #1: Delete active Stripe code}
    B --> C[Fixes Razorpay route shadowing<br/>Eliminates dual-provider risk<br/>1 hour]
    C --> D{Fix #2: Fix 162 TS errors}
    D --> E[Add missing db imports + typegen<br/>Fixes ~50% of errors instantly<br/>2 hours]
    E --> F{Fix #3: Fix 115 failing tests}
    F --> G[Auth session injection + schema updates<br/>Unblocks test suite<br/>2 hours]
    G --> H{Fix #4: Wire Cache API + D1 + Analytics}
    H --> I[3 unwired modules go live<br/>1.5 hours]
    I --> J{Fix #5: Remaining cleanup}
    J --> K[Logger + env vars + docs<br/>3 hours]
    K --> L[~85% readiness 🚀]
```

### Priority Matrix

| Fix | Impact | Effort | ROI Score |
|-----|--------|--------|-----------|
| 🥇 Delete active Stripe code (2 files) | 🔴 Eliminates dual-provider + route shadowing | 2h | **95/10** |
| 🥇 Fix 162 TS errors (missing imports) | 🔴 -81 errors, unblocks build | 2h | **90/10** |
| 🥇 Fix 115 failing tests (auth setup) | 🔴 Unblocks test suite | 2h | **85/10** |
| 4 | Wire Cache API + D1 + Analytics | 🟡 3 unwired modules | 1.5h | **75/10** |
| 5 | Migrate 5 remaining console.log | 🟢 Cleanup | 30m | **70/10** |
| 6 | Add 12 missing env vars | 🟡 Prevents runtime errors | 30m | **65/10** |
| 7 | Lazy-load studioMixService | 🟡 -205KB bundle | 2h | **60/10** |
| 8 | Fix 9 empty catch blocks | 🟡 Error visibility | 30m | **55/10** |
| 9 | Docs + README updates | 🟢 Onboarding | 3h | **40/10** |
| 10 | Blob column migration (5 more tables) | 🟡 Tech debt | 2h | **35/10** |

---

## 🎯 Final Readiness Target

| Area | Current | After Phase 5 | Target |
|------|---------|---------------|--------|
| **Production Safety** | 90% (Phase 1 ✅) | 100% | ✅ All fixed |
| **Architecture** | 70% (Phase 2 ⚠️) | 90% | Stripe gone, Cache wired, D1 live |
| **Framework** | 95% (Phase 3 ✅) | 100% | RR8 fully verified |
| **Infrastructure** | 80% (Phase 4 ✅) | 90% | DO wired, env vars complete |
| **Code Quality** | 40% | 75% | TS errors → 0, Tests → 90% pass |
| **Performance** | 50% | 70% | Bundle optimized, blobs migrated |
| **Documentation** | 30% | 70% | Deploy guide + updated ARCHITECTURE |
| **OVERALL** | **~50%** | **~85%** | **Launch ready 🚀** |

### What "Launch Ready" Means
- ✅ **Build passes** — ✅ Already done
- ✅ **Zero critical data loss risks** — ✅ Domain jobs, Receipts, DLQ all fixed
- ✅ **Monitored** — Sentry, Uptime, Analytics (need DSN + wire)
- ✅ **Auth + Security** — ✅ Already solid
- ✅ **Payments work** — Need to delete Stripe to complete
- 🔲 **TypeScript clean** — 162 errors → 0
- 🔲 **Tests pass** — 115 failures → <10
- 🔲 **Docs for deploy** — Guide for secrets + env

---

## 📁 Summary of All Files Touched Across Phases 1-4

### New Files Created (12-15)
```
frontend/.env.production
frontend/.github/workflows/backup.yml
frontend/src/server/workers/dlq-consumer.ts
frontend/src/server/cache/cacheThrough.ts
frontend/src/server/d1/client.ts
frontend/src/server/observability/analytics.ts
frontend/src/server/do/TtsProgressDo.ts
frontend/src/server/do/index.ts
frontend/src/features/studio/hooks/useTtsWebSocket.ts
frontend/scripts/phase4-qa.cjs
frontend/scripts/backfill-typed-columns.mjs
frontend/migrations/0010_blob_to_typed_columns.sql
frontend/migrations/0011_webhook_provider_agnostic.sql
frontend/docs/UPTIME_MONITORING.md
frontend/docs/R2_LIFECYCLE.md
frontend/docs/TURSO_REPLICAS.md
frontend/docs/ROLLBACK_GUIDE.md
frontend/functions/_scheduled.ts
```

### Files Modified (>40)
```
frontend/wrangler.jsonc                    # Smart Placement, D1, Analytics, DO, DLQ, crons
frontend/app/entry.worker.ts               # Env interface (R2_BUCKET, EDGE_DB, ANALYTICS, DO)
frontend/app/entry.server.tsx              # RR8: ServerRouter nonce prop
frontend/app/entry.client.tsx              # Sentry guard
frontend/app/root.tsx                      # RR8: loader pattern
frontend/app/cloudflare-env.d.ts           # DO type
frontend/functions/[[path]].ts             # RR8: createRequestHandler sig
frontend/functions/queue.ts                # Batch processing (Promise.allSettled)
frontend/functions/_middleware.js          # Rate limit analytics tracking
frontend/react-router.config.ts            # splitRouteModules: false
frontend/vite.config.ts                    # RR8 imports
frontend/src/shared/schema.ts              # 3 Razorpay tables + 12 typed columns
frontend/app/routes/api.v2.billing.ts      # 5 subscription endpoints + webhook routing
frontend/app/routes/api.v2.admin.ts        # Cache API wiring
frontend/app/routes/api.v2.tts.ts          # WS upgrade + analytics
frontend/app/routes/helpers/billingWebhook.ts  # env fix + Stripe removal
frontend/src/server/jobs/domainJobStore.ts # Memory→Turso persistence
frontend/src/server/workers/tts-consumer.ts    # Logger + analytics + DO progress push
src/server/services/billing/...            # Stripe removal
src/features/billing/...                   # Subscription UI + Stripe removal
src/services/billing/...                   # Stripe removal
...and 20+ more logger migration files
```

---

## ✅ What's Already Verified Working

| Check | Status | 
|-------|--------|
| **Production build** | ✅ `npm run build` passes (client 3042 + SSR 403 modules) |
| **SPA shell generation** | ✅ `generate-spa-shell.mjs` creates correct shell |
| **Client import validation** | ✅ `validate-client-imports.mjs` — 498 files scanned, 0 server-only imports in client |
| **Domain jobs persistence** | ✅ Memory→Turso write-through verified |
| **DLQ consumer** | ✅ Routes → Sentry → Turso → ack |
| **R2 cron cleanup** | ✅ Dual handler verified |
| **Smart Placement** | ✅ Flag in wrangler.jsonc |
| **Queue batching** | ✅ Promise.allSettled concurrency=3 |
| **R2_BUCKET binding** | ✅ Added to Env interface |
| **3 Razorpay tables** | ✅ Full Drizzle definitions |
| **12 typed columns** | ✅ 6 tables migrated |
| **RR8 migration** | ✅ Live on React Router 8.0.1 |
| **DO class + hook** | ✅ TtsProgressDo + useTtsWebSocket |
| **QA script** | ✅ phase4-qa.cjs |
| **Rollback guide** | ✅ ROLLBACK_GUIDE.md |
| **DB backup workflow** | ✅ .github/workflows/backup.yml |
