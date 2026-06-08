# Agent 3 — Infrastructure & Build Audit Report

**Date:** 2026-06-08  
**Scope:** Build configuration, worker infrastructure, CI/CD pipeline, environment management, dependency analysis, bundle optimization, SSR strategy, and tooling.  
**Auditor:** Agent 3 (Infrastructure & Build)

---

## Overall Score: **58/100**

The project has solid foundations — V8 tuning, env-var tooling, streaming SSR, vendor chunking — but is held back by incomplete Cloudflare Workers migration, missing CI/CD pipeline maturity, legacy Next.js detritus polluting the build system, and critical gaps in deployment automation.

---

## Critical Issues

### C1. Seven Worker Directories Are Empty — No Source or Configuration

The workspace declares 7 Cloudflare Workers under `workers/` (admin, api, app, auth, billing, landing, novel, studio) but **every directory is empty or contains only log files**:

| Worker | Contents |
|--------|----------|
| `workers/admin/` | Empty |
| `workers/api/` | `api.err.log`, `api.log`, `auth.err.log`, `auth.log`, `install.log`, `install2.log`, `studio.err.log`, `studio.log` |
| `workers/app/` | `app-errors.log`, `dev-err.log`, `dev-out.log` |
| `workers/auth/` | Empty |
| `workers/billing/` | Empty |
| `workers/landing/` | `novel.err.log`, `novel.log` |
| `workers/novel/` | `novel.err.log`, `novel.log` |
| `workers/studio/` | Empty |

No `wrangler.jsonc` or `wrangler.toml` exists in any of them. Only two actual workers exist:
1. **`frontend/wrangler.jsonc`** — main `v-flow-ai` SSR worker
2. **`infra/cloudflare/site-lock/wrangler.jsonc`** — `v-flow-ai-site-lock` worker

**Impact:** The multi-worker architecture is entirely aspirational. Any deployment strategy depending on 7 workers will fail at deploy time. The project effectively runs a single monolithic worker for all concerns.

### C2. No CI/CD Deploy Pipeline

The only CI workflow (`.github/workflows/test.yml`) runs unit tests and E2E smoke tests on push/PR to `main`/`master`. There is **no deploy job** for any environment — no production deploy, no staging deploy, no preview deploy, no Cloudflare Pages or Workers deploy.

**Impact:** Every deployment must be done manually via `npm run cloudflare:deploy` or `wrangler deploy` on a developer's machine. This is a single point of failure and a recipe for configuration drift.

### C3. Legacy Next.js Artifacts Still Present

Despite the migration to React Router v7, multiple Next.js artifacts remain:

| Artifact | Location | Concern |
|----------|----------|---------|
| `next-env.d.ts` | `frontend/next-env.d.ts` | References `next` types, `.next/types/routes.d.ts` |
| `.next/`, `.next-*/` patterns | ESLint ignores (6 patterns) | Kept for compatibility but suggests incomplete cleanup |
| `dev:legacy` scripts | `frontend/package.json` | `run-next-dev-with-guard.mjs --turbopack` and `--webpack` variants |
| `build:legacy` script | `frontend/package.json` | `next build` + `prune-bundled-audio.mjs` |
| Bundle scripts target `.next` | `bundle-report.mjs`, `bundle-budget.mjs` | Both parse `build-manifest.json` and `.next/static/` — non-existent in React Router |
| `clean-frontend-artifacts.mjs` | Cleans `.next`, `.open-next` | React Router doesn't produce these |
| NEXT_PUBLIC_* shim | `vite.config.ts` | 20-line NEXT_PUBLIC_* compatibility define that may never be triggered |

**Impact:** Legacy tooling creates confusion. Bundle budget/report scripts silently pass with zero data, giving false confidence.

---

## High Issues

### H1. No TypeScript Type-Checking or Linting in CI

The CI workflow runs only `test:ci` and `e2e:smoke:md`. There is no `typecheck` or `lint` job. The root `package.json` has well-configured typecheck and lint scripts (`tsc --noEmit` + `eslint`), but CI never invokes them.

**Impact:** Type errors and lint violations can merge undetected, accumulating technical debt.

### H2. `firebase` Dependency Is Deprecated but Still a Production Dependency

- `frontend/package.json` lists `firebase: "11.4.0"` as a runtime dependency
- `.env.example` clearly states: *"Firebase Auth (DEPRECATED — Better-Auth is the auth provider). Kept for backward compat during the migration window."*
- Several server source files still import from Firebase (`getFirebaseAdminFirestore`, `verifyFirebaseRequest`)
- The Firebase client SDK (`firebase`) is **~400 KB gzipped** and bundles into the client app, even if only server-side code uses it

**Impact:** Unnecessary bundle weight for all users if Firebase code paths are still triggered. Continued security update burden for a deprecated dependency.

### H3. `@vitejs/plugin-react` in devDependencies but Unused in Main Vite Config

`@vitejs/plugin-react` (`^5.2.0`) is listed in `frontend/devDependencies` but:
- Not imported or used in `frontend/vite.config.ts` (which uses `@react-router/dev/vite`'s `reactRouter()` plugin instead)
- Only used in `frontend/vitest.config.ts` for the test runner
- React Router v7 handles JSX transform via its own compilation pipeline

**Impact:** Unnecessary install dependency; minor but adds to `node_modules` weight.

### H4. Duplicate Root-Level Dependencies Also Listed in Frontend

Root `package.json` lists:
```json
"devDependencies": {
    "@tailwindcss/node": "4.0.9",
    "@tailwindcss/oxide": "4.0.9",
    "@tailwindcss/postcss": "4.0.9",
    "tailwindcss": "4.0.9"
}
```

These same packages are duplicated in `frontend/package.json`:
```json
"devDependencies": {
    "@tailwindcss/node": "4.0.9",
    "@tailwindcss/oxide": "4.0.9",
    "@tailwindcss/postcss": "4.0.9",
    "tailwindcss": "4.0.9",
    "tailwindcss-animate": "1.0.7"
}
```

With npm workspaces, the workspace root installs a single copy in `node_modules`, but the dual declaration creates version drift risk and confusion about ownership.

### H5. No Secret Scanning in CI

The `scripts/scan-staged-secrets.mjs` is an excellent pre-commit secret scanner but:
- Not invoked anywhere in CI
- Only runs via `git diff --cached`, which means it's strictly pre-commit (and depends on git hooks being installed via `npm run hooks:install`)
- CI pushes could include secrets that bypass local pre-commit hooks

**Impact:** Secrets can leak through the CI/CD pipeline undetected.

---

## Medium Issues

### M1. Bundle Report/Budget Scripts Are Next.js-Only — Don't Work With React Router

Both `bundle-report.mjs` and `bundle-budget.mjs`:
- Read `.next/build-manifest.json` — doesn't exist in React Router builds
- Parse `.next/static/` directory — React Router outputs to `build/client/`
- Reference `NEXT_DIST_DIR` / `VF_NEXT_DIST_DIR` env vars

The `npm run bundle:report` and `npm run audit:prod` scripts will complete with **zero real data**, giving a false sense of monitoring.

### M2. `clean-frontend-artifacts.mjs` References Non-Existent Paths

The cleanup script attempts to delete:
- `index.html`, `index.tsx`, `App.tsx`, `src/main.tsx` (in `frontend/`)
- `src/pages/` directory
- `app/(workspace)/` directory

These may or may not exist, but the script's existence suggests the migration is still in progress and cleanup targets are aspirational.

### M3. No Bundle Visualizer Plugin

`vite.config.ts` has no `rollup-plugin-visualizer` or `vite-plugin-visualizer` to analyze bundle composition. This makes it impossible to:
- Identify which dependencies contribute the most bytes to the client bundle
- Track bundle size regressions across builds
- Debug if server-only deps leak into the client bundle

### M4. `@aws-sdk/client-s3` and `@google-cloud/text-to-speech` May Leak Into Client Bundle

Both are listed as runtime `dependencies` in `frontend/package.json`:
- `@aws-sdk/client-s3: 3.1024.0` (~1.5 MB total for AWS SDK family)
- `@google-cloud/text-to-speech: 6.4.0`

If these are imported in any route component, loader, or client module (not properly tree-shaken into server-only chunks), they will bloat the client bundle significantly. React Router's SSR with `build.target: 'es2022'` helps, but the `manualChunks` config has no vendor bucket that captures these.

### M5. Single CI Workflow With No Matrix Strategy

The `test.yml` workflow has two sequential-ish jobs on `ubuntu-latest`:
- Node 20 only (should test engines range: >=20 <23)
- No Windows or macOS matrix (relevant for developer experience)
- No multiple Node version testing

### M6. No Environment Separation (Staging/Production)

- All workers use `workers_dev: true` (also deployed to `*.workers.dev`)
- No preview/staging environment configuration
- No environment-specific `vars` or `secrets` in CI
- The `CORS_ORIGIN` in `frontend/wrangler.jsonc` includes both `v-flow-ai.com` and localhost — doesn't distinguish environments

### M7. Sentry DSN Is a Placeholder

`.env.example` documents `SENTRY_DSN` and `VITE_SENTRY_DSN` but neither is set in any runtime config. No Sentry integration package is listed in `package.json`. Error monitoring is entirely absent.

### M8. PostCSS Only Has Tailwind Plugin

`postcss.config.cjs` contains only `@tailwindcss/postcss`. This is fine for Tailwind v4 (which is PostCSS-native), but there is no:
- `autoprefixer` (though Vite handles this via esbuild)
- `cssnano` or other minification (Vite handles minification)
- Any PostCSS compatibility plugins

**Note:** This is arguably fine for Tailwind v4 + Vite, listed as Medium only because there's no explicit CSS processing pipeline documentation.

---

## Low / Info Issues

### L1. `compatibility_date` Is Hardcoded in wrangler.jsonc

`frontend/wrangler.jsonc` has `"compatibility_date": "2026-04-18"`. This should be updated regularly as Cloudflare releases new compatibility flags. Consider using `"compatibility_date": "$CURRENT_DATE"` or automating updates.

### L2. KV Namespace Has Placeholder ID

`frontend/wrangler.jsonc`:
```json
"kv_namespaces": [{
    "binding": "CACHE",
    "id": "vf_cache_placeholder"
}]
```

The placeholder ID will cause deployment failures if not replaced with a real KV namespace ID before deploy.

### L3. Package.json Override for React Router

```json
"overrides": {
    "v-flow-ai-studio": {
        "react-router": "^7.1.5"
    }
}
```

This override forces `react-router ^7.1.5` for the `v-flow-ai-studio` package. If the frontend package (`v-flow-ai-studio`) depends on React Router, and this override exists (it's the same package), it may be redundant or indicate a complex dependency chain worth auditing.

### L4. `concurrently` in Root Dependencies But Not Used in Scripts

`concurrently: ^9.2.1` is listed in root `devDependencies` but no root script uses it. May have been used historically to run multiple processes.

### L5. `tailwindcss-animate` as devDependency

`tailwindcss-animate: 1.0.7` is in `frontend/package.json` devDependencies. This is a Tailwind v3 plugin and may have **limited or no compatibility** with Tailwind v4 (which has a completely new plugin API). This should be verified.

### L6. `jose` in Both Root and Frontend Dependencies

`jose: ^6.2.3` appears in both `root/package.json` (dependencies) and `frontend/package.json` (dependencies). With npm workspaces, only one copy is installed, but the dual declaration is confusing.

### L7. `experimentalDecorators: true` in tsconfig.json

`tsconfig.json` has `"experimentalDecorators": true` and `"useDefineForClassFields": false`. These are legacy TypeScript options that should not be needed for modern React code. They may cause issues with class fields in some transpilation scenarios.

### L8. Playwright Smoke Tests Lack CI Environment Variable Validation

The E2E job in CI uses `${{ secrets.PLAYWRIGHT_ADMIN_EMAIL }}` and `${{ secrets.PLAYWRIGHT_ADMIN_PASSWORD }}` but there is no validation step that these secrets are set. If missing, the smoke tests will silently fail or produce false negatives.

### L9. Lighthouse CI Disables Key Checks

`lighthouserc.json` disables:
- `uses-http2` — off (acceptable locally)
- `csp-xss` — off (missing CSP headers)
- `unused-javascript` — off (SSR + code splitting makes this less applicable)
- `unused-css-rules` — off (Tailwind purging may cause false positives)

Disabling CSP-XSS and unused-JS is common for modern apps, but CSP should be addressed before production.

### L10. No `package-lock.json` Validation in CI

The CI runs `npm ci` which requires a lockfile, but there's no step verifying the lockfile is up to date (e.g., `npm ls` for extraneous packages).

---

## Build System Assessment

| Category | Status | Score |
|----------|--------|-------|
| **Build tool** | Vite 6 + React Router v7 | ✅ |
| **Build target** | `es2022` (modern browsers) | ✅ |
| **Vendor chunking** | manualChunks (radix, motion, state, icons, misc) | ✅ |
| **Min chunk size** | `experimentalMinChunkSize: 5KB` | ✅ |
| **CSS pipeline** | Tailwind v4 via PostCSS | ✅ |
| **Aliases** | `@/` → `src/`, `@services/` plugin | ✅ |
| **Env injection** | `loadEnv` + `define` for NEXT_PUBLIC_* | ✅ |
| **SSR config** | `ssr: true` in react-router.config.ts | ✅ |
| **TypeScript strictness** | `strict: true`, `noUncheckedIndexedAccess: true` | ✅ |
| **TypeScript config** | 3 configs (base, vite, typecheck) | ✅ |
| **Module dedupe** | `dedupe: ['react', 'react-dom', 'react-router']` | ✅ |
| **Optimize deps** | `optimizeDeps.include` for React + router | ✅ |
| **Bundle visualization** | ❌ Missing | ⚠️ |
| **Bundle budgets** | ❌ Next.js-only scripts (non-functional) | ❌ |
| **Legacy cleanup** | ❌ Next.js artifacts remain | ❌ |
| **Build target coverage** | No legacy browser support | ⚠️ |

### Build Pipeline Flow

```
.env.local / env vars
    ↓
loadEnv() in vite.config.ts (reads from workspace root)
    ↓
NEXT_PUBLIC_* → process.env.NEXT_PUBLIC_* via define
NODE_ENV → process.env.NODE_ENV via define
    ↓
reactRouter() plugin
servicesAliasPlugin() (custom resolver)
    ↓
Rollup: es2022 target
manualChunks: radix | motion | zustand | lucide | misc
experimentalMinChunkSize: 5KB
    ↓
Build output: build/client/ (static) + build/server/ (worker)
    ↓
wrangler deploy -- build/client/ as assets, build/server/index.js as worker
```

### TypeScript Config Assessment

| Config | Use | Assessment |
|--------|-----|------------|
| `tsconfig.json` | Base config (strict, bundler resolution) | ✅ Good |
| `tsconfig.vite.json` | Vite build (jsx: react-jsx, vite/client types) | ✅ Correct |
| `tsconfig.typecheck.json` | CI typecheck (broader includes, no incremental) | ✅ Good |

**Notable exclusions from tsconfig.json (47+ entries)**
The base tsconfig.json excludes most of `src/server/` (14 subdirectories) and several individual files. This is by design because these server modules are only used in the worker runtime, not in the client bundle. However, it means:

- No type-checking for server-only code unless separately configured
- Some excluded files (`src/server/workers/*`) are critical (TTS consumer runs in the worker)

---

## Worker Infrastructure Assessment

### Worker 1: `v-flow-ai` (Main Application Worker)

| Property | Value | Assessment |
|----------|-------|------------|
| **Config file** | `frontend/wrangler.jsonc` | ✅ |
| **Name** | `v-flow-ai` | ✅ |
| **Main** | `build/server/index.js` | ✅ (React Router SSR) |
| **Compatibility date** | 2026-04-18 | ✅ Recent |
| **Compatibility flags** | `nodejs_compat`, `global_fetch_strictly_public` | ✅ |
| **Minify** | `true` | ✅ |
| **Assets** | `build/client/` → `ASSETS` binding | ✅ |
| **R2 buckets** | `VF_NOVEL_STORAGE`, `AUDIO_BUCKET` | ✅ |
| **KV namespaces** | `CACHE` (placeholder ID) | ⚠️ Placeholder |
| **Queues** | `vf-tts-jobs` (producer + consumer, DLQ) | ✅ |
| **Rate limiting** | 4 limiters (TTS, Voice Clone, API, Admin) | ✅ |
| **Durable Objects** | `UserSessionDO` | ✅ |
| **Routes** | `dev.v-flow-ai.com/*` | ⚠️ Dev only |
| **R2 lifecycle** | Auto-expire studio audio (1d) + batch audio (7d) | ✅ |
| **SSR entry** | `app/entry.worker.ts` | ✅ |
| **CORS** | Built-in preflight handler + allowlist | ✅ |

### Worker 2: `v-flow-ai-site-lock`

| Property | Value | Assessment |
|----------|-------|------------|
| **Config file** | `infra/cloudflare/site-lock/wrangler.jsonc` | ✅ |
| **Name** | `v-flow-ai-site-lock` | ✅ |
| **Main** | `src/index.js` | ✅ |
| **Compatibility date** | 2026-04-04 | ✅ |
| **Routes** | `v-flow-ai.com/*`, `www.v-flow-ai.com/*` | ✅ |
| **Vars** | `SITE_LOCK_PROTECTED_HOSTS` | ✅ |

### Workers 3-8: Empty Directories

| Worker | Status | Notes |
|--------|--------|-------|
| `workers/admin/` | ❌ Empty | No source, no config |
| `workers/api/` | ❌ Logs only | `api.err.log`, `auth.err.log` etc. |
| `workers/app/` | ❌ Logs only | `app-errors.log`, `dev-err.log` |
| `workers/auth/` | ❌ Empty | No source, no config |
| `workers/billing/` | ❌ Empty | No source, no config |
| `workers/landing/` | ❌ Logs only | `novel.err.log` |
| `workers/novel/` | ❌ Logs only | `novel.err.log` |
| `workers/studio/` | ❌ Empty | No source, no config |

**Recommendation:** Either remove these empty directories or create a concrete plan for extracting them into separate Workers. Currently, all server logic is bundled into the single `v-flow-ai` worker, which may exceed the 16 CPU-ms per-request budget under load.

---

## CI/CD Assessment

| Category | Details | Score |
|----------|---------|-------|
| **CI platform** | GitHub Actions (`ubuntu-latest`) | ✅ |
| **Workflow files** | 1 (`test.yml`) | ⚠️ |
| **Trigger branches** | `main`, `master` (push + PR) | ✅ |
| **Unit tests** | Vitest (`npm run frontend -- test:ci`) | ✅ |
| **E2E tests** | Playwright smoke (`e2e:smoke:md`) | ✅ |
| **Linting** | ❌ Missing | ❌ |
| **Type checking** | ❌ Missing | ❌ |
| **Build verification** | ❌ Missing | ❌ |
| **Bundle budget check** | ❌ Missing | ❌ |
| **Deploy (production)** | ❌ Missing | ❌ |
| **Deploy (staging)** | ❌ Missing | ❌ |
| **Preview deploys** | ❌ Missing | ❌ |
| **Secret scanning** | ❌ Missing | ❌ |
| **Caching** | `actions/cache@v4` for npm | ✅ |
| **Node version matrix** | ❌ Single version (20) | ❌ |
| **OS matrix** | ❌ Ubuntu only | ❌ |
| **Secrets management** | GitHub secrets (2 vars) | ⚠️ |
| **Dependency audit** | ❌ Missing | ❌ |

### CI Pipeline Flow

```
Push/PR to main/master
    ↓
Checkout v4 + Setup Node 20 + npm cache
    ↓
npm ci (root + workspaces)
    ↓
┌─ unit-test ─────────────────┐
│ npm run frontend -- test:ci  │
└──────────────────────────────┘
    ↓
┌─ e2e-test ────────────────────────────────────┐
│ npx playwright install --with-deps              │
│ npm run frontend -- e2e:smoke:md                │
│ (with PLAYWRIGHT_ADMIN_EMAIL/PASSWORD secrets)  │
└────────────────────────────────────────────────┘
```

---

## Environment Configuration Assessment

| Category | Status | Score |
|----------|--------|-------|
| **.env.example** | Comprehensive, documented | ✅ |
| **NEXT_PUBLIC_ -> Vite shim** | Via `define` in vite.config.ts | ✅ |
| **VITE_* vars** | Standard Vite convention | ✅ |
| **Wrangler vars** | 15 vars in wrangler.jsonc | ✅ |
| **CORS config** | Explicit allowlist | ✅ |
| **Secrets in wrangler** | ❌ Not separated (all in vars) | ❌ |
| **Environment separation** | ❌ No staging/prod distinction | ❌ |
| **Runtime env loading** | `load-runtime-env.mjs` | ✅ |
| **backend-dev.env.json** | Present (REDACTED values) | ✅ |

### Env Var Flow

```
.env.local (local dev only, gitignored)
    ↓
load-runtime-env.mjs → process.env
    ↓
vite.config.ts: loadEnv() → NEXT_PUBLIC_* → define
    ↓
wrangler.jsonc: vars { ... } → worker env bindings
    ↓
entry.worker.ts: initEnv() → process.env (one-time per isolate)
    ↓
Route handlers access via env.XXX or process.env.XXX
```

### Secret Management

**No secrets currently in wrangler's `vars`** — the wrangler.jsonc `vars` block contains only configuration values (model names, URLs, flags). Actual secrets (database tokens, API keys, Firebase credentials) must be set via `wrangler secret put` or `wrangler secret:bulk`. There is no automation for this process.

---

## Bundle Analysis

### Vendor Chunking Strategy

The `manualChunks` config in `vite.config.ts` creates these vendor buckets:

| Chunk | Source Packages | Risk |
|-------|----------------|------|
| `vendor-radix` | `@radix-ui/*` (8 packages) | Low — tree-shakeable primitives |
| `vendor-motion` | `motion`, `@motionone/*` | Medium — framer-motion can be large |
| `vendor-state` | `zustand` | Low — ~3 KB minified |
| `vendor-icons` | `lucide-react` | Low — tree-shakeable |
| `vendor-misc` | `clsx`, `tailwind-merge`, `vaul`, `cmdk` | Low — small utilities |

### Missing from vendor chunks

The following significant dependencies are NOT explicitly chunked:
- `react` + `react-dom` (~130 KB combined) — handled by deduplication ✅
- `react-router` (~50 KB)
- `firebase` (~400 KB gzipped) — **this is the biggest risk**
- `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (~150 KB)
- `better-auth` + `@better-auth/drizzle-adapter`
- `drizzle-orm` (~50 KB)
- `framer-motion` — similar to `motion` but may have separate imports

### Bundle Budget Targets (from bundle-budget.mjs)

| Budget | Target | Notes |
|--------|--------|-------|
| Eager JS | 400 KB (configurable) | ⚠️ Script reads .next, not build/client |
| Eager CSS | 320 KB (configurable) | ⚠️ Same issue |
| Eager WASM | 5 MB (configurable) | ✅ |
| ML chunk | 900 KB (configurable) | ✅ |

**The budget script reads from `.next/build-manifest.json` which doesn't exist in React Router — budgets are effectively not enforced.**

### Recommendations for Bundle

1. Add a `vendor-aws` chunk for AWS SDK packages
2. Add a `vendor-auth` chunk for better-auth + drizzle adapter
3. Add `rollup-plugin-visualizer` to debug bundle composition
4. Migrate bundle budget scripts to read from `build/client/` (React Router output)
5. Add bundle size CI check using the corrected budget script

---

## SSR & Rendering Strategy Assessment

| Feature | Implementation | Assessment |
|---------|---------------|------------|
| **SSR mode** | `ssr: true` (react-router.config.ts) | ✅ |
| **Streaming** | `renderToReadableStream` + `onShellReady` pattern | ✅ |
| **Shell flush** | Shell sent before Suspense resolves | ✅ |
| **Error handling** | `onError` callback, keeps 200 for client recovery | ✅ |
| **Cache headers** | Public routes: `s-maxage=300, stale-while-revalidate=86400` | ✅ |
| **Vary header** | `Vary: Cookie` for public routes (theme-aware) | ✅ |
| **Theme injection** | Cookie → `appContext.resolvedTheme` → loader | ✅ |
| **CORS preflight** | Short-circuits at Worker fetch (zero CPU) | ✅ |
| **Env initialization** | One-time per isolate cold start | ✅ |
| **Queue consumer** | TTS jobs via `handleTtsQueue` | ✅ |
| **Scheduled events** | Warm-up pattern in `scheduled()` handler | ✅ |
| **Durable Object** | `UserSessionDO` for session management | ✅ |

### Streaming SSR Pipeline

```
Request → entry.worker.ts fetch()
    ↓
OPTIONS? → 204 + CORS headers (short circuit)
    ↓
initEnv() (one-time per isolate)
    ↓
createRequestHandler(build)
    ↓
entry.server.tsx handleRequest()
    ↓
Parse cookies → resolvedThemeSnapshot
    ↓
Apply cache headers (public/private)
    ↓
renderToReadableStream(<ServerRouter>)
    ↓
Stream HTML shell immediately (onShellReady) → Suspense boundaries stream later
    ↓
Response with stream + headers
```

The SSR implementation is **well-architected** — shell-flush streaming, proper cache headers, CORS optimization, and Durable Objects for state management. No critical issues found.

---

## Scripts & Tooling Assessment

| Script | Location | Purpose | Assessment |
|--------|----------|---------|------------|
| `run-with-flags.mjs` | `scripts/` | Run npm with V8 tuning | ✅ Clean |
| `apply-node-env.mjs` | `scripts/` | Fork cmd with V8 tuning | ✅ Clean |
| `print-node-env.mjs` | `scripts/` | Print env setter commands | ✅ Clean |
| `doctor-node.mjs` | `scripts/` | Verify Node/V8/Libuv | ✅ Thorough |
| `doctor-copilot.mjs` | `scripts/` | Verify Copilot config | ✅ Thorough |
| `scan-staged-secrets.mjs` | `scripts/` | Pre-commit secret scan | ✅ Good |
| `secrets-doctor.mjs` | `scripts/` | Secret health check | ✅ |
| `check-heap.mjs` | `scripts/` | Heap usage check | ✅ |
| `guard-reserved-names.mjs` | `scripts/` | Reserved name guard | ✅ |
| `r2-lifecycle-apply.mjs` | `scripts/` | Apply R2 lifecycle rules | ✅ |
| `seed-admin.ts` | `scripts/` | Seed admin user | ✅ |
| `reset-admins.ts` | `scripts/` | Reset admin accounts | ✅ |
| `replace-phase2-state.mjs` | `scripts/` | State migration tool | ⚠️ Migration only |
| `remove-sidebar.mjs` | `scripts/` | UI migration tool | ⚠️ Migration only |
| `fix_admin_panel.js` | `scripts/` | Admin panel fix | ⚠️ One-time fix |
| `fix_admin_panel2.cjs` | `scripts/` | Admin panel fix | ⚠️ One-time fix |
| `fix_admin_panel3.cjs` | `scripts/` | Admin panel fix | ⚠️ One-time fix |
| `bundle-report.mjs` | `frontend/scripts/` | Bundle analysis | ❌ Next.js-only |
| `bundle-budget.mjs` | `frontend/scripts/` | Bundle budget check | ❌ Next.js-only |
| `run-next-dev-with-guard.mjs` | `frontend/scripts/` | Next.js dev server | ❌ Legacy |
| `prune-bundled-audio.mjs` | `frontend/scripts/` | Next.js build helper | ❌ Legacy |
| `run-standalone-server.mjs` | `frontend/scripts/` | Standalone server | ❌ Legacy |
| `load-runtime-env.mjs` | `frontend/scripts/` | Load .env.local | ✅ Clean |
| `verify-single-frontend.mjs` | `frontend/scripts/` | Migration verification | ⚠️ Migration only |
| `clean-frontend-artifacts.mjs` | `frontend/scripts/` | Clean build artifacts | ⚠️ References legacy paths |
| `run-playwright-smoke.mjs` | `frontend/scripts/` | E2E orchestration | ✅ |
| `perf-lighthouse.mjs` | `frontend/scripts/` | Lighthouse CI runner | ✅ |

### Doctor Scripts

The `doctor-node.mjs` and `doctor-copilot.mjs` are **excellent** — they check:
- Node version against `engines` field
- V8 heap size (recommends >=6 GB)
- `NODE_OPTIONS` and `UV_THREADPOOL_SIZE`
- `.nvmrc` / `.node-version` pinning
- Tool availability (git, npm, node, npx)
- Copilot agent parallelism (V8 safety)
- Model routing integrity
- YOLO/tool approval flags
- `chatLanguageModels.json` consistency
- Hook locations

These scripts are a **strength** — they prevent common agentic-coding pitfalls.

---

## Strengths

1. **SSR streaming architecture** — shell-flush, Suspense-ready, cache-header-aware
2. **CORS preflight optimization** — short-circuits at Worker edge, zero CPU for OPTIONS
3. **V8/Libuv environment tuning** — comprehensive scripts for 8 GB heap, 16 threadpool
4. **Runtime env initialization** — one-time per isolate, prevents cross-request contamination
5. **Vendor chunking strategy** — 5 manual buckets for cache optimization
6. **Experimental min chunk size** — 5 KB threshold prevents HTTP request waterfall
7. **Module deduplication** — React + ReactDOM + React Router deduped
8. **Doctor scripts** — thorough Node.js and Copilot configuration verification
9. **Pre-commit secret scanning** — 9 pattern categories, placeholder detection
10. **Drizzle ORM configuration** — clean, references shared schema directly
11. **Rate limiting** — 4 distinct rate limiters in wrangler config
12. **R2 lifecycle rules** — auto-expiry for studio/batch audio
13. **Queue with DLQ** — TTS job queue with dead letter queue
14. **UserSession Durable Object** — stateful session management
15. **Custom services alias plugin** — avoids deep relative imports
16. **TypeScript strict mode** — `strict: true`, `noUncheckedIndexedAccess: true`
17. **Playwright + Lighthouse integration** — E2E tests and performance budgets
18. **CORS origin validation** — regex-based preview domain support

---

## Top 10 Recommendations

### 1. Fix or Remove Empty Worker Directories (CRITICAL)
Either implement the 7 Workers with proper `wrangler.jsonc` and source code, or remove the empty directories and logs from version control. Consider a phased extraction: start with the most resource-intensive worker (e.g., TTS/audio processing) and split it off.

### 2. Add CI/CD Deploy Pipeline (CRITICAL)
Create GitHub Actions workflows for:
- **Staging deploy:** On PR to main → build + deploy to staging environment
- **Production deploy:** On push to main → build + typecheck + lint + test + deploy
- **Preview deploy:** On PR from feature branches → ephemeral Cloudflare preview URL
- Use `wrangler deploy --env=<environment>` with environment-specific vars

### 3. Remove Legacy Next.js Artifacts (HIGH)
- Delete `frontend/next-env.d.ts`
- Remove `dev:legacy`, `build:legacy`, `start` scripts from `frontend/package.json`
- Remove or rewrite `bundle-report.mjs` and `bundle-budget.mjs` for React Router output
- Update `clean-frontend-artifacts.mjs` to target `build/` instead of `.next/`
- Remove legacy scripts: `run-next-dev-with-guard.mjs`, `prune-bundled-audio.mjs`, `run-standalone-server.mjs`

### 4. Add TypeScript Type-Check and Lint to CI (HIGH)
Add a `typecheck-and-lint` job to `test.yml`:
```yaml
typecheck-lint:
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
    - uses: actions/setup-node@v4 with { node-version: 20, cache: 'npm' }
    - run: npm ci
    - run: npm run frontend -- typecheck
    - run: npm run frontend -- lint
```

### 5. Remove or Lazy-Load Firebase Dependency (HIGH)
Since Firebase Auth is deprecated in favor of Better-Auth:
- Remove `firebase` from `frontend/package.json` dependencies
- If any Firebase client code remains, use dynamic `import()` in server-only modules
- Ensure no Firebase code paths are triggered from client bundles
- Migrate remaining `getFirebaseAdminFirestore` calls to the new auth system

### 6. Add Bundle Visualizer and Fix Budget Scripts (MEDIUM)
- Add `vite-plugin-visualizer` to `vite.config.ts`:
  ```ts
  import { visualizer } from 'rollup-plugin-visualizer';
  // In plugins: visualizer({ filename: 'build/bundle-visualizer.html' })
  ```
- Rewrite `bundle-report.mjs` and `bundle-budget.mjs` to read from `build/client/` instead of `.next/static/`
- Add bundle budget check to CI pipeline
- Target: keep eager JS < 300 KB, eager CSS < 200 KB

### 7. Implement Environment Separation (MEDIUM)
- Create `wrangler.staging.jsonc` or use `[env.staging]` in wrangler.jsonc
- Use `wrangler secret put` with automation for prod secrets
- Create `.github/workflows/deploy.yml` with environment-specific jobs
- Use GitHub Environments for approval gates on production

### 8. Remove Duplicate Dependencies (MEDIUM)
- Remove Tailwind deps from root `package.json` (they're inherited from frontend workspace)
- Consolidate `jose` into one location
- Remove `@vitejs/plugin-react` from frontend dependencies if not needed for production builds (keep if used in vitest)
- Verify `tailwindcss-animate` compatibility with Tailwind v4

### 9. Add Secret Scanning to CI Pipeline (MEDIUM)
Add a CI job using `scan-staged-secrets.mjs`:
```yaml
secret-scan:
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4 with { fetch-depth: 0 }
    - run: node scripts/scan-staged-secrets.mjs
```
Also consider adding `trufflehog` or `gitleaks` as an additional layer.

### 10. Clean Up One-Time Migration Scripts (LOW)
The following scripts appear to be one-time migration/fix tools and should be removed or archived:
- `fix_admin_panel.js`, `fix_admin_panel2.cjs`, `fix_admin_panel3.cjs`
- `replace-phase2-state.mjs`, `remove-sidebar.mjs`
- `verify-single-frontend.mjs`
- `run-next-dev-with-guard.mjs`

Keep them in a branch or `scripts/archive/` if history is needed, but they add noise to the tooling directory.

---

## Score Breakdown

| Category | Weight | Score | Weighted |
|----------|--------|-------|----------|
| Build Configuration | 20% | 75 | 15.0 |
| Worker Infrastructure | 15% | 20 | 3.0 |
| CI/CD Pipeline | 20% | 25 | 5.0 |
| Environment Configuration | 15% | 70 | 10.5 |
| Dependency Management | 10% | 55 | 5.5 |
| Bundle Optimization | 10% | 60 | 6.0 |
| SSR & Rendering | 10% | 95 | 9.5 |
| **Total** | **100%** | — | **58/100** |

---
*End of Agent 3 — Infrastructure & Build Audit Report*
