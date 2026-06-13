# 🗄️ Database Audit Report — V-Flow AI

**Date:** 2026-06-11  
**Session:** `master-20260611-full`  
**Platform:** Turso (libsql) — NATIVE, NO D1  
**Target Scale:** 10M+ users  
**Audit Scope:** Schema, Queries, Platform, Migrations, Concurrency  

---

## Executive Summary

| Metric | Score | Rating |
|--------|:-----:|:------:|
| Schema Architecture | 52/100 | 🔴 HIGH |
| Query Performance & Indexes | 48/100 | 🔴 HIGH |
| Platform & Cost Strategy | 72/100 | 🟡 MEDIUM |
| Migration & Schema Evolution | 55/100 | 🔴 HIGH |
| Connection Resiliency & Concurrency | 45/100 | 🔴 HIGH |
| **Overall DB Health** | **54/100** | **🔴 HIGH** |

### Top 3 Critical Issues
1. **No database transactions anywhere** — every balance update has a race condition
2. **25+ tables lack FK constraints** — orphaned data guaranteed on user deletion
3. **25 payloadJson tables not migrated** — only 30% of jsonTable→typed migration complete

---

## Platform Recommendation: ✅ Turso (Keep)

**Turso is the correct platform choice for this project.** After comparing 5 platforms:

| Platform | Verdict |
|----------|---------|
| **Turso (current)** | ✅ **Recommended** — best free tier ($0 up to 50M row reads), edge HTTP client works flawlessly in Workers, FTS5 + vector search support |
| Cloudflare D1 | ❌ Excluded per requirements — but even without that restriction, Turso's higher free read limit (50M vs 5M) and FTS5 make it superior |
| Neon (Postgres) | 🔀 Potential migration target at 5M+ users if write throughput becomes a bottleneck |
| Supabase (Postgres) | 🔀 Higher cost at scale ($300-1500/mo at 10M) — only consider if Row Level Security needed |
| PlanetScale (MySQL) | ❌ Unnecessarily expensive for this stage ($39/mo minimum paid) |

### Cost Projection (Turso)

| Tier | Users | Monthly Cost | Key Limits Hit |
|:----:|:-----:|:------------:|----------------|
| 🆓 Free | 0-1K | **$0** | 2GB storage, 50M row reads |
| 🚀 Growth | 1K-100K | **$0-9** | Storage upgrade at ~3GB |
| 📈 Scale | 100K-1M | **$9-45** | Embedded replicas for global reads |
| 🏢 Large | 1M-10M | **$45-180** | Write bottleneck — consider sharding/queue |
| 🏛️ Enterprise | 10M+ | **$180-500+** | Horizontal sharding or Postgres migration |

---

## 🔴 Critical Findings (4)

### CR-001: No database transactions — every balance update has race conditions
**Severity: CRITICAL | Files: All service files**

Zero explicit database transactions exist in the codebase. Every SELECT-then-UPDATE pattern (read balance → calculate → write back) has a race condition window. Under concurrent load, two requests can read the same balance, both calculate a deduction, and the second write overwrites the first — causing lost updates (e.g., double-charging a user for one generation).

**Fix:** Wrap multi-step operations in `db.transaction()`. Balance updates should use atomic SQL: `UPDATE wallets SET vn_balance = vn_balance - ? WHERE uid = ?`.

### CR-002: Optimistic locking dead code — version column exists but never used
**Severity: CRITICAL | File: shared/schema.ts + services**

The `version` column on `user_profiles` was added in migration 0003 but **zero lines of application code** read, check, or increment it. It's dead schema. Without version checks, concurrent updates to user profiles cause silent overwrites of one another's changes.

**Fix:** Implement version check on all profile and wallet updates. Retry on version mismatch.

### CR-003: 25+ tables lack FK constraints — orphaned data guaranteed
**Severity: CRITICAL | File: shared/schema.ts**

Of 38+ tables, only ~12 have actual `.references()` FK constraints. When a user is deleted (GDPR, admin action, account deletion), there is no cascade cleanup to 25+ related tables. Orphaned rows accumulate forever, causing storage bloat and potential data leakage.

**Fix:** Add `.references(() => users.uid, { onDelete: 'cascade' })` to all uid/userId columns across every table.

### CR-004: 25 payloadJson tables not migrated — jsonTable→typed only 30% done
**Severity: CRITICAL | File: shared/schema.ts**

Migrations 0003 and 0004 added typed columns to 4 tables, but 25 tables still use payloadJson for structured relational data. 8 of these already have typed columns defined (billing_*, studio_*, admin_*), making payloadJson **fully redundant** on those tables. The remaining 12 need typed column additions plus a migration.

**Fix:** Phase 1 — immediately stop writing payloadJson to the 8 tables where typed columns already exist. Phase 2 — add typed columns to remaining tables. Phase 3 — drop payloadJson.

---

## 🔴 High Findings (12)

### Schema & Architecture
- **SCH-003:** Monetary values stored as REAL (float) — use integer cents (paise)
- **SCH-004:** `account_profiles` duplicates `user_profiles` — deprecated table
- **SCH-005:** `walletsLegacy` alias points to `users` table — DATA CORRUPTION RISK
- **SCH-006:** `user_profiles.uid` has no FK to better-auth `user.id`

### Query Performance
- **QRY-001:** `account` (better-auth) `user_id` has no FK index — every auth JOIN scans
- **QRY-002:** 12 instances of `SELECT *` — fetches all columns unnecessarily
- **QRY-003:** `published_books` missing status/genre indexes — browse queries table scan

### Platform & Cost
- **CMP-005:** SQLite single-writer bottleneck at 1M+ users
- **CMP-006:** 2GB free storage limit reached early with audio metadata

### Migrations
- **MIG-002:** Migration 0001 includes ALTER COLUMN that forces table rebuild
- **MIG-003:** No rollback plan for any migration

### Concurrency
- **CR-003:** No retry logic on any DB operation — transient errors cause silent data loss
- **CR-004:** Empty catch blocks swallow DB errors — observability blind spot

---

## 📊 Detailed Scoring

### Schema Architecture: 52/100

| Table Group | Tables | Status |
|-------------|--------|--------|
| Core typed tables with FK | 12 | ✅ Good |
| Typed tables with payloadJson | 8 | 🟡 Dual-write |
| Pure payloadJson tables | 12 | 🔴 Need migration |
| Better-auth tables | 4 | 🟡 Missing indexes |
| Legacy/deprecated tables | 2 | 🔴 Should remove |

### Query Performance: 48/100
- 22/28 filter columns indexed (78% coverage)
- 12 SELECT * occurrences
- 2 missing pagination
- 0 explicit transactions

### Platform Cost: 72/100
- **Current spend:** $0/mo (free tier)
- **Projected at 10M:** $45-180/mo
- **Potential savings from caching:** $50-245/mo

### Migration Health: 55/100
- 5 migration files, sequentially numbered ✅
- No down scripts ❌
- 0 applied migrations currently out of sync with schema ✅
- jsonTable→typed migration 30% complete

### Connection Resiliency: 45/100
- Singleton Proxy pattern safe for Workers ✅
- Zero retry logic ❌
- Zero transactions ❌
- Zero query timeouts ❌
- Zero error logging on DB failures ❌

---

## 🏗️ Prioritized Fix Roadmap

### Phase 0 — Immediate (0-1 week) — $0 cost

| # | Issue | Effort | Impact |
|---|-------|--------|--------|
| 1 | Remove `walletsLegacy` alias | 1h | Eliminates data corruption risk |
| 2 | Add error logging to all catch blocks | 2h | Fixes observability blind spot |
| 3 | Stop writing `payloadJson` on 8 tables with typed columns | 4h | Eliminates redundant writes |
| 4 | Update `account/service.ts` to read typed columns | 4h | Eliminates JSON parse overhead |

### Phase 1 — Short-term (1-2 weeks)

| # | Issue | Effort | Impact |
|---|-------|--------|--------|
| 5 | Add FK constraints to 25+ tables | 8h | Fixes orphaned data |
| 6 | Add retry logic with backoff to all DB writes | 4h | Fixes transient error data loss |
| 7 | Wrap wallet/balance operations in transactions | 8h | Fixes race conditions |
| 8 | Add composite index on published_books (status, genre, rating) | 1h | Fixes browse table scan |
| 9 | Add index on account.user_id | 1h | Fixes auth JOIN scan |

### Phase 2 — Medium-term (2-4 weeks)

| # | Issue | Effort | Impact |
|---|-------|--------|--------|
| 10 | Convert 12 remaining payloadJson tables to typed columns | 16h | Eliminates JSON overhead |
| 11 | Add down scripts for all migrations | 4h | Enables rollback safety |
| 12 | Standardize timestamp types across all tables | 4h | Eliminates type confusion |
| 13 | Convert REAL monetary columns to integer cents | 8h | Fixes rounding errors |
| 14 | Deprecate account_profiles, migrate consumers | 8h | Eliminates dual-write |

### Phase 3 — Long-term (1-3 months)

| # | Issue | Effort | Impact |
|---|-------|--------|--------|
| 15 | Implement optimistic locking (use the version column!) | 8h | Write conflict safety |
| 16 | Add KV caching for monthly token usage | 4h | Reduces DB reads by 95% on hot path |
| 17 | Add KV caching for published book browse | 8h | Reduces DB reads by 80% on browse |
| 18 | Configure Turso embedded replicas | 4h | Global read latency reduction |
| 19 | Set up query timeouts with AbortController | 4h | Prevents request timeout cascade |
| 20 | Configure Turso usage monitoring + cost alerts | 2h | Cost visibility |

---

## 📈 10M+ Scalability Assessment

| Concern | Current State | 10M Readiness | Mitigation |
|---------|:------------:|:-------------:|------------|
| Read throughput | HTTP edge — unlimited | ✅ Ready | Embedded replicas for global distribution |
| Write throughput | SQLite WAL: 1 writer | ❌ Bottleneck | CF Queues for writes, consider Neon at 5M+ |
| Storage capacity | 2GB free → 100GB+ paid | 🟡 Need upgrade | $9/mo at ~3GB, purge TTS audio after 7 days |
| Row reads/mo | 50M free | 🟡 Monitor | Caching reduces reads by 80%+ on hot paths |
| Concurrent connections | Unlimited (HTTP) | ✅ Ready | No connection pool to exhaust |
| Multi-tenancy | uid on every table | ✅ Ready | Schema supports per-user data isolation |
| Data archival | No archival strategy | ❌ Missing | Need TTL-based archival for tts_generation_history |
| FTS5 search | Supported natively | ✅ Ready | Can scale to millions of documents |

---

## 📝 Summary

The database architecture has a **solid foundation** (Turso + Drizzle + HTTP edge client + good index coverage on key tables) but suffers from **critical operational gaps**:

1. **No transaction safety** — the biggest risk. Under load, balance operations WILL lose data.
2. **Incomplete jsonTable migration** — 30% done, 70% remaining. Every payloadJson query pays a JSON parsing tax.
3. **Missing FK constraints** — data integrity relies on application discipline, which is fragile.

The platform choice (Turso) is correct for this stage. The free tier covers up to ~50K active users. The migration path to Postgres (if ever needed) is well-supported by Drizzle's abstraction.

**Estimated total fix effort:** 90-120 developer-hours  
**Priority:** Fix transaction safety and FK constraints first — everything else is optimization.
