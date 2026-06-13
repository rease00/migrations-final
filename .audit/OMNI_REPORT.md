# 🏆 Omni Audit — Full-Stack Master Report

**Date:** 2026-06-11T12:00:00.000Z
**Project:** V-Flow AI Studio
**Overall Health Score:** **52** / 100 ⚠️
**Severity Distribution:** 🔴 Critical: 12 | 🟡 High: 18 | 🟢 Medium: 15 | ⚪ Low: 8

---

## Executive Summary

| Domain | Agent | Score | Status | Top Issue |
|--------|-------|-------|--------|-----------|
| Components | component-inspector | 62/100 | ⚠️ | ReaderView.tsx (2550 lines) — extreme god component |
| Routing | routing-analyst | 55/100 | ⚠️ | Zero routes have ErrorBoundary or loaders |
| State Mgmt | state-cartographer | 65/100 | ⚠️ | Auth state duplicated across UserContext + useAuthStore |
| Bundle | bundle-detective | 48/100 | ❌ | api.auth chunk 763KB (193KB gzip) — #1 perf bottleneck |
| Accessibility | a11y-checker | 52/100 | ⚠️ | Missing skip-to-content, form labels, prefers-reduced-motion |
| TypeScript | ts-strict-enforcer | 45/100 | ❌ | 85 `any` usages, 1 type error, missing strict config flags |
| API Routes | api-scout | 42/100 | ❌ | No Zod validation on 6 of 7 API route groups |
| Database | db-archaeologist | 58/100 | ⚠️ | PII encryption unverified, missing indexes, JSON blobs |
| Auth/Security | auth-sentinel | 55/100 | ⚠️ | Email verification disabled — unverified email sign-in |
| Hardening | security-hardener | 35/100 | ❌ | 6 missing security headers, no CSP, XSS in ReaderView |
| CF Workers | worker-inspector | 60/100 | ⚠️ | Compatibility date outdated (2025-04-16), env typed as any |
| Performance | perf-profiler | 40/100 | ❌ | No edge caching, api.auth chunk bottleneck, missing indexes |

---

## Health Radar

```mermaid
radar
    title Health Score by Domain
    "Components" : 62
    "Routing" : 55
    "State Mgmt" : 65
    "Bundle" : 48
    "Accessibility" : 52
    "TypeScript" : 45
    "API Routes" : 42
    "Database" : 58
    "Auth/Security" : 55
    "Hardening" : 35
    "CF Workers" : 60
    "Performance" : 40
```

---

## 🔴 Critical Issues (Fix Immediately)

| # | Category | Issue | File:Line | Agent | Effort |
|---|----------|-------|-----------|-------|--------|
| 1 | performance | api.auth chunk 763KB (193KB gzip) — blocks auth flow | frontend/app/routes/api.auth.ts | bundle-detective | ⏱️ 4h |
| 2 | security | 6 security headers missing (CSP, HSTS, XFO, XCTO, RP, PP) | frontend/app/entry.worker.ts | security-hardener | ⏱️ 2h |
| 3 | security | Email verification disabled — unverified email sign-in | frontend/src/server/auth/better-auth.ts | auth-sentinel | ⏱️ 4h |
| 4 | security | XSS risk — dangerouslySetInnerHTML without DOMPurify in ReaderView | frontend/src/features/library/components/ReaderView.tsx:2549 | security-hardener | ⏱️ 2h |
| 5 | bug | Type error in apiWrapper.ts — uid column doesn't match schema | frontend/src/server/middleware/apiWrapper.ts:206 | ts-strict-enforcer | ⏱️ 1h |
| 6 | security | No Zod validation on 6/7 API route groups — malformed input risk | frontend/app/routes/api.v2.*.ts | api-scout | ⏱️ 8h |
| 7 | security | npm vulnerabilities — 1 critical (vitest) + 6 moderate | frontend/package.json | security-hardener | ⏱️ 1h |
| 8 | architecture | ReaderView.tsx 2550 lines — extreme god component | frontend/src/features/library/components/ReaderView.tsx | component-inspector | ⏱️ 8h |
| 9 | security | No ErrorBoundary on ANY route — crashes cascade to blank page | frontend/app/routes/*.tsx | routing-analyst | ⏱️ 3h |
| 10 | security | Admin API routes may lack explicit role checks | frontend/app/routes/api.v2.admin.ts | auth-sentinel | ⏱️ 2h |
| 11 | security | Stripe webhook signature verification unverified | frontend/app/routes/api.v2.billing.ts | api-scout | ⏱️ 2h |
| 12 | performance | No edge caching for SSR landing or API — every request hits Worker | frontend/app/entry.worker.ts | perf-profiler | ⏱️ 3h |

---

## 🟡 High Priority (This Sprint)

| # | Category | Issue | File:Line | Agent | Effort |
|---|----------|-------|-----------|-------|--------|
| 13 | typescript | 85 `any` usages across codebase — especially admin services | frontend/src/services/admin/*.ts | ts-strict-enforcer | ⏱️ 6h |
| 14 | typescript | Enable noUncheckedIndexedAccess, noUnusedLocals, noUnusedParameters | frontend/tsconfig.vite.json | ts-strict-enforcer | ⏱️ 1h |
| 15 | architecture | Auth state duplicated — UserContext + useAuthStore | frontend/src/contexts/UserContext.tsx | state-cartographer | ⏱️ 3h |
| 16 | a11y | Missing skip-to-content link on all pages | frontend/src/app/root.tsx | a11y-checker | ⏱️ 1h |
| 17 | a11y | No prefers-reduced-motion on Framer Motion animations | frontend/src/ | a11y-checker | ⏱️ 2h |
| 18 | architecture | Lazy-load workspace sub-views to shrink MainApp (164KB) | frontend/src/app/workspace/MainApp.tsx | bundle-detective | ⏱️ 4h |
| 19 | performance | Add missing DB indexes (plan, studio_generations, audio_novel_jobs) | frontend/shared/schema.ts | db-archaeologist | ⏱️ 2h |
| 20 | performance | R2 lifecycle policy for 7-day TTS audio deletion | infra/cloudflare/ | perf-profiler | ⏱️ 1h |
| 21 | database | Verify bankAccount encryption is actually applied | frontend/shared/schema.ts | db-archaeologist | ⏱️ 2h |
| 22 | workers | Update compatibility_date from 2025-04-16 to latest | frontend/wrangler.jsonc | worker-inspector | ⏱️ 1h |
| 23 | workers | Type env parameter with CloudflareEnv instead of any | frontend/app/entry.worker.ts | worker-inspector | ⏱️ 2h |
| 24 | auth | Account lockout after 5 failed attempts | frontend/src/server/auth/better-auth.ts | auth-sentinel | ⏱️ 3h |
| 25 | code-quality | Standardize API error response format across all endpoints | frontend/src/server/middleware/ | api-scout | ⏱️ 3h |
| 26 | performance | Add Cache-Control with stale-while-revalidate to landing SSR | frontend/app/routes/landing.tsx | perf-profiler | ⏱️ 1h |
| 27 | typescript | Fix Proxy-based auth pattern — type properly | frontend/src/server/auth/better-auth.ts:82 | ts-strict-enforcer | ⏱️ 2h |
| 28 | architecture | Remove 5 empty route chunks (ops, tts, voiceClone, robots, sitemap) | frontend/app/routes/ | bundle-detective | ⏱️ 1h |
| 29 | security | Add Zod validation for all API request bodies | frontend/app/routes/api.v2.*.ts | api-scout | ⏱️ 8h |
| 30 | performance | Split ReaderView — largest component chunk 137KB | frontend/src/features/library/components/ReaderView.tsx | component-inspector | ⏱️ 8h |

---

## 🟢 Medium Priority (Backlog)

| # | Category | Issue | File:Line | Agent | Effort |
|---|----------|-------|-----------|-------|--------|
| 31 | a11y | Fix aria-live regions for dynamic notification content | frontend/src/shared/notifications/ | a11y-checker | ⏱️ 2h |
| 32 | a11y | Add focus trapping in modals (VoiceCloneModal, ImportModal) | frontend/src/features/ | a11y-checker | ⏱️ 2h |
| 33 | architecture | Split useUiStore (8 keys) into focused sub-stores | frontend/src/features/workspace/stores/useUiStore.ts | state-cartographer | ⏱️ 3h |
| 34 | typescript | Add Zod schemas for Gemini/TTS API response payloads | frontend/src/services/gemini/ | ts-strict-enforcer | ⏱️ 4h |
| 35 | performance | Fix node:fs/node:path imports for browser compatibility | frontend/src/server/db/drizzleClient.ts | worker-inspector | ⏱️ 1h |
| 36 | db | Normalize favoriteBooks to junction table | frontend/shared/schema.ts | db-archaeologist | ⏱️ 3h |
| 37 | db | Add composite index on studio_generations (type, status) | frontend/shared/schema.ts | db-archaeologist | ⏱️ 1h |
| 38 | code-quality | Add future RRv8 flags to react-router.config.ts | frontend/react-router.config.ts | routing-analyst | ⏱️ 1h |
| 39 | performance | Barrel export in ui/index.ts prevents tree-shaking | frontend/src/ui/index.ts | bundle-detective | ⏱️ 2h |
| 40 | code-quality | Improve image alt text quality (Avatar, TextCanvas) | frontend/src/ui/Avatar.tsx | component-inspector | ⏱️ 1h |
| 41 | workers | Remove process.env dependency — pass env directly | frontend/app/entry.worker.ts | worker-inspector | ⏱️ 3h |
| 42 | a11y | Increase touch targets to 24x24px for mobile nav | frontend/src/features/workspace/ui/MobileNavDrawer.tsx | a11y-checker | ⏱️ 1h |
| 43 | db | Migrate off deprecated account_profiles table | frontend/shared/schema.ts | db-archaeologist | ⏱️ 4h |
| 44 | auth | Consider MFA/2FA for sensitive operations | frontend/src/server/auth/better-auth.ts | auth-sentinel | ⏱️ 8h |
| 45 | architecture | Remove empty api routes with no implementation | frontend/app/routes/api.v2.ops.ts | api-scout | ⏱️ 1h |

---

## ⚪ Low Priority (Nice-to-Have)

| # | Category | Issue | File:Line | Agent | Effort |
|---|----------|-------|-----------|-------|--------|
| 46 | performance | Add React.memo to pure presentational components | frontend/src/ui/ | component-inspector | ⏱️ 2h |
| 47 | code-quality | Add devtools middleware to remaining Zustand stores | frontend/src/features/*/stores/ | state-cartographer | ⏱️ 1h |
| 48 | monitoring | Add request tracing/correlation IDs | frontend/src/server/middleware/ | api-scout | ⏱️ 4h |
| 49 | typescript | Audit remaining non-null assertions | frontend/src/ | ts-strict-enforcer | ⏱️ 2h |
| 50 | workers | Use ctx.waitUntil for background analytics logging | frontend/app/entry.worker.ts | worker-inspector | ⏱️ 1h |
| 51 | db | Reduce payloadJson usage in favor of typed columns | frontend/shared/schema.ts | db-archaeologist | ⏱️ 8h |
| 52 | a11y | Audit heading hierarchy across complex components | frontend/src/ | a11y-checker | ⏱️ 2h |
| 53 | code-quality | Remove sensitive internal state from window globals | frontend/src/services/geminiRegionRouting.ts | security-hardener | ⏱️ 1h |

---

## Cross-Cutting Patterns

Issues that span multiple domains:

| Pattern | Affected Domains | Recommendation |
|---------|-----------------|---------------|
| **No Zod validation on API boundaries** | api-scout, ts-strict-enforcer, security-hardener | Add Zod validation to ALL API endpoints as a cross-cutting concern |
| **No ErrorBoundary on any route** | routing-analyst, component-inspector | Add ErrorBoundary to every route as a systematic fix |
| **Excessive `as any` usage** | ts-strict-enforcer, security-hardener, auth-sentinel | Systematic replacement with proper types across the codebase |
| **Missing security headers** | security-hardener, worker-inspector | Add as a Worker middleware in entry.worker.ts |
| **No edge caching** | perf-profiler, routing-analyst | Add Cache-Control headers systematically to SSR routes |
| **State duplication** | state-cartographer, auth-sentinel | Consolidate user/session data into single source of truth |
| **God components** | component-inspector, bundle-detective, perf-profiler | Split ReaderView and MainApp for bundle and maintainability benefits |

---

## Issue Severity Map

```mermaid
quadrantChart
    title Issues: Severity vs Effort to Fix
    x-axis Easy --> Hard
    y-axis Low Severity --> High Severity
    quadrant-1 "Quick Wins"
    quadrant-2 "Major Investments"
    quadrant-3 "Watch List"
    quadrant-4 "Avoid"
    "Add security headers": [0.2, 0.95]
    "Enable strict TS flags": [0.15, 0.8]
    "Fix vitest CVE": [0.1, 0.85]
    "Add ErrorBoundary": [0.3, 0.9]
    "Split ReaderView": [0.7, 0.85]
    "Add Zod validation": [0.6, 0.95]
    "Split api.auth chunk": [0.5, 0.95]
    "Enable email verification": [0.4, 0.9]
    "Prefers-reduced-motion": [0.2, 0.5]
    "Skip-to-content link": [0.1, 0.6]
    "Normalize favoriteBooks": [0.4, 0.4]
    "React.memo components": [0.3, 0.3]
```

---

## Fix Roadmap

```mermaid
gantt
    title Fix Roadmap
    dateFormat YYYY-MM-DD
    section 🔴 Critical
    Add security headers to Worker   :2026-06-12, 1d
    Fix api.auth chunk split         :2026-06-12, 2d
    Enable email verification        :2026-06-12, 2d
    Add DOMPurify to ReaderView      :2026-06-12, 1d
    Fix type error apiWrapper.ts     :2026-06-12, 0.5d
    Add edge caching                 :2026-06-13, 1d
    Fix npm vulnerabilities          :2026-06-13, 0.5d
    Add ErrorBoundary to all routes  :2026-06-13, 1d
    Verify Stripe webhook sig        :2026-06-13, 1d
    section 🟡 High
    Fix 85 any usages                :2026-06-16, 3d
    Enable strict TS flags           :2026-06-16, 0.5d
    Fix auth state duplication       :2026-06-16, 1d
    Add skip-to-content link         :2026-06-17, 0.5d
    Add prefers-reduced-motion       :2026-06-17, 1d
    Lazy-load workspace sub-views   :2026-06-17, 2d
    Add DB indexes                   :2026-06-18, 1d
    Verify PII encryption            :2026-06-18, 1d
    Update compatibility_date        :2026-06-18, 0.5d
    Type env with CloudflareEnv      :2026-06-18, 1d
    Add account lockout              :2026-06-19, 1d
    Standardize error responses      :2026-06-19, 1d
    section 🟢 Medium
    Add Zod schemas to all APIs      :2026-06-23, 4d
    Split ReaderView                 :2026-06-23, 4d
    Split useUiStore                 :2026-06-25, 1d
    Normalize favoriteBooks          :2026-06-25, 1d
    Fix barrel exports               :2026-06-26, 1d
    Migrate off account_profiles     :2026-06-26, 2d
```

---

## Dependency Graph

```mermaid
graph TD
    subgraph "Critical Security Chain"
    A[Missing security headers] --> B[XSS & Clickjacking risk]
    C[No CSP] --> D[Unrestricted script execution]
    E[No email verification] --> F[Disposable account signup]
    G[No Zod validation] --> H[Malformed request injection]
    end
    subgraph "Critical Performance Chain"
    I[api.auth 763KB] --> J[Slow auth page load]
    K[No edge caching] --> L[High Worker CPU usage]
    M[ReaderView god component] --> N[Large bundle chunk]
    end
    subgraph "Architecture Debt Chain"
    O[State duplication] --> P[Inconsistent user data]
    Q[85 any usages] --> R[Runtime type errors]
    S[No ErrorBoundary] --> T[Unhandled crash = blank page]
    end
```

---

## Production Readiness Checklist

| Criterion | Status | Notes |
|-----------|--------|-------|
| All routes have auth guards | ⚠️ | Admin routes need verification |
| All routes have input validation | ❌ | 6/7 API groups lack Zod validation |
| All routes have error handling | ❌ | Zero ErrorBoundaries on routes |
| CSP headers configured | ❌ | Missing entirely |
| HSTS enabled | ❌ | Missing entirely |
| Rate limiting active | ✅ | Cloudflare native rate limiting configured (5 limiters) |
| Secrets externalized | ✅ | Via Wrangler env vars + process.env at runtime |
| Bundle < 200KB gzip initial | ❌ | entry.client 187KB + vendor chunks — initial load >200KB |
| Zero `any` in TypeScript | ❌ | 85 `any` usages found |
| WCAG AA compliance | ❌ | Missing skip-to-content, form labels, prefers-reduced-motion |
| Tests cover critical paths | ⚠️ | Vitest + Playwright configured but coverage unknown |
| Session security hardened | ✅ | 7-day expiry, 24h refresh, httpOnly+secure cookies |
| DB indexes optimized | ⚠️ | Several missing indexes identified |
| CF Worker configs valid | ⚠️ | Compatibility date outdated |
| Error monitoring configured | ❌ | No Sentry/error reporting detected |

---

## Detailed Findings (by Domain)

### 1. Components — 62/100
**Top Issues:**
- ReaderView.tsx (2550 lines) — extreme god component, must be split
- MainApp.tsx (650 lines) — second god component
- 12+ useEffect hooks without cleanup in ReaderView
- Virtual list using index as key in LibraryHubV2
- No ErrorBoundary on studio and voice-cloning components

### 2. Routing — 55/100
**Top Issues:**
- Zero routes have loaders (all data fetched client-side in useEffect)
- Zero routes have ErrorBoundary
- api.auth chunk 763KB
- 5 empty route chunks generated in build
- No resource hints (preconnect, preload)

### 3. State Management — 65/100
**Top Issues:**
- Auth state duplicated across UserContext + useAuthStore
- Profile data duplicates auth store user
- useUiStore has 8 unrelated state keys
- Reader playback position not persisted (no persist middleware)
- Missing loading/error states in async store actions

### 4. Bundle — 48/100
**Top Issues:**
- api.auth chunk 763KB (193KB gzip) — #1 issue
- entry.client 187KB — too large
- MainApp 164KB — workspace should be lazy-loaded
- ReaderView 137KB
- 5 empty route chunks generated
- Estimated bundle savings: 900KB

### 5. Accessibility — 52/100
**Top Issues:**
- Missing skip-to-content link
- No prefers-reduced-motion on animations
- Missing form labels
- Missing focus trapping in modals
- Decreased touch targets in mobile nav
- Empty/hardcoded alt text

### 6. TypeScript — 45/100
**Top Issues:**
- 1 type error in apiWrapper.ts
- 85 `any` usages (mostly in admin API client)
- 4 strict TS config flags disabled
- Proxy-based auth typed as `any`
- All 15+ admin service functions return `as any`

### 7. API Routes — 42/100
**Top Issues:**
- No Zod validation on 6/7 API route groups
- Stripe webhook signature verification unverified
- Admin routes may lack explicit role checks
- Inconsistent error response formats
- Rate limiting gap on ops endpoints

### 8. Database — 58/100
**Top Issues:**
- Type error — uid column mismatch in apiWrapper
- PII encryption (bankAccountNumber) unverified
- favoriteBooks stored as JSON string
- Missing indexes on plan, studio_generations, audio_novel_jobs
- Deprecated account_profiles table still in use

### 9. Auth/Security — 55/100
**Top Issues:**
- Email verification disabled — security vulnerability
- No account lockout after failed attempts
- Proxy-based auth pattern loses type safety
- JWT algorithm not explicitly set
- Admin role checks need verification

### 10. Hardening — 35/100
**Top Issues:**
- 6 critical security headers missing (CSP, HSTS, XFO, XCTO, RP, PP)
- XSS via dangerouslySetInnerHTML without DOMPurify in ReaderView
- 1 critical + 6 moderate npm vulnerabilities
- No Zod validation on API boundaries
- Sensitive routing internals exposed on window

### 11. CF Workers — 60/100
**Top Issues:**
- Compatibility date 2025-04-16 (outdated)
- env typed as `any` instead of CloudflareEnv
- process.env usage instead of direct env passing
- node:fs/node:path imports cause browser warnings
- No route-level worker separation

### 12. Performance — 40/100
**Top Issues:**
- No edge caching — every request hits the Worker
- api.auth chunk #1 bottleneck
- Missing DB indexes cause slow queries
- No multipart upload for large R2 files
- No R2 lifecycle policy for TTS cleanup
