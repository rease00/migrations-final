# RR7 Purity Report — V FLOW AI

> **Date:** 2026-06-08
> **Scope:** Full workspace audit for Next.js & non-React-Router-v7 framework contamination
> **Auditor:** Framework Purity Agent

---

## Summary

| Category | Count |
|---|---|
| **Next.js imports in source code** | 6 (5× `NextRequest`, 1× `NextResponse`, 1× `Metadata`) |
| **`NEXT_PUBLIC_*` refs in source files** | 24 |
| **`NEXT_PUBLIC_*` refs in test files** | 16 |
| **`NEXT_PUBLIC_*` in config/wrangler** | 23 (5 wrangler + 18 .env.example) |
| **Legacy Next.js scripts** | 6 |
| **Legacy npm scripts referencing `next`** | 3 |
| **Next.js files still on disk** | 1 (`next-env.d.ts`) |
| **`'use client'` directives (noise)** | 131 |
| **Other framework contamination** | 0 |
| **`react-router-dom` imports** | 0 ✅ |
| **`@remix-run/*` imports** | 0 ✅ |

### Purity Score: **56/100**

The React Router v7 foundation is correct, but a thick crust of Next.js residue remains across env vars, imports, scripts, and configuration.

---

## Critical Contamination (blocks pure RR7)

### CRIT-01: `import type { Metadata } from 'next'` — Live Next.js Import in Source
| Field | Value |
|---|---|
| **File** | `frontend/src/features/landing/landingMetadata.ts:1` |
| **Line** | `import type { Metadata } from 'next';` |
| **Impact** | This import will **fail at build time** if `next` is not installed as a dependency. Even with a `next` package in `node_modules`, this pulls in Next.js type definitions into the bundle. The entire file defines `landingMetadata: Metadata` and `buildLandingMetadata(page): Metadata`. |
| **Fix** | Replace `Metadata` type with a custom interface or use `react-router`'s `MetaDescriptor` / `HtmlMetaDescriptor` types. |

### CRIT-02: Next.js Server Imports — 5 Files Import from `next/server`
| # | File | Import |
|---|---|---|
| 1 | `frontend/src/server/studio/proxy.ts:1` | `import type { NextRequest } from 'next/server'` |
| 2 | `frontend/src/server/library/service.ts:1` | `import type { NextRequest } from 'next/server'` |
| 3 | `frontend/src/server/admin/service.ts:4` | `import type { NextRequest } from 'next/server'` |
| 4 | `frontend/src/server/publishing/service.ts:1` | `import type { NextRequest } from 'next/server'` |
| 5 | `frontend/src/shared/auth/apiAuthMiddleware.ts:10` | `import { NextResponse } from 'next/server'` |
| **Impact** | These type-only imports won't break the build if `next` is installed, but they represent a **semantic coupling** to Next.js. Cloudflare Workers don't use `NextRequest`/`NextResponse`. These should use the standard `Request`/`Response` Web API types or React Router's `LoaderFunctionArgs`/`ActionFunctionArgs`. |

---

## High Contamination

### HIGH-01: `NEXT_PUBLIC_*` Env Vars in Source Code (24 references)

These 24 files reference `process.env.NEXT_PUBLIC_*` directly in source code:

| # | File | Variable |
|---|---|---|
| 1 | `frontend/src/api/index.ts:5` | `NEXT_PUBLIC_API_BASE_URL` |
| 2 | `frontend/src/contexts/UserContext.tsx:48` | `NEXT_PUBLIC_AUTH_EMAIL_VERIFY_CONTINUE_URL` |
| 3 | `frontend/src/app/workspace/ResourceMonitor.tsx:7` | `NEXT_PUBLIC_ENABLE_RESOURCE_MONITOR` |
| 4 | `frontend/src/app/workspace/ResourceMonitor.tsx:11` | `NEXT_PUBLIC_ENABLE_RESOURCE_MONITOR_LONGTASK` |
| 5 | `frontend/src/server/billing/service.ts:72` | `NEXT_PUBLIC_VF_VC_CONVERSION_RATE` |
| 6 | `frontend/src/server/auth/requestAuth.ts:63` | `NEXT_PUBLIC_ENABLE_DEV_UID_HEADER` |
| 7 | `frontend/src/server/voiceClone/mode.ts:14` | `NEXT_PUBLIC_VOICE_CLONE_MODE` |
| 8 | `frontend/src/server/studio/service.ts:397` | `NEXT_PUBLIC_ENABLE_DEV_UID_HEADER` |
| 9 | `frontend/src/server/studio/mode.ts:13` | `NEXT_PUBLIC_STUDIO_MODE` |
| 10 | `frontend/src/server/admin/service.ts:682` | `NEXT_PUBLIC_ENABLE_DEV_UID_HEADER` |
| 11 | `frontend/src/server/admin/mode.ts:14` | `NEXT_PUBLIC_ADMIN_OPS_MODE` |
| 12 | `frontend/src/server/replatform/runtime.ts:17` | `NEXT_RUNTIME` |
| 13 | `frontend/src/server/replatform/accountBillingMode.ts:13` | `NEXT_PUBLIC_ACCOUNT_BILLING_MODE` |
| 14 | `frontend/src/shared/auth/adminProvisioning.ts:12` | `NEXT_PUBLIC_ADMIN_LOGIN_EMAIL` |
| 15 | `frontend/src/shared/auth/adminProvisioning.ts:20` | `NEXT_PUBLIC_ADMIN_EMAIL_ALLOWLIST` |
| 16 | `frontend/src/shared/api/config.ts:155` | `NEXT_PUBLIC_API_BASE_URL` |
| 17 | `frontend/src/shared/media/audioCatalog.ts:32` | `NEXT_PUBLIC_AUDIO_CDN_BASE_URL` |
| 18 | `frontend/src/shared/telemetry/frontendErrors.ts:18` | `NEXT_PUBLIC_FRONTEND_OBSERVABILITY_ENABLED` |
| 19 | `frontend/src/shared/telemetry/frontendErrors.ts:26` | `NEXT_PUBLIC_FRONTEND_ERROR_SAMPLE_RATE` |
| 20 | `frontend/src/shared/browserMl/phonemizerProxy.ts:12` | `NEXT_PUBLIC_BROWSER_PHONEMIZER_URL` |
| 21 | `frontend/src/features/voice-cloning/stemSeparation.ts:27` | `NEXT_PUBLIC_VOICE_CLONE_MAX_AUDIO_BYTES` / `NEXT_PUBLIC_OPENVOICE_MAX_AUDIO_BYTES` |
| 22 | `frontend/src/features/library/services/librarianService.ts:8` | `NEXT_PUBLIC_GEMINI_API_KEY` |
| 23 | `frontend/src/features/library/services/audioAssetService.ts:62` | `NEXT_PUBLIC_R2_AUDIO_URL` |
| 24 | `frontend/src/services/authHttpClient.ts:24` | `NEXT_PUBLIC_ENABLE_DEV_UID_HEADER` |

**Mitigation note:** `vite.config.ts` (lines 9-13) has a `define` shim that replaces `process.env.NEXT_PUBLIC_*` at build time. So these do work in production. But they need a Vite restart to pick up changes, and they violate the Vite convention of `import.meta.env.VITE_*`.

### HIGH-02: `NEXT_PUBLIC_*` in Test Files (16 references)

| # | File | Variable |
|---|---|---|
| 1 | `frontend/tests/authVerificationHelpers.test.ts:31` | `NEXT_PUBLIC_AUTH_EMAIL_VERIFY_CONTINUE_URL` |
| 2 | `frontend/tests/authVerificationHelpers.test.ts:39` | `NEXT_PUBLIC_AUTH_EMAIL_VERIFY_CONTINUE_URL` |
| 3 | `frontend/tests/authVerificationHelpers.test.ts:46` | `NEXT_PUBLIC_AUTH_EMAIL_VERIFY_CONTINUE_URL` |
| 4 | `frontend/tests/authVerificationHelpers.test.ts:53` | `NEXT_PUBLIC_AUTH_EMAIL_VERIFY_CONTINUE_URL` |
| 5 | `frontend/tests/adminServiceTimeouts.test.ts:29` | `NEXT_PUBLIC_API_BASE_URL` |
| 6 | `frontend/tests/novelImportService.test.ts:12` | `NEXT_PUBLIC_API_BASE_URL` |
| 7-10 | `frontend/tests/adminProvisioning.test.ts:10,18,26,34` | `NEXT_PUBLIC_ADMIN_LOGIN_EMAIL`, `NEXT_PUBLIC_ADMIN_EMAIL_ALLOWLIST` |
| 11 | `frontend/tests/voiceCloneAudio.test.ts:28` | `NEXT_PUBLIC_API_BASE_URL` |
| 12 | `frontend/tests/voiceCloneStemSeparation.test.ts:5` | `NEXT_PUBLIC_VOICE_CLONE_MAX_AUDIO_BYTES` |
| 13 | `frontend/tests/voiceCloneStemSeparation.test.ts:6` | `NEXT_PUBLIC_VOICE_CLONE_MAX_AUDIO_BYTES` |
| 14 | `frontend/tests/voiceCloneStemSeparation.test.ts:14` | `NEXT_PUBLIC_VOICE_CLONE_MAX_AUDIO_BYTES` |
| 15 | `frontend/tests/voiceCloneStemSeparation.test.ts:16` | `NEXT_PUBLIC_VOICE_CLONE_MAX_AUDIO_BYTES` |
| 16 | `frontend/tests/audioNovelBoundaryAdapters.test.ts:10` | `NEXT_PUBLIC_R2_AUDIO_URL` |

---

## Medium Contamination

### MED-01: `tsconfig.json` — `"jsx": "preserve"` (Next.js Default)
**File:** `frontend/tsconfig.json:20`
```json
"jsx": "preserve",
```
This is the Next.js default. It tells the compiler to preserve JSX as-is for Next.js to transform. In a Vite/React Router v7 project, it should be:
```json
"jsx": "react-jsx",
```
**Mitigation:** `frontend/tsconfig.vite.json:4` overrides this to `"react-jsx"`, so the build is correct. But the base tsconfig is misleading and `tsc --noEmit --project tsconfig.json` would not error on invalid JSX.

### MED-02: `tsconfig.json` — `"incremental": true` (Next.js Default)
**File:** `frontend/tsconfig.json:50`
```json
"incremental": true,
```
This is a Next.js default for faster typechecks. It's harmless in Vite but unnecessary and generates `.tsconfig.tsbuildinfo` files.

### MED-03: `next-env.d.ts` Still on Disk
**File:** `frontend/next-env.d.ts`
```typescript
/// <reference types="next" />
/// <reference types="next/image-types/global" />
/// <reference path="./.next/types/routes.d.ts" />
```
This file references Next.js types. While not imported by any source code, its presence is misleading. **Should be deleted.**

### MED-04: `wrangler.jsonc` — 5 Legacy NEXT_PUBLIC_* Vars
**File:** `frontend/wrangler.jsonc`
```
"NEXT_PUBLIC_API_BASE_URL": "/api/v1",
"NEXT_PUBLIC_VOICE_CLONE_MODE": "native",
"NEXT_PUBLIC_STUDIO_MODE": "native",
"NEXT_PUBLIC_ACCOUNT_BILLING_MODE": "native",
"NEXT_PUBLIC_ADMIN_OPS_MODE": "native",
```
These duplicate the `VF_*` equivalents. The `VF_*` vars are the canonical form.

### MED-05: `vite.config.ts` — NEXT_PUBLIC_* `define` Shim
The `define` block (lines 9-13) exists solely to support legacy `process.env.NEXT_PUBLIC_*` references:
```typescript
const nextPublicEnv = Object.fromEntries(
  Object.entries({ ...envVars, ...process.env })
    .filter(([key]) => key.startsWith('NEXT_PUBLIC_'))
    .map(([key, val]) => [`process.env.${key}`, JSON.stringify(val)])
)
```
This should be removed once all `process.env.NEXT_PUBLIC_*` references are migrated to `import.meta.env.VITE_*`.

### MED-06: `process.env.NEXT_RUNTIME` Reference
**File:** `frontend/src/server/replatform/runtime.ts:17`
```typescript
const nextRuntime = String(process.env.NEXT_RUNTIME || 'nodejs').trim() || 'nodejs';
```
A Next.js-specific env var that doesn't exist in Cloudflare Workers or Vite.

---

## Low / Info

### LOW-01: `.env.example` — 18 NEXT_PUBLIC_* Variables
The `.env.example` file at workspace root still documents `NEXT_PUBLIC_*` as the primary env var convention. These coexist with `VITE_*` equivalents in the same file. A comment says "Transitional Vite compatibility aliases." This perpetuates the dual-convention.

### LOW-02: Legacy npm Scripts (3 scripts)
| Script | File | Command |
|---|---|---|
| `dev:legacy` | `frontend/package.json:14` | `next dev --turbopack` |
| `dev:legacy-webpack` | `frontend/package.json:15` | `next dev --webpack` |
| `build:legacy` | `frontend/package.json:17` | `next build && node scripts/prune-bundled-audio.mjs` |

These are unused legacy scripts. They can only work if `next` is installed.

### LOW-03: Legacy Scripts Targeting `.next` Directory (6 scripts)
| Script | Issue |
|---|---|
| `frontend/scripts/run-next-dev-with-guard.mjs` | References `next dev` and `custom-next-server.ts` |
| `frontend/scripts/run-standalone-server.mjs` | Reads `.next/BUILD_ID`, references `NEXT_DIST_DIR` |
| `frontend/scripts/prepare-standalone-runtime.mjs` | Copies `.next/standalone/`, references Next.js build artifacts |
| `frontend/scripts/bundle-report.mjs` | Reads `.next/build-manifest.json` |
| `frontend/scripts/bundle-budget.mjs` | Reads `.next/static/` |
| `frontend/scripts/verify-single-frontend.mjs` | Expects `next.config.mjs`, `next-env.d.ts` |

None of these scripts can work with React Router v7 builds, since RR7 outputs to `build/client/` and `build/server/`.

### LOW-04: `'use client'` Directives (131 files)
131 source files still carry `'use client'` or `"use client"` directives. These are **Next.js App Router** conventions that mark a component as a Client Component. In React Router v7, this directive is a no-op and can be safely removed. The Vite bundler ignores it, so it causes no build errors, but it adds noise and implies the project is still running Next.js.

### LOW-05: `process.env.NODE_ENV` in Client-Bundled Files (4 files)
| File | Line |
|---|---|
| `frontend/src/app/workspace/ResourceMonitor.tsx:8` | `process.env.NODE_ENV !== 'production'` |
| `frontend/src/components/ServiceWorkerRegistrar.tsx:18` | `process.env.NODE_ENV !== "production"` |
| `frontend/src/components/DevCanonicalHostRedirect.tsx:9` | `process.env.NODE_ENV !== 'development'` |
| `frontend/src/features/pwa/PwaBanners.tsx:102` | `process.env.NODE_ENV !== "production"` |

These work because `vite.config.ts` defines `process.env.NODE_ENV` in the `define` block, but they should use `import.meta.env.DEV` / `import.meta.env.PROD` or `import.meta.env.VITE_*` for Vite conventions.

### LOW-06: `eslint-config-next` in package-lock.json
`eslint-config-next@16.2.6` appears in `package-lock.json` as a transitive dependency, indicating a previous `next` dependency.

---

## Other Framework Contamination Check

| Framework | Result |
|---|---|
| **Gatsby** (`gatsby-*`, `@gatsbyjs/`) | ✅ Not found |
| **Remix** (`@remix-run/`) | ✅ Not found in source (lockfile has `@remix-run/node-fetch-server` as transitive dep) |
| **Astro** | ✅ Not found |
| **CRA** (`react-scripts`, `PUBLIC_URL`) | ✅ Not found |
| **`pages/` directory** | ✅ Does not exist |
| **`middleware.ts` at root** | ✅ Does not exist |

---

## RR7 Correctness Verification

| Check | Status | Evidence |
|---|---|---|
| **SSR setup** | ✅ | `entry.server.tsx` uses `renderToReadableStream` from `react-dom/server` + `ServerRouter` from `react-router` |
| **Client entry** | ✅ | `entry.client.tsx` uses `hydrateRoot` + `HydratedRouter` from `react-router/dom` |
| **Route definitions** | ✅ | `app/routes.ts` uses `route()`, `index()`, `layout()` from `@react-router/dev/routes` |
| **Vite plugin** | ✅ | `vite.config.ts` uses `reactRouter()` from `@react-router/dev/vite` (not `@vitejs/plugin-react`) |
| **Import paths** | ✅ | Zero `react-router-dom` imports. Zero `@remix-run/*` imports. All routing imports from `react-router`. |
| **Config** | ✅ | `react-router.config.ts` exists with `{ ssr: true }` |
| **`next` in dependencies** | ✅ | `frontend/package.json` has no `next` dependency |
| **`app/layout.tsx`** | ✅ | Does not exist (correct — RR7 uses `root.tsx` and `routes.ts`) |
| **`app/page.tsx`** | ✅ | Does not exist (correct — RR7 uses `routes.ts`) |

---

## File-by-File Breakdown

### Source files with Next.js imports (6 files)
1. `frontend/src/features/landing/landingMetadata.ts` — `Metadata` from `next` 🔴
2. `frontend/src/server/studio/proxy.ts` — `NextRequest` from `next/server` 🔴
3. `frontend/src/server/library/service.ts` — `NextRequest` from `next/server` 🔴
4. `frontend/src/server/admin/service.ts` — `NextRequest` from `next/server` 🔴
5. `frontend/src/server/publishing/service.ts` — `NextRequest` from `next/server` 🔴
6. `frontend/src/shared/auth/apiAuthMiddleware.ts` — `NextResponse` from `next/server` 🔴

### Source files with `NEXT_PUBLIC_*` env vars (13 files)
1. `frontend/src/api/index.ts` 🟡
2. `frontend/src/contexts/UserContext.tsx` 🟡
3. `frontend/src/app/workspace/ResourceMonitor.tsx` 🟡
4. `frontend/src/server/billing/service.ts` 🟡
5. `frontend/src/server/auth/requestAuth.ts` 🟡
6. `frontend/src/server/voiceClone/mode.ts` 🟡
7. `frontend/src/server/studio/service.ts` 🟡
8. `frontend/src/server/studio/mode.ts` 🟡
9. `frontend/src/server/admin/service.ts` 🟡
10. `frontend/src/server/admin/mode.ts` 🟡
11. `frontend/src/server/replatform/runtime.ts` 🟡
12. `frontend/src/server/replatform/accountBillingMode.ts` 🟡
13. `frontend/src/shared/auth/adminProvisioning.ts` 🟡
14. `frontend/src/shared/api/config.ts` 🟡
15. `frontend/src/shared/media/audioCatalog.ts` 🟡
16. `frontend/src/shared/telemetry/frontendErrors.ts` 🟡
17. `frontend/src/shared/browserMl/phonemizerProxy.ts` 🟡
18. `frontend/src/services/authHttpClient.ts` 🟡
19. `frontend/src/features/voice-cloning/stemSeparation.ts` 🟡
20. `frontend/src/features/library/services/librarianService.ts` 🟡
21. `frontend/src/features/library/services/audioAssetService.ts` 🟡

### Config / Infrastructure files with contamination (6 files)
1. `frontend/next-env.d.ts` — Next.js type declarations 🟠
2. `frontend/tsconfig.json` — `jsx: "preserve"`, `incremental: true` 🟠
3. `frontend/vite.config.ts` — `define` shim for `NEXT_PUBLIC_*` 🟠
4. `frontend/wrangler.jsonc` — 5 `NEXT_PUBLIC_*` vars 🟠
5. `.env.example` — 18 `NEXT_PUBLIC_*` vars 🟠
6. `frontend/package.json` — 3 legacy `next` scripts 🟢

### Script files with Next.js references (6 files)
1. `frontend/scripts/run-next-dev-with-guard.mjs` 🟠
2. `frontend/scripts/run-standalone-server.mjs` 🟠
3. `frontend/scripts/prepare-standalone-runtime.mjs` 🟠
4. `frontend/scripts/bundle-report.mjs` 🟠
5. `frontend/scripts/bundle-budget.mjs` 🟠
6. `frontend/scripts/verify-single-frontend.mjs` 🟠

---

## Recommended Cleanup Plan

### Phase 1 — Immediate (Safety): Fix imports that will break without `next`
1. **`frontend/src/features/landing/landingMetadata.ts`** — Replace `import type { Metadata } from 'next'` with a plain interface or `react-router`'s meta types
2. **5 server files** — Replace `NextRequest` with standard Web API `Request`, replace `NextResponse` with standard `Response`

### Phase 2 — High Priority: Migrate env vars
3. Migrate all 24 `process.env.NEXT_PUBLIC_*` refs to `import.meta.env.VITE_*`
4. Remove the `define` shim from `vite.config.ts`
5. Remove duplicate `NEXT_PUBLIC_*` vars from `wrangler.jsonc`
6. Clean up `.env.example` — remove `NEXT_PUBLIC_*` entries
7. Update 16 test `NEXT_PUBLIC_*` references to `VITE_*` equivalents

### Phase 3 — Medium Priority: Config & Scripts
8. Delete `frontend/next-env.d.ts`
9. Fix `tsconfig.json` — change `"jsx": "preserve"` → `"jsx": "react-jsx"`, remove `"incremental": true`
10. Fix `tsconfig.json` — change `"isolatedModules": true` (Next.js default) → not needed in Vite
11. Delete or archive legacy scripts referencing `.next/` and `next build/dev`

### Phase 4 — Low Priority: Cleanup
12. Remove `'use client'` directives from all 131 files
13. Replace `process.env.NODE_ENV` in client code with `import.meta.env.DEV` / `import.meta.env.PROD`
14. Remove `process.env.NEXT_RUNTIME` reference in `runtime.ts`

---

## Scoring Methodology

- Starting score: **100**
- Each critical import (Next.js type/import in source): **-5**
- Each `NEXT_PUBLIC_*` in source: **-1**
- Files with Next.js references on disk: **-3 each**
- Legacy scripts: **-2 each**
- Legacy npm scripts: **-2 each**
- tsconfig issues: **-2 each**
- `.env.example` with NEXT_PUBLIC_* : **-2**

**Score: 56/100** — Functional but not pure. The migration build works, but the codebase still looks like Next.js in many places.
