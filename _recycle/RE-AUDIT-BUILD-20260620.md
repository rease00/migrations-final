# Build Tooling Re-Audit — 2026-06-20

## Previous Fixes Verification

| Fix | Status | Evidence |
|-----|--------|----------|
| `sourcemap: false` | ✅ Fixed | `vite.config.ts:28` — `sourcemap: false` confirmed |
| `@vflow/shared` alias removed | ✅ Fixed | No matches for `@vflow/shared` in `vite.config.ts` or anywhere in `frontend/` |
| React vendor chunk added | ✅ Fixed | `vendor-react` at `vite.config.ts:55-57` — captures `react-dom`, `react-router`, `scheduler` |
| Cross-env quoting fix | ✅ Fixed | All scripts use `NODE_OPTIONS="--max-old-space-size=8192 --max-semi-space-size=128"` (proper double-quoting) in `package.json` |
| 7 dead stores deleted | ✅ Fixed | `src/stores/` directory gone; no imports found for `useNavigation`, `useTheme`, `useWorkspaceUI`, `useEditor`, `useGeneration`, `useLayout`, `useNotification` |
| `useBillingStore`, `useSettingsStore` | ✅ Alive (kept) | Confirmed — they were NOT deleted |

---

## Build Status: ❌ FAILS (prebuild gate)

The actual `react-router build` succeeds in **3.36s**. The SPA shell generation succeeds. **The only blocker is the `validate:client-imports` prebuild script.**

### Error
```
[SERVER-LOCAL] shared/db/client.ts:5 imports from @/server/
Scanned 541 files
Found 1 violation(s) -- server-only modules in client code!
```

### Root Cause
`src/shared/db/client.ts:5` imports `getEnv` from `@/server/utils/env`:
```ts
import { getEnv } from '@/server/utils/env';
```

This creates a dependency chain: client code → `shared/db/client.ts` → `server/utils/env.ts`. The validation script correctly flags it because `shared/db/client.ts` is NOT in `src/server/`.

### Fix Options (simple)
1. **Move `getEnv` to `src/shared/utils/env.ts`** (recommended) — the function is a lightweight utility with no server-only dependencies (just reads from a module-level `_env` var / `process.env`)
2. **Add `shared/db/client.ts` to `KNOWN_SAVE_PATTERNS`** (hack) — bypasses the check

---

## Still-Broken / Unfixed Issues

| # | Issue | Severity | Location | Notes |
|---|-------|----------|----------|-------|
| C1 | `@libsql/` still in client `manualChunks` | **Critical** | `vite.config.ts:63-64` | Creates empty `vendor-db` chunk since `@libsql/client` is in `ssr.external` — dead chunk with HTTP overhead |
| C2 | No `modulepreload` for entry.client/vendor chunks | **Critical** | `scripts/generate-spa-shell.mjs` | SPA shell has no `<link rel="modulepreload">` — causes waterfall loading |
| H1 | `vendor-misc` catch-all | **High** | `vite.config.ts:66-72` | clsx, tailwind-merge, vaul, cmdk share one chunk — update to any invalidates all |
| H3 | 4 dead dependencies | **High** | `package.json` | `immer`, `idb`, `dompurify`, `@tanstack/react-virtual` — no imports found anywhere |
| H5 | Root CSS 286KB | **High** | `app/globals.css` | ALL Tailwind utilities included — no content-path purging |
| M5 | No `vendor-sentry` chunk | **Medium** | `vite.config.ts` | `@sentry/react` not in manualChunks — no stable cache key |
| L1 | No bundle size CI check | **Low** | CI config | No size budget enforcement |

---

## New Issues Found

### 1. `shared/db/client.ts` blocks build (BLOCKER)
- **File**: `src/shared/db/client.ts:5`
- **Problem**: Imports `getEnv` from `@/server/utils/env`
- **Impact**: Blocks `npm run build` — prebuild validation rejects it
- **Fix**: Move `getEnv` (and optionally the whole env utility suite) to `src/shared/utils/env.ts`. The functions have zero server-only dependencies.

### 2. No server-side code excluded from client typecheck
- **File**: `tsconfig.vite.json` — does NOT exclude `src/server/`
- **Note**: The comment says "Server code is INCLUDED here for CI typechecking" — this is intentional but means the client-only typecheck pass runs ALL server code through TypeScript
- **Risk**: Future server code with Node-specific types will fail the client typecheck

---

## Full Build Pipeline Results

| Step | Status | Time |
|------|--------|------|
| `validate:client-imports` (prebuild) | ❌ Fails | ~1s |
| `react-router build` (skip prebuild) | ✅ Passes | 3.36s |
| `generate-spa-shell.mjs` | ✅ Passes | <1s |
| **`npm run build`** | ❌ Blocked | — |

## Recommendation

**To make build pass, the simplest fix is to move `getEnv` to `src/shared/utils/env.ts`** (or add `shared/db/client.ts` to `KNOWN_SAVE_PATTERNS`). This is a 5-minute fix.

The other critical issues (C1: `@libsql/` in manualChunks, C2: no modulepreload) are worth addressing in the same sprint for bundle performance.
