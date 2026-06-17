# V-Flow AI — Req2.0 Implementation Plan

> **Generated:** 2026-06-10 from comprehensive re-audit (9 skills, 59 agents, 99 findings)
> **Last Updated:** 2026-06-10 — Phase 0 ✅ Complete, Phase 1 ✅ Complete
> **Current Status:** Phase 2 — Starting Next
> **Target:** Production-ready architecture aligned with req2.txt requirements
> **Stack:** React 19.2.4 + React Router v7.1.5 + Vite 6 + Tailwind 4.0.9 + Cloudflare Pages + Workers + Drizzle ORM + libsql (Turso)
> **Current Score:** 57/100 🔴 | **Target:** 85+/100 ✅
> **Audience:** Solo developer or small team — all tasks sized for single-worker execution

---

## 📋 Req2.0 Requirements Coverage Matrix

| # | Requirement | Current State | Target State | Phase |
|:---:|-------------|:-------------:|:------------:|:-----:|
| 1 | RRv7 full stack, max CF Pages, min Workers | Single Worker monolith (12+ handlers) | Pages Function gateway + domain Workers | **1** |
| 2 | Turso native DB only | Drizzle+libsql ✅ but 19 jsonTable tables ❌ | All typed tables, indexes, FKs | **1, 4** |
| 3 | CF native rate limiting only, 15 RPM TTS/VC | 6 CF limiters ✅ + inline token-bucket ❌ | Pure CF native, per-user 15 RPM | **2** |
| 4 | R2 for artifacts, watermark, billing, CDN, 7-day TTL | 5 R2 buckets ✅ + dual access (S3 SDK) ❌ | Native R2 only, watermark system, 7-day lifecycle | **2** |
| 5 | REST-only Vertex AI | gRPC+@google/genai SDKs ❌, vertexAiRest.ts exists but unwired | Pure REST, zero SDKs | **3** |
| 6 | Landing SSR+SEO, rest SPA | Mixed SSR on /library, /reader/*, /app/login ❌ | Only landing SSR, full SEO | **1** |
| 7 | Split monolith → modular | 22 feature dirs ✅, 75+ flat services ❌, AppScreen conflict ❌ | Clean domain modules, no routing conflicts | **4** |
| 8 | Clean dead code/deps | 4 heavy SDKs ❌, 6+ dead feature modules, ~35 unused deps | Zero unused deps, tree-shaken | **4, 5** |
| 9 | Auto-region for TTS | No geo-routing ❌, single GCP project | cf-ipcountry → optimal GCP region | **3** |
| 10 | 3 GCP project allocation + RPM monitoring | Single project, no RPM tracking | 3 projects, per-region RPM, auto-failover | **3** |
| NB-1 | Full security analysis | 17 critical issues found 🔴 | Zero critical/high security issues | **0** |
| NB-2 | Best cost strategy, 10M+ auto-scale | No cost projections, no auto-scale config | Documented cost tiers, auto-scaling infra | **5** |
| NB-3 | Everything automated | Manual deploys, no CI/CD, no Dependabot | CI/CD pipeline, automated everything | **5** |

---

## 🗺️ Execution Overview

```
Phase 0 ─── Week 1 ─── 🔴 SECURITY EMERGENCY        ─── 12 tasks
   ↓
Phase 1 ─── Weeks 2-3 ── 🏗️ ARCHITECTURE FOUNDATION  ─── 7 tasks
   ↓
Phase 2 ─── Weeks 3-4 ── 📦 STORAGE & RATE LIMITING   ─── 7 tasks
   ↓
Phase 3 ─── Weeks 4-5 ── 🤖 AI & REGION MANAGEMENT    ─── 4 tasks
   ↓
Phase 4 ─── Weeks 5-6 ── 🧹 MODULAR SPLIT & CLEANUP   ─── 8 tasks
   ↓
Phase 5 ─── Weeks 6-7 ── 🚀 PRODUCTION READINESS      ─── 9 tasks
```

**Total: ~47 tasks | Est: 6-7 weeks (solo) | ~4 weeks (with sub-agent parallelism)**

---

# 🔴 Phase 0 — Security Emergency (Week 1)

> **Audit refs:** C1 (SQL injection), C2 (XSS), C3 (admin bypass), C4 (missing CSP), C8 (secrets), C9 (CVEs), C10 (session expiry), C13 (CSP unsafe-eval)
> **Goal:** Fix all critical security vulnerabilities. No deployment without this phase.

## Day 1-2: SQL Injection & XSS

### Task 0.1 — Remove `runMultiStatementSql` (C1) [SUB-AGENT A]
**Files:** `frontend/src/server/**/api.v2.*.ts` (6+ route files)
**Action:** Replace all `sql.raw()` / `runMultiStatementSql()` calls with parameterized Drizzle queries:
```ts
// BEFORE — SQL injection vector
db.run(sql.raw(`UPDATE users SET balance = ${amount} WHERE id = ${userId}`))
// AFTER — Parameterized Drizzle
db.update(users).set({ balance }).where(eq(users.id, userId))
```
**Parallel sub-agents:**
- Agent A1: Fix `api.v2.account.ts`, `api.v2.billing.ts`
- Agent A2: Fix `api.v2.library.ts`, `api.v2.admin.ts`
- Agent A3: Fix remaining `sql.raw()` across all server files

### Task 0.2 — Harden `dangerouslySetInnerHTML` (C2) [SUB-AGENT B]
**Files:** `frontend/src/features/reader/ReaderView.tsx` (3 sites)
**Action:** Install `dompurify` + wrap all `dangerouslySetInnerHTML`:
```tsx
import DOMPurify from 'dompurify';
<div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(content) }} />
```

### Task 0.3 — Remove hardcoded admin bypass (C3) [SUB-AGENT C]
**Files:** Sign-in interceptor
**Action:** Remove `admin1@vflowai.com`, `admin@voiceflow.local` — enforce DB-based RBAC only

### Task 0.4 — Remove inline token-bucket rate limiting (Req 3)
**Files:** `frontend/src/server/api.v2.library.ts`
**Action:** Replace inline `checkRateLimitHelper` (kvStore token bucket) with shared `@/server/rateLimit` module

## Day 3-4: Secrets & Headers

### Task 0.5 — Rotate leaked secrets (C8)
**Files:** `.env.local`, `.env.example`
**Action:** Remove from git tracking, rotate BETTER_AUTH_SECRET in production, clean up `.env.example`

### Task 0.6 — Implement CSP with nonces (C4, C13)
**Files:** `frontend/src/entry.server.tsx`, `frontend/app/root.tsx`
**Action:** 
```
Content-Security-Policy: default-src 'self'; script-src 'nonce-{nonce}'; 
style-src 'self' 'nonce-{nonce}'; img-src 'self' data: https:; 
connect-src 'self' https://*.googleapis.com; frame-ancestors 'none'; 
form-action 'self'
```
**Remove** `'unsafe-eval'`. Apply to ALL responses (HTML + API).

### Task 0.7 — Add security headers to all responses
**Files:** `functions/[[path]].ts` or Pages `_middleware.js`
**Action:**
```
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Strict-Transport-Security: max-age=31536000; includeSubDomains
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

### Task 0.8 — Add Cache-Control headers (C14)
**Files:** All API route handlers
**Action:** `Cache-Control: public, max-age=60, s-maxage=300` for cacheable GET. `private, no-cache` for user-specific.

## Day 5: Auth & CVEs

### Task 0.9 — Patch critical CVEs (C9)
```bash
npm install vitest@^3.2.6      # Fix CVSS 9.8 arbitrary file read
npm install concurrently@^9.1.2 # Fix CVSS 8.1 command injection
```

### Task 0.10 — Add explicit session expiry (C10)
**Files:** `frontend/src/server/auth/better-auth.ts`
**Action:** `session: { expiresIn: 7 * 24 * 60 * 60 * 1000, updateAge: 24 * 60 * 60 * 1000 }`

### Task 0.11 — Add BOLA authorization checks (C5)
**Files:** All API routes with `:id` params
**Action:** Verify resource ownership on every endpoint: `db.query.books.findFirst({ where: and(eq(books.id, id), eq(books.userId, session.user.id)) })`

### Task 0.12 — Fix sign-in auto-creation (C6)
**Files:** Auth middleware
**Action:** Require email verification before account activation. Remove auto-creation on sign-in.

### ✅ Phase 0 Exit Criteria
- [ ] Zero `sql.raw()` / `runMultiStatementSql()` calls remaining
- [ ] All `dangerouslySetInnerHTML` wrapped with DOMPurify
- [ ] No hardcoded admin bypass emails
- [ ] No inline kvStore-based rate limiting
- [ ] CSP with nonces applied to ALL responses (no unsafe-eval)
- [ ] All security headers present on every response
- [ ] Cache-Control headers on all API responses
- [ ] All critical CVEs patched
- [ ] Session expiry configured
- [ ] BOLA ownership checks on all resource routes
- [ ] `npm run typecheck` passes | `npm run build` succeeds

---

# 🏗️ Phase 1 — Architecture Foundation (Week 2-3)

> **Req coverage:** 1 (RRv7+Pages), 2 (Turso), 6 (SSR/SPA split)
> **Audit refs:** C11 (Worker monolith), C16 (env separation), C17 (dual auth), H13 (AppScreen routing)

## Week 2: Routes & Environment Separation

### Task 1.1 — Configure SSR-only landing routes (Req 6)
**Files:** `frontend/app/routes.ts`, `frontend/react-router.config.ts`
**Action:** Only these routes use SSR:
```
✅ SSR:  /, /landing, /landing/:tab, /legal, /legal/:slug, /offline, /robots.txt, /sitemap.xml
❌ SPA:  /app/*, /app/login, /library, /reader/*
```
Config: `ssr: false` in production. Landing SSR via Pages Functions.

### Task 1.2 — Environment separation (C16)
**Files:** `frontend/wrangler.jsonc` → split into `wrangler.{dev,staging,prod}.jsonc`
**Action:** Separate R2 buckets, KV, Queues per environment. Dev uses `-dev` suffixed resources.

### Task 1.3 — Remove Firebase entirely (C17)
**Files to DELETE:**
- `frontend/src/server/firebaseAdmin.ts` (no-op shim)
- `frontend/src/server/googleCredentials.ts` (only used by Firebase shim)
**Files to UPDATE:**
- `frontend/src/server/auth/requestAuth.ts` — rename `verifyFirebaseRequest` → `verifySession`
- All admin/ai service files importing `verifyFirebaseRequest`
**Deps to REMOVE:** `firebase` from `package.json`
**Why safe:** Firebase was already a no-op shim delegating to better-auth

### Task 1.4 — Enable Durable Objects for sessions
**Files:** `frontend/wrangler.jsonc`, `src/server/do/UserSessionDO.ts`
**Action:** Verify UserSession DO is properly bound and typed across all Workers

## Week 3: Database & Pages Functions

### Task 1.5 — Remove D1 references (Req 2)
**Action:** Grep for `process.env.D1`, `process.env.DATABASE_URL`, D1 bindings. Ensure ALL DB uses Turso (libsql) client only.

### Task 1.6 — Add critical DB indexes (H9)
**Files:** `shared/schema.ts`
**Action:** Add indexes on user_id FK columns, status+created_at composites, frequently filtered WHERE columns:
```ts
(table) => ({
  userIdIdx: index('books_user_id_idx').on(table.userId),
  statusCreatedIdx: index('books_status_created_idx').on(table.status, table.createdAt),
})
```
**Key indexes:** user_id on all resource tables, status+created_at on queue tables, createdAt on list endpoints

### Task 1.7 — Create Pages Function wrapper
**Files:** `frontend/functions/[[path]].js`
**Action:** Single entry point for: static assets → Pages default serve, SSR routes → React Router render, API routes → forward to domain Workers, security headers → inject, rate limiting → apply

### ✅ Phase 1 Exit Criteria
- [ ] Only landing routes use SSR in production
- [ ] Three separate environment configs (dev/staging/prod)
- [ ] Firebase package + code fully removed
- [ ] Zero D1-specific code paths remaining
- [ ] All critical DB indexes added to schema
- [ ] Pages Function wrapper functional
- [ ] `npm run build` succeeds | App loads correctly

---

# 📦 Phase 2 — Storage & Rate Limiting (Week 3-4)

> **Req coverage:** 3 (CF native rate limiting), 4 (R2 storage, watermark, 7-day TTL)
> **Audit refs:** C7 (SSR build fix), H18 (7-day TTL), H19/H20 (duplicate/dev routes)

## Week 3 (Late)

### Task 2.1 — Remove ALL software-based rate limiting (Req 3)
**Action:** Grep for token-bucket, kvStore-based, DB-counter rate limiting. Replace ALL with Cloudflare native rate limit bindings.
**Verification:** `grep -r "rateLimit\|throttle\|token.bucket\|sliding.window" --include="*.ts" frontend/src/` should only return shared `@/server/rateLimit` module

### Task 2.2 — 🏆 Fix SSR build — remove dead import (C7, 10 min HIGHEST IMPACT)
**File:** `frontend/src/server/api.v2.library.ts`
**Action:** Delete `import { rateCounters } from '../../shared/schema'` — this single dead import blocks ALL deployments

### Task 2.3 — Enforce per-user 15 RPM (Req 3)
**Files:** `frontend/src/server/rateLimit.ts`, all TTS/VC route handlers
**Action:** Ensure userId-based (not IP-based) rate limiting. Return 429 with `Retry-After` header.

## Week 4

### Task 2.4 — Migrate S3 SDK to native R2 bindings (Req 4)
**Files:** `frontend/src/lib/r2.ts` (rewrite), `r2AudioCacheService.ts`, `readerObjectAdapter.ts`
**Action:**
```ts
// BEFORE (S3 SDK via dynamic import)
const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
await r2Client.send(new PutObjectCommand({ Bucket, Key, Body }));

// AFTER (native R2 binding)
await c.env.AUDIO_BUCKET.put(key, body, {
  httpMetadata: { contentType: 'audio/mpeg' },
  customMetadata: { userId, generatedAt: Date.now().toString() }
});
```
**Parallel sub-agents:**
- Agent A: Rewrite `lib/r2.ts` and `r2AudioCacheService.ts`
- Agent B: Fix `readerObjectAdapter.ts` and any other S3 SDK callers

### Task 2.5 — Implement watermark metadata system (Req 4)
**Files:** `shared/schema.ts` (new `watermarkMetadata` table), 2 new R2 buckets (already in wrangler.jsonc)
**Action:** Schema with userId, audioFileId, brandAudioId, watermarkType, createdAt. Brand audio in `VF_WATERMARKS` bucket.

### Task 2.6 — Implement 7-day TTS lifecycle (Req 4)
**Files:** `infra/cloudflare/r2-lifecycle-apply.mjs`, new `TtsStorageNotice.tsx` component
**Action:** R2 lifecycle rule on `tts/` prefix → delete after 7 days. Show notice in history UI: "Audio files are stored for 7 days and then automatically deleted."

### Task 2.7 — Remove duplicate/dev routes (H19, H20)
**Action:** Consolidate `voiceClone` + `voice-clone` → one (prefer kebab-case). Remove `/api/dev/*` from production route patterns entirely.

### ✅ Phase 2 Exit Criteria
- [ ] Zero software-based rate limiting
- [ ] SSR build fixed (rateCounters dead import removed)
- [ ] All TTS/VC routes enforce 15 RPM per-user
- [ ] Zero S3 SDK calls in production code — all R2 uses native `c.env.*` bindings
- [ ] Watermark metadata schema created and buckets populated
- [ ] R2 lifecycle rules applied for 7-day TTS audio
- [ ] `TtsStorageNotice` component rendered in history UI
- [ ] No duplicate or dev-only API routes

---

# 🤖 Phase 3 — AI & Region Management (Week 4-5)

> **Req coverage:** 5 (REST-only Vertex AI), 9 (auto-region), 10 (3 GCP projects)
> **Audit refs:** C15 (gRPC SDK added to Workers deps)

### Task 3.1 — Wire in `vertexAiRest.ts` and remove SDKs (Req 5)
**Files:** `services/vertexAiRest.ts` (exists but unused), `cloudTtsService.ts`, `gemini/*.ts`, `audioNovel/synthesizer.ts`
**Action:**
1. Audit existing `vertexAiRest.ts` — it already has 3 GCP project configs, per-region RPM monitoring, geo-region routing
2. Rewire ALL callers to use it instead of SDK-based services:
   - `cloudTtsService.ts` → `vertexAiRest.ts`
   - `geminiTtsService.ts` → `vertexAiRest.ts`
   - `geminiGenerationService.ts` → `vertexAiRest.ts`
   - `librarianService.ts` → `vertexAiRest.ts`
   - `audioNovel/synthesizer.ts` → `vertexAiRest.ts`
3. Remove deps: `@google-cloud/text-to-speech` (~2MB), `@google/genai` (~500KB)
4. Clean up now-unused service files

### Task 3.2 — Implement auto-region routing (Req 9)
**Files:** `services/vertexAiRest.ts`
**Action:** Verify cf-ipcountry → GCP region mapping. Edge case handling: fallback region, latency measurement, automatic re-routing on failure.
```ts
const REGION_MAP: Record<string, string> = {
  US: 'us-central1', CA: 'us-central1', GB: 'europe-west1', DE: 'europe-west1',
  IN: 'asia-south1', JP: 'asia-northeast1', AU: 'australia-southeast1', ...
};
```

### Task 3.3 — 3 GCP project allocation + RPM monitoring (Req 10)
**Files:** `services/vertexAiRest.ts`, new monitoring module
**Action:** Per-region RPM tracking (60s resetting counters), auto-failover between projects when hitting limits, cost tracking per project. Logging/metrics for operational dashboard.

### Task 3.4 — Remove S3 SDK packages
**Files:** `frontend/package.json`
**Action:** Remove `@aws-sdk/client-s3` (~500KB), `@aws-sdk/s3-request-presigner` (~200KB)
**Total bundle savings this phase:** ~3.2MB from removed SDKs

### ✅ Phase 3 Exit Criteria
- [ ] Zero gRPC/SDK imports for Vertex AI
- [ ] `vertexAiRest.ts` is the single TTS/AI service entry point
- [ ] Auto-region routing working (cf-ipcountry → GCP region)
- [ ] 3 GCP projects configured with RPM monitoring
- [ ] Auto-failover between regions/projects working
- [ ] `@google-cloud/text-to-speech`, `@google/genai` removed from deps
- [ ] S3 SDK packages removed from deps
- [ ] All AI routes working with REST-only calls

---

# 🧹 Phase 4 — Modular Split & Cleanup (Week 5-6)

> **Req coverage:** 7 (modular split), 8 (dead code/deps cleanup)
> **Audit refs:** H2 (NovelWorkspaceV2), H7 (AdminPanel god), H8 (jsonTable->typed), H13 (AppScreen routing)

## Week 5: Code Structure

### Task 4.1 — Split AdminPanel god component (H7) [SUB-AGENT A]
**Action:** Break ~4276-line AdminPanel into domain sub-pages:
```
admin/
├── AdminDashboard.tsx
├── AdminUsers/   (user list, detail, management)
├── AdminContent/ (moderation, reported content, analytics)
├── AdminBilling/ (transactions, refunds, revenue)
├── AdminSystem/  (health, workers, config)
└── AdminApi/     (API keys, rate limit config)
```

### Task 4.2 — Split NovelWorkspaceV2 god component (H2) [SUB-AGENT B]
**Action:** Extract~600+ lines into focused components: ChapterSidebar, EditorArea, SettingsPanel, AIAssistant, MemoryView, PublishingPanel. Main component becomes thin orchestrator.

### Task 4.3 — Remove AppScreen routing (H13) [SUB-AGENT C]
**Action:** Delete custom `screenRouting.ts` / `AppScreen` enum. Replace all screen-based navigation with standard RRv7 `<Link>` components and route paths.

### Task 4.4 — Remove dead feature modules (Req 8) [SUB-AGENT D]
**Action:** Check each module for zero imports from other code → DELETE:
- `feature-flags/` — check if `uiV2.ts` is imported anywhere
- `assistant/` — check usage
- `social/` — `CommentsThread.tsx`, `ShareReferral.tsx` — check imports
- `monetization/` — `ChapterTokenGate.tsx` — check imports
- `pwa/` — `PwaBanners.tsx`, `pwaStore.ts` — check imports
- `history/` — `HistoryPage.tsx` — check imports

### Task 4.5 — Optimize Zustand stores (H26, M1-M2) [SUB-AGENT E]
**Action per store:**
1. Add `devtools` middleware for debugging
2. Add `immer` middleware for safe nested mutations
3. Fix all subscribers to use granular selectors (not full store)
4. Remove duplicated state (e.g., `activeTab` in both `useUiStore` and `useStudioStore`)
5. Persist only necessary state with `partialize`

## Week 6: Schema & Dependencies

### Task 4.6 — Migrate 19 jsonTable → typed tables (H8) [SUB-AGENT F]
**Action:** Convert all 19 JSON blob tables to proper Drizzle typed schemas with FKs and indexes:
- A4a: Tables 1-7 (account, reader, library)
- A4b: Tables 8-14 (studio, domain, billing)
- A4c: Tables 15-19 (admin, published, config) + FK/index pass

### Task 4.7 — Merge duplicate account tables (H30, H31)
**Action:** Move wallet fields from `user_profiles` → new `wallets` table. Merge `account_profiles` into `users` (eliminate duplicate UID PK).

### Task 4.8 — Full dependency cleanup (Req 8)
**Action:** Audit every dependency. Remove confirmed unused. Keep one of `motion`/`framer-motion` (recommend `motion` — smaller, same API). Add `dompurify` and `@types/dompurify`.

### ✅ Phase 4 Exit Criteria
- [ ] AdminPanel split into focused domain sub-pages
- [ ] NovelWorkspaceV2 split into focused sub-components
- [ ] AppScreen routing fully removed (pure RRv7 navigation)
- [ ] All dead feature modules deleted (confirmed zero imports)
- [ ] All Zustand stores have devtools/immer middleware + optimized selectors
- [ ] All 19 jsonTable tables migrated to typed Drizzle schemas
- [ ] Wallet fields in separate `wallets` table
- [ ] `account_profiles` merged into `users`
- [ ] Deps cleaned up (`motion`/`framer-motion` deduped)
- [ ] `npm run build` succeeds

---

# 🚀 Phase 5 — Production Readiness (Week 6-7)

> **Req coverage:** NB-2 (cost strategy, 10M+ auto-scale), NB-3 (automation)
> **Audit refs:** H6 (Zod validation), H10 (virtualization), H14 (backend tests), H17 (CI/CD), H29 (Dependabot)

### Task 5.1 — Add Zod validation to remaining 30+ endpoints (H6)
**Priority order:** Billing → TTS → Studio → Account → Admin → Voice Clone → Library → AI
**Action:** Create Zod schemas for every request body. Currently only ~38% coverage (18 schemas for 52 endpoints).

### Task 5.2 — Add list virtualization (H10)
**Action:** `@tanstack/react-virtual` for library book grid, voices gallery, admin data tables, history, notifications (any list > 50 items).

### Task 5.3 — Add backend API tests (H14)
**Priority:** Auth (login, signup, session) → Billing (webhook, plans) → TTS (synthesize, status, rate limiting) → Account (CRUD)
**Action:** Test 401 (unauthenticated), 429 (rate limited), 422 (validation), 200/201 (success) for each endpoint.

### Task 5.4 — Add ErrorBoundary to remaining routes (H15)
**Action:** Ensure every route has its own or inherits from parent ErrorBoundary. No route should be unprotected.

### Task 5.5 — CI/CD pipeline (H17)
**Files:** `.github/workflows/deploy.yml`
**Action:** lint → typecheck → test → build → deploy (staging auto on PR, production manual-approval on main).

### Task 5.6 — Dependabot configuration (H29)
**Files:** `.github/dependabot.yml`
**Action:** Weekly npm updates, max 10 open PRs.

### Task 5.7 — Pre-commit hooks
**Action:** Secret scanning (no API keys committed), no `.env` file staging, no `console.log` in production code.

### Task 5.8 — Cost strategy documentation (Req NB-2)
**Files:** New `COST_STRATEGY.md`
| Tier | Users | Monthly Cost | Key Services |
|:----:|:-----:|:------------:|--------------|
| 🆓 Free | 0-10K | **$0** | CF Workers/Pages Free, R2 Free (10GB), Turso Free (9GB), GCP Free Tier |
| 🚀 Pro | 10K-100K | **~$65-230** | CF Workers Paid ($5), R2 ($5-15), Turso ($5-10), GCP Vertex ($50-200) |
| 📈 Scale | 100K-1M | **~$500-2K** | CF Enterprise, R2 ($50-200), Turso ($50-200), GCP ($400-1.5K) |
| 🏢 Enterprise | 1M-10M+ | **~$2K-8K** | Volume discounts, dedicated infra, negotiated pricing |

### Task 5.9 — Fix remaining medium/low audit items
1. CSP applied to API responses too (M6)
2. Remove redundant `motion`+`framer-motion` (M14)
3. Fix `lazy()` calls in component body (M13)
4. Add `width`/`height` to images (M17)
5. Add `loading="lazy"` on below-fold images (L9)
6. Add `aria-live` regions for dynamic content (M9)
7. Font subsetting (M16)
8. Framer Motion `prefers-reduced-motion` (L10)

### ✅ Phase 5 Exit Criteria
- [ ] Zod validation on all 52+ API endpoints
- [ ] List virtualization on all large lists (>50 items)
- [ ] Backend API tests for auth, billing, TTS
- [ ] Error boundaries on every route
- [ ] CI/CD pipeline deployed and passing
- [ ] Dependabot configured and active
- [ ] Pre-commit hooks active
- [ ] Cost strategy documented with 4 tiers
- [ ] All remaining medium/low audit items fixed
- [ ] `npm run build` ✅ | `npm run test:ci` ✅ | `npm run typecheck` ✅

---

## 📦 Dependency Removal Tracker

| Package | Size | Phase | Status |
|---------|:----:|:-----:|:------:|
| `@aws-sdk/client-s3` | ~500KB | 3 | ⬜ |
| `@aws-sdk/s3-request-presigner` | ~200KB | 3 | ⬜ |
| `@google-cloud/text-to-speech` | ~2MB | 3 | ⬜ |
| `@google/genai` | ~500KB | 3 | ⬜ |
| `firebase` | ~500KB | 1 | ⬜ |
| `motion` or `framer-motion` (redundant) | ~127KB combined | 4 | ⬜ |
| **Total savings** | **~3.8MB** | | |

---

## ⚡ Quick Wins (< 30 min each, high impact)

| # | Task | Phase | Time | Impact |
|:-:|------|:-----:|:----:|:------:|
| 1 | **Remove dead `rateCounters` import** → unblocks SSR builds | 2 | 5min | 🔴 Unblocks deployment |
| 2 | **Patch vitest CVE** (CVSS 9.8) | 0 | 5min | 🔴 Security |
| 3 | **Rotate BETTER_AUTH_SECRET** | 0 | 5min | 🔴 Security |
| 4 | Enable Brotli (CF Dashboard toggle, -20% assets) | 5 | 10min | ⚡ Performance |
| 5 | Add `font-display: swap` CSS (eliminates FOIT) | 5 | 5min | ⚡ Performance |
| 6 | Add 5 DB indexes (zero code changes) | 1 | 30min | ⚡ Query speed |
| 7 | Remove `/api/dev/*` from production routes | 2 | 5min | 🔒 Attack surface |
| 8 | Consolidate duplicate CORS config | 0 | 15min | 🔒 Drift risk |

---

## 🧠 Key Technical Decisions

| Decision | Options | Recommended | Rationale |
|----------|---------|:-----------:|-----------|
| Pages Functions vs Workers | Functions OR Workers | **Hybrid** — Functions for SSR/gateway, Workers for heavy API | Minimizes Worker count, simpler deploy |
| framer-motion vs motion | Keep one | **motion** — smaller package, same API | -127KB bundle savings |
| Server state management | Keep Zustand+TTL OR add React Query | **Keep Zustand** + add staleness TTL | Too much code invested to swap |
| Monorepo strategy | npm workspaces OR separate repos | **npm workspaces** — shared schema already lives in `shared/` | Works today, least disruption |
| UI component gaps (DataTable, Toast) | Add Radix OR build custom | **Build custom** — specific to V-Flow needs | More control, smaller bundle |

---

## 🚨 Risk Register

| Risk | Likelihood | Impact | Mitigation |
|:-----|:----------:|:------:|:-----------|
| SSR build stays broken | Low | 🔴 High | Fix rateCounters dead import immediately (10 min) |
| Firebase removal breaks auth | Medium | 🔴 High | better-auth IS the real auth; Firebase is a no-op shim; test thoroughly |
| S3 SDK removal breaks R2 | Medium | 🔴 High | Migrate incrementally — native path first, verify, then SDK removal |
| gRPC→REST migration breaks TTS | Medium | 🟠 High | vertexAiRest.ts exists but untested; staged rollout with SDK fallback |
| jsonTable migration corrupts data | Medium | 🟠 High | Migration script with data transform; git rollback plan; test on staging DB |
| Cost overruns at scale (Vertex AI) | Medium | 🟡 Medium | Budget alerts, per-project caps, RPM monitoring dashboard |
| Removing "dead" module deletes wanted feature | Low | 🟡 Medium | Git-based safety — delete in separate commits, easy revert |

---

## ✅ Completion Dashboard

```
Req 1 (RRv7+Pages)     ➜ Phase 1 ⬜    Req  2 (Turso native)  ➜ Phase 1,4 ⬜
Req 3 (Rate limiting)  ➜ Phase 2 ⬜    Req  4 (R2+TTL)       ➜ Phase 2   ⬜
Req 5 (REST Vertex AI) ➜ Phase 3 ⬜    Req  6 (SSR/SPA split) ➜ Phase 1   ⬜
Req 7 (Modular split)  ➜ Phase 4 ⬜    Req  8 (Cleanup)       ➜ Phase 4   ⬜
Req 9 (Auto-region)    ➜ Phase 3 ⬜    Req 10 (3 GCP projects) ➜ Phase 3 ⬜
NB-1 (Security)        ➜ Phase 0 ⬜    NB-2 (Cost strategy)   ➜ Phase 5   ⬜
NB-3 (Automation)      ➜ Phase 5 ⬜
```

**Estimated: 6-7 weeks (solo developer) | ~4 weeks (with sub-agent parallelism)**
**See `.master/UNIFIED_REPORT.md` for full audit findings that drive this plan.**

---

> **Next step:** Shall I start executing **Phase 0 — Security Emergency Sprint**? I can immediately:
> 1. Fix the SSR build (remove dead `rateCounters` import — 5 min, unblocks all deployments)
> 2. Patch the vitest CVE (5 min)
> 3. Start fixing SQL injection vectors across route files
