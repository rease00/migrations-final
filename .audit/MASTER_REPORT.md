# Full-Stack Audit — Master Report

**Session:** master-20260611-full
**Date:** 2026-06-11T12:00:00.000Z
**Overall Score:** 69 / 100
**Project:** V-Flow AI — React 19 + RRv7 + CF Pages + Drizzle/Turso + better-auth

---

## Executive Summary

| Domain | Score | Status |
|--------|:-----:|--------|
| API Routes (api-scout) | **62/100** | 🟡 Multiple validation gaps, BOLA vulnerability |
| Database (db-archaeologist) | **68/100** | 🟡 payloadJson migration incomplete, missing FKs |
| Auth/Security (auth-sentinel) | **72/100** | 🟡 Email verification disabled, custom sign-in bypass |
| Type Safety (type-guardian) | **70/100** | 🟡 `as any` in admin routes, unchecked regex captures |
| Performance (perf-profiler) | **74/100** | 🟢 No lazy routes, store subscription risks |
| Testing (test-surveyor) | **65/100** | 🟡 139 tests but coverage gaps in API, stores, UI |
| CF Workers (worker-inspector) | **70/100** | 🟡 Duplicated config, `any`-typed env bindings |
| **OVERALL** | **69/100** | **🟡 4 critical, 12 high, 15 medium issues** |

---

## Domain Scores

```mermaid
quadrantChart
    title Health by Domain
    x-axis Low Score --> High Score
    y-axis Low Priority --> High Priority
    quadrant-1 Need Immediate Action
    quadrant-2 Monitor
    quadrant-3 Low Priority
    quadrant-4 Keep Up The Good Work
    "API Routes (62)": [0.62, 0.85]
    "Database (68)": [0.68, 0.70]
    "Auth (72)": [0.72, 0.80]
    "Type Safety (70)": [0.70, 0.55]
    "Performance (74)": [0.74, 0.35]
    "Testing (65)": [0.65, 0.65]
    "CF Workers (70)": [0.70, 0.50]
```

```mermaid
radar
    title Health by Domain
    "API Routes" : 62
    "Database" : 68
    "Auth/Security" : 72
    "Type Safety" : 70
    "Performance" : 74
    "Testing" : 65
    "CF Workers" : 70
```

---

## 🔴 Critical Issues (fix immediately)

| # | Issue | File | Domain | Effort |
|---|-------|------|--------|--------|
| C1 | **BOLA vulnerability in TTS job endpoints** — job results retrievable by any authenticated user via jobId without ownership check | `app/routes/api.v2.tts.ts` | API | 1 day |
| C2 | **Email verification disabled** — users can sign in without verified emails, enabling disposable email abuse | `src/server/auth/better-auth.ts` | Auth | 0.5 day |
| C3 | **Admin route uses `as any` on all Drizzle schema imports** — complete type safety bypass across admin API surface | `app/routes/api.v2.admin.ts` | Type Safety | 2 days |
| C4 | **No Zod validation on most API routes** — TTS, voice clone, AI, library, publishing endpoints accept unvalidated input | Multiple API routes | API | 3 days |
| C5 | **Raw SQL in admin route handler** — `ADMIN_SCHEMA` string bypasses Drizzle ORM, creates migration drift and SQL injection vector | `app/routes/api.v2.admin.ts` | DB | 1 day |

## 🟡 High Priority (fix this sprint)

| # | Issue | File | Domain | Effort |
|---|-------|------|--------|--------|
| H1 | **Missing foreign keys** on voice_clone_jobs, domain_jobs, billing_operations — no cascade deletes | `shared/schema.ts` | DB | 1 day |
| H2 | **Custom sign-in logic** bypasses better-auth's built-in rate limiting and brute force protection | `app/routes/api.auth.ts` | Auth | 1 day |
| H3 | **env parameter typed as `any`** in entry.worker.ts — no type safety on R2, KV, Queue, RateLimit bindings | `app/entry.worker.ts` | Workers | 0.5 day |
| H4 | **Dev header auth bypass** possible in non-prod environments via `VF_DEV_UID_HEADER_ENABLED` | `src/server/auth/requestAuth.ts` | Auth | 0.5 day |
| H5 | **10+ tables still use payloadJson pattern** — partial jsonTable -> typed column migration creates dual-write sync risk | `shared/schema.ts` (multiple tables) | DB | 3 days |
| H6 | **No route-based code splitting** — all 32 routes statically imported, increasing initial bundle | `app/routes.ts` | Perf | 2 days |
| H7 | **No integration tests for API auth flow** — custom sign-in/sign-up logic untested | `app/routes/api.auth.ts` | Testing | 1 day |
| H8 | **SSR/SPA boundary duplicated** in `functions/[[path]].js` and `app/routes.ts` — drift risk | `functions/[[path]].js` | Workers | 1 day |
| H9 | **account_profiles deprecated table** with no migration plan — duplicates user_profiles with sync risks | `shared/schema.ts` | DB | 2 days |
| H10 | **CORS origin lists duplicated** in 3 files — entry.worker.ts, apiWrapper.ts, _middleware.js | Multiple files | API/Auth | 0.5 day |
| H11 | **Standardized API response envelope missing** — some endpoints return `{ok, data}`, others plain text or varied JSON shapes | Multiple API routes | API | 2 days |
| H12 | **Rate limiting config duplicated** in both wrangler.jsonc and rateLimit.ts constants — drift risk | `src/server/rateLimit.ts` | Workers | 0.5 day |

## 🟢 Medium Priority (backlog)

| # | Issue | Domain | Effort |
|---|-------|--------|--------|
| M1 | Zustand stores lack narrow selector patterns — risk of excess re-renders | Perf | 2 days |
| M2 | No edge caching for SSR landing page or legal pages | Perf | 1 day |
| M3 | No lazy-loaded routes despite 32 total routes | Perf | 2 days |
| M4 | N+1 query risk — user_profiles + wallets queried separately instead of JOIN | DB | 1 day |
| M5 | Monthly tokens cleanup mechanism missing for library_books_cache expired rows | DB | 0.5 day |
| M6 | Non-null assertions on regex match results without verifying capture group existence | Type Safety | 0.5 day |
| M7 | `@ts-expect-error` on virtual module import with no justification comment | Type Safety | 0.25 day |
| M8 | Missing return types on several exported functions | Type Safety | 1 day |
| M9 | Durable Object binding USER_SESSION declared but implementation class not found | Workers | 1 day |
| M10 | Secrets referenced via process.env instead of env parameter (anti-pattern) | Workers | 1 day |
| M11 | UI component test coverage < 30% — majority of primitives untested | Testing | 5 days |
| M12 | No migration tests — Drizzle migrations exist but no rollback verification | Testing | 2 days |

## ⚪ Low Priority (nice-to-have)

| # | Issue | Domain | Effort |
|---|-------|--------|--------|
| L1 | Framer Motion animation defer after hydration not verified | Perf | 0.5 day |
| L2 | Consider KV-based session cache instead of DB for every request | Perf | 2 days |
| L3 | Multipart upload for large files to R2 | Perf | 1 day |
| L4 | MFA/2FA support for sensitive operations | Auth | 3 days |
| L5 | Dev route `/api/dev/*` commented out but recently used — clean up | API | 0.25 day |
| L6 | Compatibility_date update from 2025-04-16 to latest | Workers | 0.5 day |

---

## Priority Matrix

```mermaid
xychart-beta
    title "Issue Severity × Frequency"
    x-axis ["API Routes", "Database", "Auth", "Type Safety", "Performance", "Testing", "CF Workers"]
    y-axis "Issues Count" 0 --> 6
    bar [5, 4, 3, 2, 2, 2, 3]
```

---

## Fix Roadmap

```mermaid
gantt
    title Fix Roadmap — Effort-Estimated Phases
    dateFormat  YYYY-MM-DD
    axisFormat  %b %d
    
    section Critical (Week 1)
    C1: BOLA fix – TTS job ownership check        :c1, 2026-06-15, 1d
    C2: Enable email verification                  :c2, after c1, 0.5d
    C3: Remove `as any` from admin schema imports   :c3, after c2, 2d
    C4: Add Zod validation to all API routes        :c4, after c3, 3d
    C5: Replace raw SQL with Drizzle ORM queries     :c5, after c4, 1d
    
    section High Priority (Week 2-3)
    H1: Add missing foreign keys + cascade deletes  :h1, 2026-06-22, 1d
    H2: Migrate sign-in to use better-auth flow     :h2, after h1, 1d
    H3: Type env bindings with generated types      :h3, after h2, 0.5d
    H4: Harden dev header bypass guard              :h4, after h3, 0.5d
    H5: Complete payloadJson->typed columns migration :h5, after h4, 3d
    H6: Implement lazy-loaded routes                 :h6, after h5, 2d
    H7: Add auth flow integration tests              :h7, after h6, 1d
    H8: Consolidate SSR/SPA boundary logic           :h8, after h7, 1d
    H9: Drop deprecated account_profiles table       :h9, after h8, 2d
    H10: Deduplicate CORS origin lists               :h10, after h9, 0.5d
    H11: Standardize API response envelopes          :h11, after h10, 2d
    H12: Single source of truth for rate limit config :h12, after h11, 0.5d
    
    section Medium Priority (Week 4-5)
    M1-M3: Performance optimizations                :m1, 2026-07-06, 3d
    M4-M5: DB query optimization + cleanup           :m2, after m1, 2d
    M6-M8: TypeScript hardening                      :m3, after m2, 2d
    M9-M10: Worker binding cleanup                   :m4, after m3, 2d
    M11-M12: Test coverage expansion                 :m5, after m4, 5d
```

---

## Dependency Graph

```mermaid
graph TD
    C1["C1: BOLA fix"] --> C3["C3: Admin type safety"]
    C2["C2: Email verification"] --> H2["H2: Better-auth flow"]
    C4["C4: Zod validation"] --> H11["H11: Response envelope"]
    C5["C5: Raw SQL removal"] --> H1["H1: Foreign keys"]
    H1 --> H5["H5: payloadJson migration"]
    H5 --> H9["H9: Drop account_profiles"]
    H3["H3: Type env bindings"] --> M9["M9: DO binding found"]
    H6["H6: Lazy routes"] --> M1["M1: Store selectors"]
    H7["H7: Auth tests"] --> M12["M12: Migration tests"]
    H8["H8: SSR/SPA boundary"] --> M10["M10: process.env -> env param"]
    H10["H10: CORS dedup"] --> H12["H12: Rate limit config"]

    style C1 fill:#f44,stroke:#333,color:#fff
    style C2 fill:#f44,stroke:#333,color:#fff
    style C3 fill:#f44,stroke:#333,color:#fff
    style C4 fill:#f44,stroke:#333,color:#fff
    style C5 fill:#f44,stroke:#333,color:#fff
```

---

## Production Readiness Checklist

| Category | Status | Notes |
|----------|--------|-------|
| Auth: Email verification | ❌ Not enabled | Must be enabled before launch |
| Auth: Brute force protection | ⚠️ Partial | Rate limiting at CF level but no account lockout |
| API: Input validation | ❌ Most routes unvalidated | Zod schemas missing on 6/9 API route groups |
| API: Response standardization | ❌ Inconsistent envelopes | Mix of formats across endpoints |
| DB: Foreign key integrity | ⚠️ 4 tables missing FKs | Cascade deletes impossible |
| DB: Migration chain | ✅ Drizzle migrations in place | But no rollback verification tests |
| Security: BOLA/IDOR | ❌ TTS job endpoints vulnerable | Authenticated cross-user data access |
| Security: CORS hardening | ✅ Whitelist-based, no wildcard | But list duplicated in 3 files |
| Performance: Code splitting | ❌ No lazy-loaded routes | All 32 routes in initial bundle |
| Performance: Edge caching | ❌ SSR pages uncached | Every visit hits the worker |
| Testing: API coverage | ⚠️ ~60% | Admin, ops, account routes untested |
| Testing: Component coverage | ❌ ~20% | Most UI primitives untested |
| Workers: Binding typing | ❌ `env: any` used | Type safety completely lost |
| Workers: Config duplication | ⚠️ Rate limits + CORS duplicated | Drift risk between files |

---

## Key Recommendations (Top 5)

1. **Fix BOLA vulnerability in TTS jobs** — add user-ownership check on job ID lookups (C1, 1 day)
2. **Enable email verification** — set `requireEmailVerification: true` and implement flow (C2, 0.5 day)
3. **Add Zod validation to all API routes** — every route should validate input before processing (C4, 3 days)
4. **Complete payloadJson -> typed column migration** — eliminate dual-write sync risk across 10+ tables (H5, 3 days)
5. **Implement route-based code splitting** — reduce initial bundle by lazy-loading SPA routes (H6, 2 days)

---

*Report generated by deep-fullstack-audit skill | Master session master-20260611-full*
