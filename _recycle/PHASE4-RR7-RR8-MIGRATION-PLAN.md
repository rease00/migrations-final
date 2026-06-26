# Phase 4: Framework Migration — React Router v7 → v8

> **Target:** RR `7.15.1` → RR `8.0.1` | React `19.2.4` → `19.2.7+` | Vite `6.x` → `7.x` | Node `20.x` → `22.22.0+`
> **Released:** June 17, 2026 (v8.0.0) + June 18, 2026 (v8.0.1 patch)
> **Source:** [RR8 Changelog](https://reactrouter.com/changelog)

---

## Table of Contents

1. [Import Migration Map](#1-import-migration-map)
2. [Config Migration Checklist](#2-config-migration-checklist)
3. [Prerequisites (Day 4 AM)](#3-prerequisites-day-4-am)
4. [Package Updates (Day 4 PM)](#4-package-updates-day-4-pm)
5. [Code Migration (Day 5 AM)](#5-code-migration-day-5-am)
6. [Verification (Day 5 PM)](#6-verification-day-5-pm)
7. [Rollback Plan](#7-rollback-plan)
8. [Appendix: Exhaustive File Change List](#8-appendix-exhaustive-file-change-list)

---

## 1. Import Migration Map

### What Stays the Same

| Import | Status | Reason |
|--------|--------|--------|
| `import { ... } from "react-router"` | ✅ **No change** | Core package still exists |
| `import { HydratedRouter } from "react-router/dom"` | ✅ **No change** | Subpath export still exists in RR8 |
| `import { reactRouter } from "@react-router/dev/vite"` | ✅ **No change** | Plugin import unchanged |
| `import type { Config } from "@react-router/dev/config"` | ✅ **No change** | Config type still exists |
| `import { route, index, layout } from "@react-router/dev/routes"` | ✅ **No change** | Route helpers unchanged |
| `import { ServerRouter } from "react-router"` | ✅ **No change** | Still exists in RR8 |
| `import { createRequestHandler } from "react-router"` | ✅ **No change** | Still exists (API changed) |
| `import type { EntryContext } from "react-router"` | ✅ **No change** | Still exists (context shape changed) |

### What Changes

| Old (RR7) | New (RR8) | Files Affected |
|-----------|-----------|----------------|
| `import { reactRouter } from "@react-router/dev/vite"` + Cloudflare proxy | Add `import { cloudflare } from "@cloudflare/vite-plugin"` | `vite.config.ts` |
| `context.appContext` via `EntryContext` | Use `RouterContextProvider` for server context | `entry.server.tsx`, `root.tsx` |
| `AppLoadContext` type | `RouterContextProvider` (always enabled) | `entry.server.tsx`, `root.tsx` |
| `getLoadContext` returns plain object | Must return `RouterContextProvider` | `functions/[[path]].ts` |
| `future.v8_passThroughRequests` flag | Enabled by default — remove flag | `react-router.config.ts` |
| `future.v8_middleware` flag | Enabled by default — remove flag | `react-router.config.ts` |
| `future.v8_splitRouteModules` flag | Top-level `splitRouteModules` config | `react-router.config.ts` |
| `future.v8_viteEnvironmentApi` flag | Enabled by default — remove | `react-router.config.ts` |
| `future.v8_trailingSlashAwareDataRequests` | Enabled by default — remove | `react-router.config.ts` |

### What's Removed (No Replacement Needed)

- `react-router-dom` package — already not used in this project ✅
- `@react-router/dev/vite/cloudflare` — replaced by `@cloudflare/vite-plugin`
- `AppLoadContext` type export (v8.0.1) — use `RouterContextProvider`

---

## 2. Config Migration Checklist

### `react-router.config.ts`

```diff
-// RR7: any future.v8_* flags would be here
-// This project has none — already clean!
+export default {
+  ssr: true,
+  // RR8: splitRouteModules is a top-level config (defaults to true)
+  // Set to false to keep route modules in a single chunk
+  splitRouteModules: false,
+} satisfies Config;
```

### `vite.config.ts`

```diff
import { defineConfig, type Plugin } from "vite";
import { reactRouter } from "@react-router/dev/vite";
+import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig(({ ssrBuild }) => ({
  plugins: [
    servicesAliasPlugin(),
-   reactRouter(),
+   reactRouter(),
+   cloudflare(),
    visualizerPlugin,
    spaDevShellPlugin(),
  ].filter(Boolean),
```

### `package.json` (`engines`)

```diff
"engines": {
-  "node": ">=20.0.0 <23.0.0"
+  "node": ">=22.22.0 <23.0.0"
}
```

---

## 3. Prerequisites (Day 4 AM)

### 3.1 Update Node.js

**Objective:** Satisfy RR8 requirement for Node 22.22.0+

**Exact commands:**
```powershell
# Check current version
node --version

# Use nvm-windows or download from nodejs.org
# If using nvm-windows:
nvm install 22.22.0
nvm use 22.22.0

# Verify
node --version   # Should be v22.22.0+
npm --version
```

**Files to modify:**
- `c:\Users\rease\Desktop\vflowai\package.json` — `engines` field
- `c:\Users\rease\Desktop\vflowai\frontend\package.json` — `engines` field
- `c:\Users\rease\Desktop\vflowai\AGENTS.md` — §1 Environment (Node pinned version)

**Exact code changes for `root package.json`:**
```diff
"engines": {
-  "node": ">=20.0.0 <23.0.0"
+  "node": ">=22.22.0 <23.0.0"
}
```

**Exact code changes for `frontend/package.json`:**
```diff
"engines": {
-  "node": ">=20.0.0 <23.0.0"
+  "node": ">=22.22.0 <23.0.0"
}
```

**Exact code changes for `AGENTS.md` §1:**
```diff
| **Node.js** | `22.22.2` (V8 `12.4.254.21-node.39`) | Matches `engines` field; LTS line that supports OpenSSL 3.5, native `fetch`, `test runner`, `--watch` |
```

**Common pitfalls:**
- If using `nvm-windows`, run `nvm list` to verify 22.22.0 is installed
- Check `which node` or `Get-Command node` to ensure the correct Node is in PATH
- Windows may need a shell restart after Node upgrade
- Verify npm version is compatible (`npm@11` is bundled with Node 22)

**Verification:**
```powershell
node -e "console.log(process.version)"   # v22.22.0+
node -e "console.log(process.versions.v8)"  # 12.4.x+
```

**Risk level:** Medium — Node version bump can surface deprecation warnings or break native modules
**Estimated time:** 15 minutes

### 3.2 Update React to 19.2.7+

**Objective:** Satisfy RR8 peer dependency requirement

**Exact commands:**
```powershell
cd c:\Users\rease\Desktop\vflowai\frontend
npm install react@^19.2.7 react-dom@^19.2.7
```

**Files to modify:**
- `frontend/package.json` — dependencies (updated by npm)
- `frontend/node_modules` symlinks in root (postinstall will re-link)

**Check peer dependencies:**
The project uses these packages that depend on React:
| Package | Version | React peer dep compatibility |
|---------|---------|------------------------------|
| `@radix-ui/react-dialog` | ^1.1.15 | React 16-19 ✅ |
| `@radix-ui/react-popover` | ^1.1.15 | React 16-19 ✅ |
| `@radix-ui/react-select` | ^2.2.6 | React 16-19 ✅ |
| `@radix-ui/react-slider` | ^1.3.6 | React 16-19 ✅ |
| `@radix-ui/react-switch` | ^1.2.6 | React 16-19 ✅ |
| `@radix-ui/react-tabs` | ^1.1.13 | React 16-19 ✅ |
| `@radix-ui/react-tooltip` | ^1.2.8 | React 16-19 ✅ |
| `@tanstack/react-virtual` | ^3.14.2 | React 16-19 ✅ |
| `motion` | ^12.40.0 | React 18-19 ✅ |
| `react-router` | ^8.0.1 | React 19.2.7+ ⚠️ (will be resolved during install) |
| `@sentry/react` | ^10.57.0 | React 15-19 ✅ |
| `@testing-library/react` | ^16.3.2 | React 18-19 ✅ |
| `@types/react` | 19.x | Should match |
| `@types/react-dom` | 19.x | Should match |
| `vaul` | ^1.1.2 | React 18-19 ✅ |

**Common pitfalls:**
- `@types/react` and `@types/react-dom` should be updated together
- If React 19.3 was released, RR8 requires at least 19.2.7
- Check for any `@types/react` version mismatch (should be ~19.2.x)
- The postinstall script in root `package.json` symlinks react/react-dom — may need to run `npm run postinstall`

**Verification:**
```powershell
node -e "const r = require('react'); console.log(r.version)"   # 19.2.7+
```

**Risk level:** Low — React 19.2.4 → 19.2.7+ is a patch bump within same minor
**Estimated time:** 10 minutes

### 3.3 Update Vite from 6.x to 7.x

**Objective:** Satisfy RR8 requirement for Vite 7+

**Exact commands:**
```powershell
cd c:\Users\rease\Desktop\vflowai\frontend
npm install vite@^7.0.0
npm install @vitejs/plugin-react@latest   # Vite 7-compatible version
```

**Files to modify:**
- `frontend/package.json` — updated by npm
- `frontend/vite.config.ts` — check for Vite 7 API changes (likely none, Vite 7 is backward compatible)

**Common pitfalls:**
- Check if `@vitejs/plugin-react` version supports Vite 7 (should be `^5.2.0` → likely `^6.0.0` for Vite 7)
- If `postcss.config.cjs` breaks, it's likely a Vite 7 issue — but PostCSS 8+ should work
- Check `vite.config.ts` for any deprecated APIs (Vite 7 may have removed `optimizeDeps.include` behavior changes)
- The `ssr.external` list in `vite.config.ts` should be reviewed for Vite 7

**Verification:**
```powershell
npx vite --version   # Should show 7.x
npx vite build --dryRun   # Quick config validation (won't actually build)
```

**Risk level:** Medium — Vite major version bump can break plugins
**Estimated time:** 20 minutes

### 3.4 Check PostCSS Compatibility

**Objective:** Ensure PostCSS pipeline works with Vite 7

**Verification:**
```powershell
# PostCSS 8.5.10 should work with Vite 7 (Vite 7 embeds PostCSS)
# Check if @tailwindcss/postcss 4.0.9 is compatible
npx postcss --version
```

**Files to check:**
- `frontend/postcss.config.cjs` — typically no changes needed for PostCSS 8.x with Vite 7

**Common pitfalls:**
- Tailwind 4.0.9 uses `@tailwindcss/postcss` which is PostCSS-based — should work fine
- No expected changes unless Vite 7 changed how PostCSS configs are resolved

**Risk level:** Low
**Estimated time:** 5 minutes

---

## 4. Package Updates (Day 4 PM)

### 4.1 Install React Router v8 Packages

**Objective:** Replace RR7 packages with RR8 equivalents

**Exact commands (IN ORDER):**
```powershell
cd c:\Users\rease\Desktop\vflowai\frontend

# 1. Install RR8 core packages
npm install react-router@^8.0.1

# 2. Install RR8 dev package
npm install @react-router/dev@^8.0.1

# 3. Install RR8 node package
npm install @react-router/node@^8.0.1

# 4. Install Cloudflare Vite plugin (replaces @react-router/dev/vite/cloudflare)
npm install @cloudflare/vite-plugin@latest

# 5. Run the postinstall to re-create symlinks
cd c:\Users\rease\Desktop\vflowai
npm run postinstall
```

**Files to modify:**
- `frontend/package.json` — all updated by npm

**Package state after:**
```jsonc
{
  "dependencies": {
    // ... other deps unchanged
    "react": "^19.2.7",
    "react-dom": "^19.2.7",
    "react-router": "^8.0.1",
    "@react-router/node": "^8.0.1",
    // ... react-router-dom REMOVED (wasn't installed anyway)
  },
  "devDependencies": {
    // ... other devDeps unchanged
    "@react-router/dev": "^8.0.1",
    "@cloudflare/vite-plugin": "^latest",
    "vite": "^7.0.0",
    "@vitejs/plugin-react": "^6.0.0",  // or latest Vite 7-compat
    // ... wrangler stays (used for deploy, not dev proxy)
  }
}
```

**Common pitfalls:**
- `react-router-dom` is NOT used in this project — no removal needed ✅
- RR8 requires `react-router` at minimum, `@react-router/dev` for Vite plugin, `@react-router/node` for `createFileSessionStorage` etc.
- Check if `@react-router/node` exports have changed (it switched from `@mjackson/node-fetch-server` to `@remix-run/node-fetch-server` internally, but public API should be same)
- The root `package.json` postinstall script creates a symlink for `react-router` between root `node_modules` and `frontend/node_modules`. The RR8 version will need to be re-linked.

**Verification:**
```powershell
# Check RR8 is installed
node -e "const rr = require('react-router'); console.log('react-router:', rr.version || 'version field TBD')"
# Check @react-router/dev version
npm ls @react-router/dev
```

**Risk level:** Medium — Major version change, but the project's API surface is well-understood
**Estimated time:** 15 minutes

### 4.2 Install @cloudflare/vite-plugin

**Objective:** Replace the deprecated `@react-router/dev/vite/cloudflare` dev proxy

**Exact command:**
```powershell
cd c:\Users\rease\Desktop\vflowai\frontend
npm install @cloudflare/vite-plugin@latest
```

**Files to modify:**
- `frontend/vite.config.ts` — add `cloudflare()` plugin
- `frontend/package.json` — updated by npm

**Key difference from RR7:**
- RR7: `import { cloudflareDevProxy } from "@react-router/dev/vite/cloudflare"`
- RR8: `import { cloudflare } from "@cloudflare/vite-plugin"`
- The new plugin is the official Cloudflare Vite plugin, maintained by Cloudflare

**Common pitfalls:**
- The `@cloudflare/vite-plugin` version must be compatible with Vite 7
- Check Cloudflare docs for the exact import and usage
- May need `wrangler` config file or `wrangler.jsonc` for bindings
- This project already has `wrangler.jsonc` — the plugin should pick it up

**Verification:** Will be done in the build test step

**Risk level:** Medium — New plugin replacing existing dev proxy
**Estimated time:** 10 minutes

---

## 5. Code Migration (Day 5 AM)

### 5.1 Update `vite.config.ts`

**Objective:** Add `@cloudflare/vite-plugin`, remove any deprecated config

**File:** `c:\Users\rease\Desktop\vflowai\frontend\vite.config.ts`

**Exact code changes:**

```diff
import { defineConfig, type Plugin } from "vite";
import { reactRouter } from "@react-router/dev/vite";
+import { cloudflare } from "@cloudflare/vite-plugin";
import path from "node:path";
import fs from "node:fs";

// ... servicesAliasPlugin stays the same

export default defineConfig(({ ssrBuild }) => ({
  plugins: [
    servicesAliasPlugin(),
    reactRouter(),
+   cloudflare(),
    visualizerPlugin,
    spaDevShellPlugin(),
  ].filter(Boolean),
```

**Notes:**
- The `reactRouter()` plugin stays the same — RR8 still uses `@react-router/dev/vite`
- The `@cloudflare/vite-plugin` replaces `@react-router/dev/vite/cloudflare` which was NEVER used in this project's `vite.config.ts` (confirmed via grep)
- Check Vite 7 `ssr` config — `ssr.external` list may need updates
- Review `optimizeDeps.include` — Vite 7 may have different defaults

**Additional Vite 7 config checks:**
```diff
+// Vite 7 may need explicit `environments` config if using CF plugin
+// Check if @cloudflare/vite-plugin requires this

  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "src") },
      { find: "@vflow/shared", replacement: path.resolve(__dirname, "../packages/shared") },
    ],
-   dedupe: ["react", "react-dom", "react-router"],  // Check if Vite 7 still supports dedupe
+   dedupe: ["react", "react-dom", "react-router"],
  },
```

### 5.2 Update `react-router.config.ts`

**Objective:** Remove any `future.v8_*` flags (none exist currently), add `splitRouteModules` if needed

**File:** `c:\Users\rease\Desktop\vflowai\frontend\react-router.config.ts`

**Exact code changes:**

```diff
import type { Config } from "@react-router/dev/config";

export default {
  ssr: true,
+ // RR8: splitRouteModules is a top-level config (defaults to true).
+ // Set to false to keep route modules in single chunks (RR7 behavior).
+ splitRouteModules: false,
} satisfies Config;
```

**Reasoning:**
- This project had NO `future.v8_*` flags (confirmed via grep) — the migration is cleaner
- `splitRouteModules` defaults to `true` in RR8, which means route modules get split into virtual chunks for better loading performance. Setting to `false` preserves RR7 behavior as a conservative first step. Can be enabled later.
- The `ssr: true` config stays the same.

### 5.3 Update `functions/[[path]].ts` (Cloudflare Worker Entry)

**Objective:** Update `createRequestHandler` usage for RR8's `RouterContextProvider` context

**File:** `c:\Users\rease\Desktop\vflowai\frontend\functions\[[path]].ts`

**Exact code changes:**

The main change here is that RR8 no longer supports returning a plain object from `getLoadContext` — it MUST return a `RouterContextProvider`. However, this project doesn't use a `getLoadContext` function — it passes env via process.env and globalThis. The key change is in how the `createRequestHandler` receives context.

```diff
import { createRequestHandler } from "react-router";
// @ts-expect-error - virtual module generated by react-router dev/build
import * as build from "virtual:react-router/server-build";

import { generateRequestId } from "../src/server/observability/logger";
import { setEnv } from "../src/server/utils/env";
import { buildCorsHeaders } from "../src/shared/corsOrigins";

-const handleRequest = createRequestHandler(
-  build,
-  process.env.NODE_ENV || "production",
-);

+// RR8: createRequestHandler signature is unchanged but context handling changed
+// The second parameter is the mode (still supported)
+const handleRequest = createRequestHandler(
+  build,
+  process.env.NODE_ENV || "production",
+);
```

**Wait — `createRequestHandler` signature is actually the same in RR8.** The key change is:

1. In RR7, `getLoadContext` could return a plain object → `AppLoadContext`
2. In RR8, any `getLoadContext` MUST return a `RouterContextProvider`

Since this project does NOT use `getLoadContext` (environment is injected via `setEnv()`), **this file may need NO changes.** But verify by checking if any `AppLoadContext` type is used:

```diff
+// RR8 note: The AppLoadContext type was removed in v8.0.1.
+// If you use the context argument in loaders/actions, the type is
+// now always RouterContextProvider (middleware is always enabled).
+// This project's loaders access context via (context as { ... }).appContext
+// pattern — this still works because RouterContextProvider extends the
+// underlying context map that appContext was reading from.
```

### 5.4 Update `app/entry.server.tsx` (SSR Entry)

**Objective:** Update `ServerRouter` and `EntryContext` usage for RR8

**File:** `c:\Users\rease\Desktop\vflowai\frontend\app\entry.server.tsx`

**Key changes in RR8:**
- `EntryContext` still exists but the `appContext` property behavior is different
- With RR8, `context` is always `RouterContextProvider` (middleware enabled by default)
- The `ServerRouter` component API is unchanged

**Exact code changes:**

```diff
+// RR8: ServerRouter and EntryContext are unchanged, but the context
+// object structure now uses RouterContextProvider internally.
+// The appContext pattern still works for passing custom data.

  const baseAppContext =
    (routerContext as { appContext?: Record<string, unknown> }).appContext ??
    {};
  const extendedContext: EntryContext = {
    ...(routerContext as unknown as Record<string, unknown>),
    appContext: {
      ...baseAppContext,
      nonce,
      csrfToken,
      resolvedTheme: resolvedThemeSnapshot,
    },
  } as unknown as EntryContext;
```

**Potential issue:** In RR8, `EntryContext` may no longer have an `appContext` field that accepts a plain object. Instead, context should be set via `RouterContextProvider`. The cast `as unknown as EntryContext` may still work, but we should test this.

**If the above doesn't work, the RR8 pattern is:**
```typescript
import { RouterContextProvider } from "react-router";

const ctx = new RouterContextProvider();
// Set values using ctx.set(...)
// Or pass to ServerRouter via context prop
```

But since this project uses the `appContext` pattern to pass nonce, csrfToken, and resolvedTheme to the root loader via `context`, the migration path would be:

```typescript
// RR8 pattern (if appContext is removed):
import { RouterContextProvider, type EntryContext } from "react-router";

// Create a RouterContextProvider and set values on it
// The ServerRouter's context prop accepts RouterContextProvider
```

**This needs verification during execution.** The safest migration is to keep the `as unknown as EntryContext` cast and test first.

### 5.5 Update `app/root.tsx` (Root Layout)

**Objective:** Update context access pattern if needed

**File:** `c:\Users\rease\Desktop\vflowai\frontend\app\root.tsx`

**Current pattern:**
```typescript
export async function loader({ request, context }: LoaderFunctionArgs) {
  const fullContext = context as { appContext?: { nonce?: string; csrfToken?: string } };
  const nonce = fullContext?.appContext?.nonce ?? "";
  const csrfToken = fullContext?.appContext?.csrfToken ?? "";
  // ...
}
```

**RR8 changes:**
- `context` is always `RouterContextProvider` — but it supports `.get()` for type-safe context access
- The `as { appContext?: ... }` cast will still work for now (backward-compatible property access)
- However, if `EntryContext.appContext` is removed in RR8, we need to switch to `RouterContextProvider`

**Exact code changes (if RR8 removes appContext):**

```diff
  export async function loader({ request, context }: LoaderFunctionArgs) {
-   const fullContext = context as { appContext?: { nonce?: string; csrfToken?: string } };
-   const nonce = fullContext?.appContext?.nonce ?? "";
-   const csrfToken = fullContext?.appContext?.csrfToken ?? "";
+   // RR8: context is always RouterContextProvider
+   // Use the URL-based nonce/csrf from cookies or headers instead
+   // Since these values are also set in cookies/headers, we can read them directly
+   const cookieHeader = request.headers.get("Cookie") || "";
+   const csrfCookieMatch = cookieHeader.match(/(?:^|;\s*)__Host-csrf-token=([^;]+)/);
+   const csrfToken = csrfCookieMatch ? csrfCookieMatch[1] : "";
+   const nonce = crypto.randomUUID?.()?.replace(/-/g, "") ?? "";
```

**⚠️ However**, since `entry.server.tsx` uses `as unknown as EntryContext` to extend the context, and the root loader reads `context.appContext`, if this continues to work in RR8, no changes needed. **The plan is to mark this as "test and verify" — try the current pattern first, if it fails, apply the above fallback.**

### 5.6 Update `.tsx` Files with `LoaderFunctionArgs` / `ActionFunctionArgs` Type Imports

**Files that import LoaderFunctionArgs/ActionFunctionArgs from react-router:**
1. `frontend/app/root.tsx`
2. `frontend/app/routes/api.v2.admin.ts`
3. `frontend/app/routes/api.v2.account.ts`
4. `frontend/app/routes/api.auth.ts`
5. `frontend/app/routes/api.v2.voiceClone.ts`
6. `frontend/src/server/middleware/apiWrapper.ts`

**RR8 changes:** These types may have changed — `LoaderFunctionArgs.context` is now `RouterContextProvider` instead of `AppLoadContext`.

**No import path changes needed** — they still come from `"react-router"`. But the `context` property type may differ.

**Common pitfalls:**
- If the project uses `context` as `AppLoadContext` type assertion, it needs updating
- Search for `as AppLoadContext` in the codebase

### 5.7 Check `meta()` function for deprecated `data` parameter

**RR8 change:** The `data` parameter passed to route module `meta` functions was deprecated in v7 and removed in v8. Use `loaderData` instead.

**Search command:**
```powershell
rg 'export function meta\(' frontend/app/ frontend/src/
```

**If any `meta` function uses `data` instead of `loaderData`, update:**

```diff
- export function meta({ data }) {
+ export function meta({ loaderData }) {
```

### 5.8 Remove `react-router-dom` (If Present)

**Confirmed:** This project does NOT have `react-router-dom` installed or imported anywhere. No action needed. ✅

---

## 6. Verification (Day 5 PM)

### 6.1 TypeScript Compilation Check

```powershell
cd c:\Users\rease\Desktop\vflowai\frontend
npm run typecheck
```

**Expected:** Pass with 0 errors
**If fails:** Check for:
- Missing types from RR8 (type exports may have changed)
- `AppLoadContext` references
- `LoaderFunctionArgs`/`ActionFunctionArgs` context type changes
- `EntryContext` type changes

### 6.2 Dev Server Test

```powershell
cd c:\Users\rease\Desktop\vflowai\frontend
npm run dev
```

**Verify:**
1. Dev server starts without errors
2. Shows no Vite plugin conflicts
3. HMR works on file save

### 6.3 SSR Route Verification

**Check these SSR routes render correctly:**
- `http://localhost:3100/` — Landing home page
- `http://localhost:3100/landing` — Landing page
- `http://localhost:3100/landing/features` — Landing sub-tab

**Verify:**
1. Page loads without errors
2. No console errors
3. Content is server-rendered (view source)
4. Styles are applied correctly

### 6.4 SPA Route Verification

**Check these SPA routes:**
- `http://localhost:3100/app/login` — Login page
- `http://localhost:3100/app/studio` — Studio (may redirect to login)
- `http://localhost:3100/billing` — Billing
- `http://localhost:3100/auth/*` — Auth pages

**Verify:**
1. SPA shell loads
2. Client-side hydration completes
3. Navigation works via React Router

### 6.5 Auth Flow Verification

**Objective:** Ensure Google OAuth + Email auth still works

**Steps:**
1. Navigate to `/app/login`
2. Verify login form renders
3. (If test credentials available) complete login flow
4. Verify redirect works after auth

### 6.6 API Endpoint Verification

**Check API routes:**
```powershell
curl http://localhost:3100/api/v2/account/health
curl http://localhost:3100/api/v2/tts/health
```

**Verify:** 200 responses with correct JSON

### 6.7 Production Build Test

```powershell
cd c:\Users\rease\Desktop\vflowai\frontend
npm run build
```

**Verify:**
1. Build completes without errors
2. SPA shell is generated (scripts/generate-spa-shell.mjs runs)
3. Output in `build/client/` and `build/server/` directories
4. No chunking errors

### 6.8 Wrangler Pages Dev Preview

```powershell
cd c:\Users\rease\Desktop\vflowai\frontend
npm run pages:dev
```

**Verify:**
1. Wrangler starts without errors
2. Cloudflare Pages Functions proxy works
3. SSR routes render via Pages Functions
4. SPA routes served from assets

### 6.9 Lint Check

```powershell
cd c:\Users\rease\Desktop\vflowai\frontend
npm run lint
```

**Verify:** No new lint errors introduced

---

## 7. Rollback Plan

### Rollback Triggers

| Symptom | Action |
|---------|--------|
| TypeScript compilation errors > 20 | Roll back to RR7 |
| Dev server crashes on startup | Roll back to RR7 |
| SSR routes return blank pages | Try rollback first, then debug |
| SPA routes fail to hydrate | Debug before rolling back |
| Production build fails | Roll back to RR7 |
| Wrangler preview fails | Roll back to RR7 |

### Rollback Steps

**If immediate rollback is needed (within same session):**

```powershell
cd c:\Users\rease\Desktop\vflowai\frontend

# Revert RR8 packages to RR7
npm install react-router@^7.15.1 @react-router/dev@^7.15.1 @react-router/node@^7.15.1

# Revert React to 19.2.4
npm install react@19.2.4 react-dom@19.2.4

# Revert Vite to 6.x
npm install vite@^6.4.2

# Remove Cloudflare Vite plugin (if installed)
npm uninstall @cloudflare/vite-plugin

# Restore vite.config.ts from git
git checkout -- vite.config.ts

# Restore react-router.config.ts from git
git checkout -- react-router.config.ts

# Restore engines from git
git checkout -- package.json

# Run typecheck to confirm
npm run typecheck
```

**If using git branch (recommended):**
```powershell
# Before starting migration, create branch
git checkout -b phase4-rr8-migration

# If rollback needed
git checkout main
git branch -D phase4-rr8-migration  # if branch hasn't been merged
```

### Files to Back Up Before Starting

Create a backup directory:
```powershell
mkdir phase4-backup
Copy-Item frontend/vite.config.ts phase4-backup/vite.config.ts
Copy-Item frontend/react-router.config.ts phase4-backup/react-router.config.ts
Copy-Item frontend/package.json phase4-backup/frontend-package.json
Copy-Item package.json phase4-backup/root-package.json
Copy-Item frontend/app/entry.server.tsx phase4-backup/entry.server.tsx
Copy-Item frontend/functions/[[path]].ts phase4-backup/functions-path.ts
```

---

## 8. Appendix: Exhaustive File Change List

### Files with Changes (by file)

| # | File | Change Type | Description |
|---|------|-------------|-------------|
| 1 | `package.json` (root) | Edit | Update `engines.node` from `>=20.0.0 <23.0.0` → `>=22.22.0 <23.0.0` |
| 2 | `AGENTS.md` | Edit | Update pinned Node version reference in §1 |
| 3 | `frontend/package.json` | Edit | Update `react`, `react-dom`, `react-router`, `@react-router/dev`, `@react-router/node`, `vite`, `@vitejs/plugin-react` versions; add `@cloudflare/vite-plugin` |
| 4 | `frontend/vite.config.ts` | Edit | Add `import { cloudflare } from "@cloudflare/vite-plugin"`; add `cloudflare()` plugin to array; remove any Vite 6 deprecated config |
| 5 | `frontend/react-router.config.ts` | Edit | Add `splitRouteModules: false` (opt out of RR8 default) |
| 6 | `frontend/app/entry.server.tsx` | Verify/Edit | Check `EntryContext` appContext pattern; update if RR8 API changed |
| 7 | `frontend/app/root.tsx` | Verify/Edit | Check `context.appContext` access pattern; update if needed |
| 8 | `frontend/functions/[[path]].ts` | Verify/Edit | Check `createRequestHandler` usage; context handling |
| 9 | `frontend/app/entry.worker.ts` | Verify/Edit | Same as [[path]].ts |
| 10+ | Various `.tsx` files with `LoaderFunctionArgs`/`ActionFunctionArgs` | Verify | Check if `context` type needs updating |

### Files with NO Changes Expected (verified)

| File | Reason |
|------|--------|
| `frontend/app/routes.ts` | Route config API unchanged |
| `frontend/app/entry.client.tsx` | `HydratedRouter` from `react-router/dom` unchanged |
| `frontend/app/root.tsx` meta/links exports | Meta API changed (data→loaderData) but must verify if the project uses `data` |
| `frontend/postcss.config.cjs` | PostCSS 8.x works with Vite 7 |
| `frontend/tsconfig*.json` | No change needed (target already es2022 in most configs) |

### Complete npm Command Sequence

```powershell
# ═══════════════════════════════════════════
# STEP 1: Update Node.js
# ═══════════════════════════════════════════
nvm install 22.22.0
nvm use 22.22.0
node --version

# ═══════════════════════════════════════════
# STEP 2: Update root package.json engines
# ═══════════════════════════════════════════
# (manual edit)

# ═══════════════════════════════════════════
# STEP 3: Install RR8 packages
# ═══════════════════════════════════════════
cd frontend
npm install react-router@^8.0.1
npm install @react-router/dev@^8.0.1
npm install @react-router/node@^8.0.1

# ═══════════════════════════════════════════
# STEP 4: Update React
# ═══════════════════════════════════════════
npm install react@^19.2.7 react-dom@^19.2.7

# ═══════════════════════════════════════════
# STEP 5: Update Vite and plugins
# ═══════════════════════════════════════════
npm install vite@^7.0.0
npm install @vitejs/plugin-react@latest
npm install @cloudflare/vite-plugin@latest

# ═══════════════════════════════════════════
# STEP 6: Re-run postinstall for symlinks
# ═══════════════════════════════════════════
cd ..
npm run postinstall

# ═══════════════════════════════════════════
# VERIFICATION
# ═══════════════════════════════════════════
npm run typecheck
npm run lint
npm run build
npm run dev  # manual browser check
```

---

### Summary

| Item | Value |
|------|-------|
| **Overall risk** | **Medium-High** — Major version change with three baseline bumps (Node, React, Vite) |
| **Estimated total time** | ~3-4 hours (excluding testing) |
| **Critical path** | Node 22 → React 19.2.7+ → Vite 7 → RR8 packages → Config migration → SSR/SPA verification |
| **Biggest unknown** | `EntryContext.appContext` removal in RR8 — need to test with actual RR8 build |
| **Biggest win** | No `react-router-dom` migration needed (project is pure RR7) |
| **Rollback confidence** | High — git branch + file backups make rollback safe |
