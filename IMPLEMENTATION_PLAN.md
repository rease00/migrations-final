# V-Flow AI Workspace — Full Implementation Plan

> **Generated:** 2026-06-06 from `deep-ui-audit` v2 results (220 findings, 27 CF criticals, 179 RR v7 gaps)
> **Workspace:** `C:\Users\1wasi\OneDrive\Desktop\migrations final`
> **Deploy target:** Cloudflare Pages + Cloudflare Workers (V8 isolate, 1MB worker / 200KB client init)
> **Stack:** React 19.2.4 + React Router 7.1.5 + Vite 6 + Tailwind 4.0.9

---

## How to Read This Plan

The work is organized into **5 sequential phases** (each = one sprint). Within every phase, **7 subagents work in parallel** on disjoint slices of the codebase. Each subagent has a tightly-scoped task definition, a list of files it owns, and a list of files it MUST NOT touch (to avoid merge conflicts with parallel agents).

The **7 subagent roles are reusable across phases** — the same role handles a different file slice in Phase 2 vs Phase 4. This keeps context, tooling, and conflict boundaries consistent.

| Total scope | Value |
|-------------|-------|
| Phases | 5 (1 sprint each) |
| Parallel subagents per phase | 7 |
| Total subagent invocations (all phases) | 35 |
| Estimated wall-clock (sequential phases, parallel subagents) | ~28 days |
| Estimated person-days saved (parallelization) | ~50% |

---

## The 7 Subagent Roles (reusable)

Each role has a fixed area of the codebase, a fixed type of change, and a fixed output contract. The roles are designed so two parallel agents can NEVER touch the same file.

| # | Role ID | Owns | Never Touches |
|---|---------|------|---------------|
| 1 | `code-surgeon-imports` | `package.json`, all `import` statements, all `require` calls | source logic, CSS, JSON config |
| 2 | `code-surgeon-patterns` | Hook logic, component bodies, route exports (`loader`/`action`/`meta`/`ErrorBoundary`/`HydrateFallback`) | imports, stylesheets, public assets |
| 3 | `code-surgeon-ssr-safety` | Top-of-file safety: `typeof window` guards, cookie reads, `import.meta.env` usage | component logic, styles, business logic |
| 4 | `code-surgeon-tokens-styling` | `frontend/src/styles/*.css`, `frontend/index.css`, `frontend/app/globals.css` | TS/TSX files, JSON config |
| 5 | `code-surgeon-a11y-states` | `aria-*` attrs, focus management, empty/loading/error states, form labels | styles, imports, env |
| 6 | `code-surgeon-cleanup` | `console.log` removal, debug-artifact deletion, dead code, mock data, placeholder text | everything except removing it |
| 7 | `code-surgeon-images-cf` | Image `<img>` tags, `frontend/index.html`, `manifest.webmanifest`, fonts | component logic, styles |

**Coordinator** (orchestrator = main agent) runs after every phase to:
- Verify no file was modified by 2+ subagents in the same phase
- Run `npm run typecheck` and `npm run lint` to catch breakage
- Run `npm run build` to confirm the bundle still produces
- Run the full `deep-ui-audit` again to track the score delta

---

# Phase 1 — Quick Wins (3 days)

**Goal:** Close 79 trivial + 66 small-effort RR v7 gaps, remove debug artifacts, fix FOUC script. Net expected gain: 0KB bundle (no big swaps yet) but +15-20 points on Polish Score.

**Files in scope (high-traffic, touched by multiple findings):**
- `frontend/app/root.tsx`
- `frontend/app/routes.ts`
- `frontend/index.html`
- All `frontend/app/routes/*.tsx` (21 route files)
- `frontend/package.json`
- ~15 files in `frontend/src/components/` that import `react-router-dom`
- ~13 files in `frontend/src/features/*` that import `react-router-dom`
- Debug artifacts at `frontend/` root

## Phase 1 / Subagent 1: `code-surgeon-imports`

**Task:** Swap every `react-router-dom` and `@remix-run/*` import to `react-router`. Also remove `framer-motion` imports from `Button.tsx` (Phase 1's first small motion swap).

**Files owned (write only):**
- All `frontend/src/**/*.{ts,tsx}` with `from "react-router-dom"` or `from "@remix-run/*"`
- `frontend/src/ui/Button.tsx` and `frontend/src/components/Button.tsx` (replace `framer-motion` with `motion` if simple, else flag for Phase 2)

**Files to NEVER touch:** styles, JSON config, public/, root files

**Concrete swaps (full list — no guesswork):**
```
'react-router-dom'         -> 'react-router'
'react-router-dom/server'  -> 'react-router'  (or '@react-router/node' for Node-specific APIs)
'@remix-run/react'         -> 'react-router'
'@remix-run/node'          -> '@react-router/node'
'@remix-run/cloudflare'    -> '@react-router/cloudflare'
'@remix-run/dev'           -> '@react-router/dev'
'@remix-run/serve'         -> '@react-router/serve'
```

**Output contract:**
- Report: list of every file touched + every import line changed
- Run: `npm run typecheck` — must show 0 errors related to import paths
- If `framer-motion` swap in Button.tsx requires API changes, ESCALATE to Phase 2 and skip the Button change in this phase

## Phase 1 / Subagent 2: `code-surgeon-patterns`

**Task:** Add `ErrorBoundary` and `HydrateFallback` exports to every route file that lacks them. Convert class-based `<CatchBoundary>` / `<ErrorBoundary>` (component usage) to route-module export.

**Files owned (write only):**
- All 21 files in `frontend/app/routes/*.tsx` (and any `.ts` route files that could throw)
- Existing `frontend/src/ui/ErrorBoundary.tsx` (REUSE its implementation, do not duplicate)

**Concrete pattern to add (use the existing `ErrorBoundary` from `src/ui/`):**
```tsx
// Add to every route file that doesn't already have it
import { RouteErrorBoundary } from "~/ui/RouteErrorBoundary";  // create this wrapper if needed
export function ErrorBoundary() { return <RouteErrorBoundary />; }
```

For routes that load async data and could suspend, also add:
```tsx
export function HydrateFallback() { return <RouteLoadingShell />; }
```

**Output contract:**
- Report: list of files modified
- Must NOT break the existing `default export function` in any file
- Run: `npm run typecheck` — 0 errors

## Phase 1 / Subagent 3: `code-surgeon-ssr-safety`

**Task:** Find and fix every CF-Worker-crash pattern. Specifically: `localStorage`/`sessionStorage`/`window`/`document`/`navigator` at module scope (not inside `useEffect`); `process.env` at runtime; `Buffer(` or `new Buffer`; `crypto.randomBytes`; `fs`/`path`/`os`/`child_process` imports.

**Files owned (write only):**
- `frontend/src/shared/theme/themeDom.ts` (highest priority — known issue)
- Any file grep-matched with: `rg "from ['\"]fs['\"]|require\(['\"]fs['\"]\)" frontend/src` or similar
- `frontend/src/lib/r2.ts` (the AWS SDK import — wrap in dynamic import or remove)

**Concrete fixes per pattern:**
| Pattern | Fix |
|---------|-----|
| `localStorage.getItem('theme')` at module scope | Move inside `useEffect` or use cookie via `@react-router/cloudflare`'s `createCookie` |
| `window.matchMedia('(prefers-color-scheme: dark)')` at module scope | Move into `useEffect` |
| `process.env.X` at runtime | Replace with `import.meta.env.X` (Vite inlines at build) |
| `import { Buffer } from 'buffer'` | Replace with `Uint8Array` + `TextEncoder` |
| `top-level await import('@aws-sdk/client-s3')` | Replace with `import('@aws-sdk/client-s3')` inside a function |
| `import fs from 'fs'` / `import path from 'path'` | Either delete (if not used) or guard with `if (typeof window !== 'undefined')` |

**Output contract:**
- Report: list of files + pattern + fix applied
- Verify with: `rg "localStorage|sessionStorage" frontend/src --type ts --type tsx | rg -v useEffect` should return 0 outside `useEffect`
- Run: `npm run build` — must complete (catches any remaining issues)

## Phase 1 / Subagent 4: `code-surgeon-tokens-styling`

**Task (light for Phase 1, real work in Phase 2):** Add a `viewport-fit=cover` to the viewport meta tag. Replace `100vh` with `100dvh` in **layout roots only** (not in nested components). Disable the duplicate FOUC script in `root.tsx` (will be re-written in Phase 2).

**Files owned (write only):**
- `frontend/index.html` (viewport meta)
- `frontend/app/root.tsx` (FOUC script — comment out the duplicate, keep index.html's for now)
- `frontend/app/routes/layouts/app-shell-layout.tsx`
- `frontend/app/routes/layouts/novel-shell-layout.tsx`
- `frontend/app/routes/layouts/public-layout.tsx`

**Concrete changes:**
```html
<!-- frontend/index.html -->
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
```

```tsx
// app-shell-layout.tsx, novel-shell-layout.tsx, public-layout.tsx
// Replace: <div className="h-screen ...">
// With:    <div className="h-[100dvh] ...">
```

```tsx
// root.tsx — wrap the FOUC script in a comment
{/* TODO(phase-2): rewrite this FOUC script to read a cookie via useLoaderData; for now, defer to entry.server.tsx */}
<script dangerouslySetInnerHTML={{ __html: `` }} />
```

**Output contract:**
- Report: files touched, line numbers
- 0 CSS changes, 0 token changes (deferred to Phase 2)

## Phase 1 / Subagent 5: `code-surgeon-a11y-states`

**Task:** Add skip-to-content link, add `aria-label` to icon-only nav buttons, add `aria-required`/`aria-invalid` to form fields, add `aria-live` regions for toasts. Critical focus: the 7 missing modals' Escape handlers and focus traps (per ui-ux findings).

**Files owned (write only):**
- `frontend/src/components/auth/AuthPanel.tsx` (top of `<body>` for skip link)
- `frontend/src/features/**/WebNovelSidebar.tsx`
- `frontend/src/features/**/SidebarRail.tsx`
- `frontend/src/app/workspace/components/WorkspaceHeader.tsx`
- `frontend/src/features/library/**/LibraryHubV2.tsx`
- All form `<input>` elements flagged in `ui-ux` (chapter-search, AI assistant inputs, voice clone)

**Concrete pattern:**
```tsx
// At top of <body> in AuthPanel
<a href="#main-content" className="sr-only focus:not-sr-only ...">Skip to main content</a>

// Icon-only button
<button aria-label="Close menu" onClick={...}><XIcon aria-hidden /></button>

// Form input
<input aria-required="true" aria-invalid={hasError} aria-describedby="error-id" />

// Modal Escape handler (use Radix Dialog's onEscapeKeyDown if available)
```

**Output contract:**
- Report: files touched, count of aria-* attributes added
- 0 styling changes

## Phase 1 / Subagent 6: `code-surgeon-cleanup`

**Task:** Delete every debug artifact, every `console.log`/`console.warn`/`console.error` in prod-bound code, every placeholder text, every mock data array, every "coming soon" badge from years ago.

**Files to DELETE outright (not edit):**
- `frontend/debug-login.js`
- `frontend/debug-login-loaded.png`, `frontend/debug-login-after.png`, `frontend/debug-login-filled.png`
- `frontend/debug-page-content.html`, `frontend/debug-page-content-after.html`
- `frontend/check_rate_limits.js`
- `frontend/check_tailwind_css.mjs`
- `frontend/reset_admin_and_rate.js`
- `frontend/reset_smoke_users.js`
- `frontend/scratch_check_users.js`
- `frontend/dump_input.css`
- `frontend/find_exact_char.mjs`
- `frontend/search_all_suspicious.mjs`
- `frontend/read_compiled_part.mjs`
- `frontend/read_dump_part.mjs`
- `frontend/test_vite_css.mjs`
- `frontend/test_vite_like_build.mjs`
- `frontend/build.log`, `frontend/build_output.log`, `frontend/fe-errors.log`
- `frontend/audio.dom.d.ts` (if duplicated by `frontend/types/`)
- `frontend/FRONTEND_V2_SKILL_AUDIT.md` (this is an audit memo, not a project file)
- `frontend/.env.local` (move to `.env.example` with placeholders, then git-ignore `.env.local`)

**Files to EDIT (remove `console.log` etc.):**
- `frontend/src/features/studio/components/HoloCircle.tsx:78`
- `frontend/src/features/studio/components/StudioShellV2.tsx:191`
- `frontend/src/features/billing/PublicBillingPage.tsx:14-23`
- `frontend/src/features/studio/components/StudioRouteScreen.tsx:12`
- `frontend/src/features/auth/SecuritySection.tsx:36-39` (HARDCODED mock sessions)
- `frontend/src/features/novel/components/NovelDashboard.tsx` (MOCK_RECENT_BOOKS, DISCOVER_NOVELS)
- All other 25+ `console.log` per audit

**Files to GREP and fix (anywhere in `frontend/src/`):**
- `Lorem ipsum` / `lipsum` → replace with empty string or real copy
- `TODO` / `FIXME` / `TBD` → remove or replace with `// TODO: <ticket>` referencing a future PR
- `Coming soon` badges from 2023-2025 → remove

**Output contract:**
- Report: list of files deleted, list of files edited, count of `console.log` removed, count of placeholder strings removed
- 0 changes to actual application code (logic, imports, types)
- Verify: `rg "console\.(log|warn|error)" frontend/src --type ts --type tsx` returns 0 in prod-bound code (test/dev files OK)

## Phase 1 / Subagent 7: `code-surgeon-images-cf`

**Task:** Add PWA manifest, apple-touch-icon, theme-color meta. Add `aspect-ratio` to every `<img>` tag that lacks `width`+`height`. Add `<link rel="preconnect" href="https://fonts.googleapis.com">` if missing. **DO NOT** route images through `/cdn-cgi/image/` yet (that's Phase 2 — needs the full URL audit to be safe).

**Files owned (write only):**
- `frontend/index.html` (meta tags)
- `frontend/public/manifest.webmanifest` (CREATE if doesn't exist)
- All `frontend/src/**/*.{ts,tsx}` that contain `<img` tags (add aspect-ratio)
- `frontend/src/app/root.tsx` (link rel="manifest")

**Concrete changes:**
```html
<!-- frontend/index.html -->
<meta name="theme-color" content="#0a0e14" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
```

```json
// frontend/public/manifest.webmanifest (NEW)
{
  "name": "V-Flow AI",
  "short_name": "V-Flow",
  "start_url": "/app",
  "display": "standalone",
  "background_color": "#0a0e14",
  "theme_color": "#0a0e14",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

```tsx
// For <img> tags missing width/height
<img src="..." alt="..." loading="lazy" style={{ aspectRatio: "16/9", width: "100%", height: "auto" }} />
```

**Output contract:**
- Report: meta tags added, manifest created, `<img>` tags updated (count)
- 0 changes to image URLs (deferred to Phase 2)
- Verify: `rg "<img" frontend/src --type tsx | rg -v "width.*height|aspectRatio"` returns 0

---

## Phase 1 Postflight (Coordinator runs)

1. **Git status check** — verify no file was modified by 2+ agents:
   ```bash
   git status --porcelain | sort | uniq -c | sort -rn | head -20
   ```
2. **TypeScript** — `npm run typecheck` (must pass)
3. **Lint** — `npm run lint` (warn, don't fail on Phase 1)
4. **Build** — `npm run with:flags -- run build` (must complete)
5. **Re-audit** — run the `deep-ui-audit` skill again, compare the score

**Expected Phase 1 score delta:** +8-12 points. RR v7 purity 18.6% → ~50%.

---

# Phase 2 — CF Compat Criticals (10 days)

**Goal:** 27 CF compat blockers → 0. Consolidate 4 token systems into 1. Rewrite theme system. Wire CF Image Resizing. Swap `framer-motion` → `motion`. Bundle savings: ~480KB.

## Phase 2 / Subagent 1: `code-surgeon-imports`

**Task:** Swap `framer-motion` → `motion` (the lighter successor) across all 25 files. Update import path and component-API (e.g., `motion.div` → `motion.div` same syntax, but package name is now `motion`).

**Files owned:** All 25 files using `from "framer-motion"`.

**Concrete change:**
```tsx
// Before
import { motion, AnimatePresence } from "framer-motion";
// After
import { motion, AnimatePresence } from "motion/react";
```

**Output:** File list, API usage verification (some framer-motion APIs are different in motion — flag any that need manual update).

## Phase 2 / Subagent 2: `code-surgeon-patterns`

**Task:** Rewrite theme system to use RR v7 `loader()` + cookie + `@react-router/cloudflare`'s `createCookie`. Eliminate the 5 cascading `useEffect` hooks in `AppThemeBootstrap.tsx`. Use `useRouteLoaderData("root")` in components that need theme.

**Files owned:**
- `frontend/app/entry.server.tsx` (read cookie, pass via `getLoadContext`)
- `frontend/app/root.tsx` (add `loader` export reading `context.theme`)
- `frontend/src/shared/theme/themeDom.ts` (remove module-scope browser API access)
- `frontend/src/features/system/AppThemeBootstrap.tsx` (DELETE; replaced by `loader`)

**Pattern:**
```tsx
// entry.server.tsx
import { createCookie } from "@react-router/node";
const themeCookie = createCookie("vf_ui_theme", { maxAge: 60 * 60 * 24 * 365 });
export const handleRequest = async (request, status, headers, context) => {
  const theme = await themeCookie.parse(request.headers.get("Cookie")) ?? "system";
  return renderToReadableStream(<RemixServer context={context} url={request.url} />, {
    ...context,
    theme,
  });
};
```

**Output:** File list, theme API documentation update.

## Phase 2 / Subagent 3: `code-surgeon-ssr-safety`

**Task:** Wrap any remaining `fs`/`path`/`Buffer`/`process.env` usages. Verify `entry.server.tsx` is fully Worker-compatible (no `Buffer`, no `process.env` at runtime). Strip the blanket `nodejs_compat` flag from `wrangler.jsonc` and add only the specific Node APIs actually used.

**Files owned:** `frontend/wrangler.jsonc`, `frontend/app/entry.server.tsx`, `frontend/app/entry.worker.ts`, `frontend/src/lib/r2.ts`, all `frontend/src/server/*` files.

**Pattern:**
```jsonc
// wrangler.jsonc — remove blanket flag, add only what's needed
{
  "compatibility_flags": [
    // "nodejs_compat"  <-- removed; add specific flags if needed
  ]
}
```

**Output:** File list, compatibility flag audit.

## Phase 2 / Subagent 4: `code-surgeon-tokens-styling`

**Task:** **THE BIG ONE.** Consolidate 4 token CSS files into 1 `@theme` block in `frontend/app/globals.css`. Delete `tokens.css`, `aurora-tokens.css`, `reader-tokens.css`, `brand-bridge.css` (124KB) after migrating their tokens. Replace all `!important` patches (1434 total) with proper Tailwind v4 `@theme` definitions. Replace all `bg-white`/`text-black` arbitrary hex with semantic tokens.

**Files owned:** ALL of `frontend/src/styles/*.css` (10 files), `frontend/app/globals.css`, `frontend/index.css`.

**Pattern:**
```css
/* globals.css — single source of truth */
@theme {
  --color-bg: #0a0e14;
  --color-surface: #141a23;
  --color-text: #e6e8ec;
  --color-text-secondary: #8a93a3;
  --color-accent: oklch(0.7 0.18 240);
  --color-accent-bg: oklch(0.7 0.18 240 / 0.15);
  --color-border: #1f2630;
  --radius-sm: 0.25rem;
  --radius-md: 0.5rem;
  --radius-lg: 0.75rem;
  --radius-xl: 1rem;
  --shadow-sm: 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --shadow-md: 0 4px 6px -1px rgb(0 0 0 / 0.1);
  --shadow-lg: 0 10px 15px -3px rgb(0 0 0 / 0.1);
}
```

**Output:** Consolidated token file, file list of deleted CSS files, list of `!important` removals.

## Phase 2 / Subagent 5: `code-surgeon-a11y-states`

**Task:** Add missing empty/loading/error states to every data-driven view. Use Radix `Empty` component or pattern. Ensure `useNavigation()` is used in routes with async data (so loading state is consistent).

**Files owned:** All route files + components that have `useEffect`+`useState` data fetching.

**Pattern:**
```tsx
// useNavigation for loading
const navigation = useNavigation();
if (navigation.state === "loading") return <RouteLoadingShell />;

// Empty state
if (data.length === 0) return <EmptyState icon={<BookIcon />} title="No projects yet" action={<Button onClick={...}>Create your first</Button>} />;

// Error state via route ErrorBoundary (Phase 1) + per-component error UI
```

**Output:** File list, count of new states added.

## Phase 2 / Subagent 6: `code-surgeon-cleanup`

**Task:** Update `package.json` — remove `framer-motion`, `moment` (if any), `lodash` (if any), `axios` (if any), `chart.js` (if any), `react-icons` (if any), `swiper` (if any), `gsap` (if any), `styled-components` (if any), `emotion` (if any), `lottie-web` (if any), `formik` (if any), `yup` (if any), `react-dropzone` (if any), `react-select` (if any), `react-spring` (if any), `@opennextjs/cloudflare` (already), `next` (already), and any other "fat" deps identified by `code-surgeon-imports` (Phase 1) and `code-surgeon-ssr-safety` (Phase 2).

**Files owned:** `frontend/package.json`, `frontend/package-lock.json` (regenerate with `npm install`).

**Output:** New `package.json` with all heavy deps removed, lighter replacements added (`motion`, `date-fns`, `es-toolkit`, `lucide-react`, `zod`, `react-hook-form`).

## Phase 2 / Subagent 7: `code-surgeon-images-cf`

**Task:** Route every `<img>` src through `/cdn-cgi/image/width=...,format=avif,quality=80/<path>`. Update all 9+ raw Unsplash URLs. Add `<link rel="preload" as="image">` for LCP image on landing page. Move audio assets to R2 with Cache-Control.

**Files owned:** All `frontend/src/**/*.{ts,tsx}` with `<img src="...">` or background-image references.

**Pattern:**
```tsx
// Before
<img src="https://images.unsplash.com/photo-1234" alt="..." />
// After
<img src="/cdn-cgi/image/width=1200,quality=80,format=avif/https://images.unsplash.com/photo-1234" alt="..." />
```

For local images in `/public/`:
```tsx
<img src="/cdn-cgi/image/width=600,quality=80,format=avif/images/hero.png" alt="..." />
```

**Output:** File list, image count, new URL pattern reference.

---

## Phase 2 Postflight

1. `npm run with:flags -- run build` — must complete
2. Check `wrangler deploy --dry-run` for compressed worker size (target: < 200KB)
3. Lighthouse on landing page — should see massive improvement on LCP/CLS
4. Re-audit — CF-clean rate should jump to ~95%

**Expected Phase 2 score delta:** +15-20 points. CF-clean 87.7% → ~95%. Bundle: -480KB.

---

# Phase 3 — Heavy Library Alternatives (5 days)

**Goal:** Replace ALL remaining heavy libraries with CF-friendly alternatives. Make the bundle the leanest it can be.

## Phase 3 / Subagent 1: `code-surgeon-imports`

**Task:** Swap all heavy lib imports for lighter ones (per the `cf_alternative` in audit findings).

**Files owned:** Any file currently using the heavy libs.

**Concretely:**
- `framer-motion` already swapped in Phase 2 — verify
- `moment` → `date-fns` (per-function imports) or remove (if only 1-2 usages)
- `lodash` → `es-toolkit` (or per-method `import { map } from "lodash-es"`)
- `axios` → native `fetch` wrapper
- `chart.js` → `recharts` modular or vanilla SVG
- `react-icons` → `lucide-react` (per-icon imports)
- `react-select` → `downshift` (8KB) or Radix Select
- `swiper` → CSS `scroll-snap` + Radix Carousel
- `gsap` → CSS keyframes + Web Animations API
- `styled-components` / `emotion` → Tailwind (already in use, just remove)
- `lottie-web` → `@lottiefiles/dotlottie-react` (50KB → 20KB)
- `formik` → `react-hook-form`
- `yup` → `zod` (already used)
- `react-dropzone` → native HTML5 drag-drop

**Output:** File list per library, line counts.

## Phase 3 / Subagent 2: `code-surgeon-patterns`

**Task:** Convert every form from `onSubmit+useState+fetch` to RR v7 `<Form method="post">` + `action()` export. Use `useFetcher()` for in-place submissions. Use `useNavigation()` for pending UI.

**Files owned:** All route files + form components.

**Pattern:**
```tsx
// Before
const [state, setState] = useState();
const onSubmit = async (e) => { e.preventDefault(); await fetch("/api/x", { method: "POST", body: ... }); };

// After
export async function action({ request }) {
  const formData = await request.formData();
  // ... validate with zod
  return redirect("/success");
}
export default function Page() {
  return <Form method="post"><input name="x" /><button>Save</button></Form>;
}
```

**Output:** File list, count of forms converted.

## Phase 3 / Subagent 3: `code-surgeon-ssr-safety`

**Task:** Audit and remove the last Node-only APIs. Verify `wrangler.jsonc` has only the specific compat flags needed (not blanket `nodejs_compat`).

**Files owned:** `frontend/wrangler.jsonc`, all `frontend/src/server/*`, `frontend/src/lib/*`.

**Output:** Compat flag audit, file list.

## Phase 3 / Subagent 4: `code-surgeon-tokens-styling`

**Task:** Final token cleanup. Remove every `!important` (Phase 2 handled most; this catches stragglers). Replace remaining arbitrary values (`p-[13px]`, `rounded-[7px]`, `text-[8px]`) with scale-based or token-based values.

**Files owned:** All `frontend/src/styles/*.css` (post-Phase-2 consolidation), all `frontend/src/**/*.{ts,tsx}` with arbitrary Tailwind values.

**Output:** `!important` count delta, arbitrary value count delta.

## Phase 3 / Subagent 5: `code-surgeon-a11y-states`

**Task:** Add keyboard shortcuts (Cmd+K already exists, ensure documented; add more like `g i` for inbox, `?` for help). Add tooltips with keyboard shortcut hints.

**Files owned:** Command palette, all top-level route layouts.

**Output:** File list, shortcut count.

## Phase 3 / Subagent 6: `code-surgeon-cleanup`

**Task:** Final dead-code pass. Run `knip` and `ts-prune` to find unused exports/files/routes. Delete. Remove dead Zustand stores.

**Files owned:** Any file flagged by `knip`/`ts-prune`.

**Output:** Knip report, file list deleted.

## Phase 3 / Subagent 7: `code-surgeon-images-cf`

**Task:** Enable Cloudflare Polish in dashboard (free lossless/lossy+WebP). Configure CF Image Resizing for the 9+ Unsplash URLs. Add `loading="lazy"` to below-fold images, `fetchpriority="high"` to LCP.

**Files owned:** `frontend/index.html`, image `<img>` tags.

**Output:** Polish config docs, image list.

---

## Phase 3 Postflight

1. `npm run with:flags -- run build` — must complete
2. Check `wrangler deploy --dry-run` for compressed worker size (target: < 200KB)
3. Re-audit — bundle findings should be ~0
4. Lighthouse on landing page — should see massive improvement

**Expected Phase 3 score delta:** +5-10 points.

---

# Phase 4 — RR v7 Framework Mode Purity (5 days)

**Goal:** From 18.6% pure RR v7 to ~95% pure. Convert wrapper layouts to `layout()` exports. Run typegen. Configure worker entry.

## Phase 4 / Subagent 1: `code-surgeon-imports`

**Task:** Verify all imports are now `react-router` (no `react-router-dom`, no `@remix-run/*`). Final sweep.

**Files owned:** All `frontend/src/**/*.{ts,tsx}`.

**Output:** `rg "react-router-dom|@remix-run" frontend/src` should return 0.

## Phase 4 / Subagent 2: `code-surgeon-patterns`

**Task:** Convert all wrapper-component layouts to `layout()` exports in `frontend/app/routes.ts`. Delete `routes/layouts/app-shell-layout.tsx`, `routes/layouts/novel-shell-layout.tsx`, `routes/layouts/public-layout.tsx` after their chrome is moved to `layout()`.

**Files owned:** `frontend/app/routes.ts`, `frontend/app/routes/layouts/*` (delete after migration).

**Pattern:**
```ts
// frontend/app/routes.ts
import { type RouteConfig, route, index, layout } from "@react-router/dev/routes";

export default [
  layout("routes/layouts/app-shell.tsx", [  // SHARED CHROME COMPONENT (route module export, not wrapper)
    index("routes/account.tsx", { id: "app-index" }),
    route("onboarding", "routes/onboarding.tsx", { id: "app-onboarding" }),
    // ...
  ]),
  // ...
] satisfies RouteConfig;
```

**Output:** routes.ts, files deleted.

## Phase 4 / Subagent 3: `code-surgeon-ssr-safety`

**Task:** Configure `entry.server.tsx` and `entry.worker.ts` to use `@react-router/cloudflare` patterns. Add Cloudflare bindings (`env.DB`, `env.KV`, `env.R2`) via typegen.

**Files owned:** `frontend/app/entry.server.tsx`, `frontend/app/entry.worker.ts`, `frontend/wrangler.jsonc`.

**Pattern:**
```ts
// entry.worker.ts
import { createRequestHandler } from "@react-router/cloudflare";
import * as build from "./build/server";

export default {
  async fetch(request, env, ctx) {
    return createRequestHandler({
      build,
      mode: "production",
      getLoadContext: () => ({ cloudflare: { env, ctx } }),
    }).fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
```

**Output:** File list, types generated.

## Phase 4 / Subagent 4: `code-surgeon-tokens-styling`

**Task:** Wire `links()` exports in route modules for per-route CSS code-splitting. Move route-specific styles from `frontend/src/styles/*.css` into route modules.

**Files owned:** All route files, `frontend/app/routes.ts`.

**Output:** Per-route CSS split, file list.

## Phase 4 / Subagent 5: `code-surgeon-a11y-states`

**Task:** Add `HydrateFallback` to every route that loads async data. Add proper `aria-live="polite"` for toasts and `aria-live="assertive"` for errors.

**Files owned:** All route files.

**Output:** File list, count.

## Phase 4 / Subagent 6: `code-surgeon-cleanup`

**Task:** Run `react-router typegen` and add `./.react-router/types/**/*` to `tsconfig.vite.json`. Refactor every `loader()`/`action()`/`meta()` to use `Route.LoaderArgs`/`Route.ActionArgs`/`Route.MetaArgs` typed signatures.

**Files owned:** `frontend/tsconfig.vite.json`, all route files.

**Output:** typegen report, file list.

## Phase 4 / Subagent 7: `code-surgeon-images-cf`

**Task:** Configure Cloudflare Cache API for the marketing pages. Add `Cache-Control: public, s-maxage=300, stale-while-revalidate=86400` headers in `entry.server.tsx` for public routes.

**Files owned:** `frontend/app/entry.server.tsx`, `frontend/app/root.tsx`.

**Output:** Cache config.

---

## Phase 4 Postflight

1. `npm run with:flags -- run build` — must complete
2. `npm run typecheck` — 0 errors
3. Re-audit — RR v7 purity should jump from ~50% (post-Phase-1) to ~95%

**Expected Phase 4 score delta:** +5-10 points. RR v7 purity 18.6% → 95%.

---

# Phase 5 — Visual Polish (5 days)

**Goal:** Now that the foundation is solid (CF compat + RR v7 pure + lean bundle), attack the 33 critical + 55 high visual/UX findings. Score target: 85+.

## Phase 5 / Subagent 1: `code-surgeon-imports`

**Task:** No more imports to swap. Use this slot for tracking any new patterns discovered.

**Files owned:** N/A.

## Phase 5 / Subagent 2: `code-surgeon-patterns`

**Task:** Fix the visual UX bugs (silently-failing flows, missing confirmations, mock data, broken error states). Apply the 35+ ui-ux findings.

**Files owned:** All route files + UX-heavy components.

**Output:** File list, behavior fix list.

## Phase 5 / Subagent 3: `code-surgeon-ssr-safety`

**Task:** Verify Worker is fully CF-compatible. Final pre-deploy audit.

**Files owned:** `wrangler.jsonc`, entry files.

**Output:** Pre-deploy report.

## Phase 5 / Subagent 4: `code-surgeon-tokens-styling`

**Task:** Apply the 32 ui-visuals findings (Button consolidation, glassmorphism tokens, shadow scale, gradient hygiene). Make the UI look like Linear/Vercel/Stripe.

**Files owned:** All `frontend/src/styles/*`, all `frontend/src/ui/*`.

**Output:** File list, visual diff.

## Phase 5 / Subagent 5: `code-surgeon-a11y-states`

**Task:** Apply the 25 ui-responsive findings (iOS safe areas, touch targets, viewport meta, font sizing, PWA). Make the app work flawlessly on every device.

**Files owned:** All responsive-related components, all form inputs.

**Output:** File list, device test report.

## Phase 5 / Subagent 6: `code-surgeon-cleanup`

**Task:** Final dead-code pass. Remove the last console.log, the last placeholder, the last mock data. Run `knip`/`ts-prune` again.

**Files owned:** Any file flagged.

**Output:** Final cleanup report.

## Phase 5 / Subagent 7: `code-surgeon-images-cf`

**Task:** Final image perf pass. LCP < 1.5s on landing. CLS = 0.

**Files owned:** All image components.

**Output:** Lighthouse report.

---

## Phase 5 Postflight

1. `npm run with:flags -- run build` — must complete
2. `npm run typecheck` — 0 errors
3. `npm run lint` — 0 warnings
4. Re-run `deep-ui-audit` — target: Polish Score 85+, CF-clean 98%+, RR v7 pure 98%+
5. Lighthouse on landing: 95+ perf, 100 a11y, 100 best practices, 100 SEO

**Expected Phase 5 score delta:** +10-15 points. Final score: 80-90.

---

# Cross-Phase Verification

After EVERY phase, the coordinator runs:

```bash
# 1. No file modified by 2+ agents in same phase
git diff --name-only HEAD | sort | uniq -c | awk '$1 > 1' | head

# 2. TypeScript
cd frontend && npm run typecheck

# 3. Lint
cd frontend && npm run lint

# 4. Build
cd frontend && npm run with:flags -- run build

# 5. Worker size (if Phase 2+)
npx wrangler deploy --dry-run --outdir=dist 2>&1 | grep -i "size\|compressed"

# 6. Lighthouse on key pages
npm run with:flags -- run perf:lighthouse

# 7. Re-audit
# Invoke deep-ui-audit skill on the project
```

---

# Risk Register

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|-----------|
| Phase 2 token consolidation breaks every component | HIGH | HIGH | Phase 1 already lays foundation; use `git revert` if cascade fails; do a feature-flag roll-out |
| Theme system rewrite changes SSR output unexpectedly | MEDIUM | HIGH | Test in `npm run dev` (not just prod) before merge; verify with screenshot diff |
| framer-motion → motion has API differences | MEDIUM | MEDIUM | Phase 2 subagent 1 flags diffs; defer those files to Phase 2 sprint-end |
| `lazy()` from RR v7 in `routes.ts` breaks existing route file convention | LOW | HIGH | Phase 4 subagent 2 verifies with `npm run dev` per route before deleting wrappers |
| Image resizing URLs return 404 from CF Image Resizing | MEDIUM | MEDIUM | Phase 2 subagent 7 verifies each URL with a smoke test; fall back to raw src if CF can't transform |
| Heavy lib swap breaks visual behavior | MEDIUM | MEDIUM | Run before/after screenshots for the 5 most-touched components |
| Worker size exceeds 1MB after Phase 2 | MEDIUM | CRITICAL | CF Pages free tier limit; subagent 3 strips blanket `nodejs_compat` flag and removes `next`/`@opennextjs/cloudflare` |
| `_raw_domain_results` JSON has unescaped quotes from subagent output | LOW | LOW | Run a JSON fix script (see `C:\Users\1wasi\AppData\Local\Temp\opencode\fix_json.py`) before re-aggregating |

---

# Rollback Strategy

Every phase ends with a single commit. To roll back a phase:

```bash
# Find the phase commit
git log --oneline -20

# Revert it (creates a new commit that undoes the phase)
git revert <phase-commit-sha>

# Or hard-reset (if not pushed)
git reset --hard HEAD~1
```

The audit results are versioned in `.audit-ui/` (don't commit). The `report.json` and `report.md` after each phase serve as the baseline for the next phase.

---

# Summary

| Phase | Days | Goal | Expected Score | Expected RR v7 | Expected CF-clean |
|-------|------|------|----------------|----------------|---------------------|
| Baseline | — | Audit complete | 52.2 | 18.6% | 87.7% |
| **1: Quick Wins** | 3 | Trivial cleanup | 64-72 | 50% | 88% |
| **2: CF Criticals** | 10 | Deployable | 79-89 | 60% | 96% |
| **3: Heavy Libs** | 5 | Lean bundle | 84-94 | 65% | 98% |
| **4: RR v7 Pure** | 5 | Framework mode | 89-99 | 95% | 99% |
| **5: Visual Polish** | 5 | Production-grade | **85-90+** | 98% | 99% |

**Total: 28 days to a Cloudflare-Pages-ready, pure-RR-v7, 85+-Polish-Score V-Flow AI Workspace.**

---

## How to Execute Each Phase

The user invokes the orchestrator with a phase marker:
> "Execute Phase X"

The orchestrator then spawns 7 parallel subagents with the per-phase task definitions above. Each subagent's prompt is generated from this document with the specific files/patterns pre-filled.

The orchestrator runs the postflight verification, then pauses for user review before the next phase.
