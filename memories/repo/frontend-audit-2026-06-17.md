# V-Flow AI — Frontend Comprehensive Audit Report

**Date:** 2026-06-17
**Method:** 16 parallel sub-agents covering 16 audit dimensions
**Production Readiness Score:** **68/100**

---

## Overall Score Summary

| # | Audit Dimension | Score | Key Finding |
|---|---|---|---|
| 1 | Component Quality | 68/100 | 6 modals hand-roll focus traps instead of composing `Dialog` |
| 2 | Design Tokens & CSS | 78/100 | Landing page is a parallel CSS system (`--lp-*` tokens) |
| 3 | Responsive Design | 72/100 | No safe-area-inset in workspace; tablet mode defined but unused |
| 4 | Bundle & Performance | 62/100 | `@libsql/` in client manualChunks (dead code); no modulepreload |
| 5 | Zustand State | 72/100 | 60× boilerplate setter duplication; `useStudioStore` overcentralized |
| 6 | React Router v7 | 70/100 | `isSpaRoute()` blocks `.data` requests — breaks client nav |
| 7 | Accessibility (a11y) | 76/100 | AudioPlayer buttons lack `aria-label`; dropdown selects missing labels |
| 8 | TypeScript | 42/100 | 77 active TSC errors; `PRIME_V2` missing from engine maps |
| 9 | Testing | 72/100 | 0 real component interaction tests; a11y test is dead code |
| 10 | Landing Page & SEO | 76/100 | Duplicate canonical; conflicting JSON-LD pricing |
| 11 | Auth & Security | 85/100 | CSP fragmented across 4 locations; admin email exposed in bundle |
| 12 | Animation & Motion | 72/100 | 40+ `animate-pulse`/`animate-spin` bypass reduced-motion tokens |
| 13 | Image/Asset Optimization | 72/100 | 3 missing OG images (404s); 14 uncompressed WAV demo files |
| 14 | Studio Workspace UX | 67/100 | No undo/redo in v2; TranslatePanel is a hardcoded mock |
| 15 | Design Recommendations | 77/100 | Missing `--z-popover` and `--vf-danger` tokens; no layout primitives |
| **16** | **Master Synthesis** | **68/100** | See priority matrix below |

---

## 🔴 Priority 0 — Fix Immediately

| # | Issue | Location | Effort | Impact |
|---|---|---|---|---|
| **P0-1** | `isSpaRoute()` blocks `.data` requests → breaks SPA navigation | `functions/[[path]].ts`, `entry.worker.ts` | 1hr | **CRITICAL** — client navigation to workspace routes may fail |
| **P0-2** | `@libsql/` in client manualChunks creates dead vendor-db chunk | `vite.config.ts` | 5min | Removes dead code from client bundle |
| **P0-3** | AudioPlayer icon buttons lack `aria-label` (WCAG 4.1.2) | `AudioPlayer.tsx` | 30min | Screen reader users can't control playback |
| **P0-4** | `PRIME_V2` missing from 4 engine maps → runtime `undefined` access | `useProfileStore.ts`, `useStudioStore.ts`, `ttsLongTextService.ts`, `ttsVoiceRegistryService.ts` | 15min | Fixes 4 real bugs |
| **P0-5** | Missing `KNOWN_SPA` entries for `/upcoming-soon`, `/redirect-old-paths` | `functions/[[path]].ts` | 5min | Eliminates console warnings |
| **P0-6** | 3 OG images missing (404s on social share) | `public/images/` | 30min | Social cards broken |
| **P0-7** | No real component interaction tests (static markup only) | All `.test.tsx` files | 2-3 days | High quality risk |

---

## 🟠 Priority 1 — High Impact

| # | Issue | Location | Effort |
|---|---|---|---|
| **P1-1** | Compose feature modals from `Dialog` primitive (6 hand-rolled) | `VoiceCloneModal`, `BillingModal`, etc. | 2-3 days |
| **P1-2** | Refactor feature buttons/inputs to use `Button`/`Input` primitives | 15+ feature files | 4-5 days |
| **P1-3** | Add `modulepreload` tags in SPA shell generator | `scripts/generate-spa-shell.mjs` | 1hr |
| **P1-4** | Eliminate duplicate `isSpaRoute()` — extract to shared module | `functions/[[path]].ts`, `entry.worker.ts` | 1hr |
| **P1-5** | Add CSS override for `animate-pulse`/`animate-spin` under `prefers-reduced-motion` | `globals.css` | 15min |
| **P1-6** | Guard infinite animations in `MorphingGenerateButton` with `useReducedMotion()` | `MorphingGenerateButton.tsx` | 30min |
| **P1-7** | Add safe-area-inset to workspace shell | `MainApp.tsx`, `StudioShellV2.tsx` | 30min |
| **P1-8** | Chain `typecheck` into build pipeline | `package.json` | 5min |
| **P1-9** | Fix `--vf-danger` and `--z-popover` missing token references | `tokens.css`, `Button.tsx`, `Popover.tsx`, `Select.tsx` | 5min |
| **P1-10** | Remove duplicate JSON-LD `SoftwareApplication` from `landing.tsx` | `landing.tsx` | 5min |
| **P1-11** | Create shared `useScrollLock` and `useFocusTrap` hooks | New shared files | 1 day |
| **P1-12** | Consolidate CSP into single source (`_headers` with `'strict-dynamic'`) | `_headers`, `_middleware.js`, `[[path]].ts`, `entry.server.tsx` | 2-3hr |

---

## 🟡 Priority 2 — Medium Impact

| # | Issue | Effort |
|---|---|---|
| **P2-1** | Register typography tokens in Tailwind `@theme` | 10min |
| **P2-2** | Add undo/redo to v2 EditorPane | 1 day |
| **P2-3** | Replace TranslatePanel mock with real implementation | 1 day |
| **P2-4** | Add font-weight and line-height token system | 20min |
| **P2-5** | Split `useStudioStore` (v1) into 3 focused stores | 4hr |
| **P2-6** | Add `useShallow` to all Zustand selectors for render perf | 2hr |
| **P2-7** | Add `devtools` to all Zustand stores | 1hr |
| **P2-8** | Fix `redirect-old-paths.ts` fallback — redirect only matched paths | 30min |
| **P2-9** | Add `clientLoader.hydrate` to `auth-guard.tsx` | 15min |
| **P2-10** | Add skeleton loading states to Studio editor | 3hr |
| **P2-11** | Increase touch targets in SidebarRail (44px WCAG) | 15min |
| **P2-12** | Set coverage thresholds from 50% → 70% | 10min |
| **P2-13** | Preload fonts via `<link rel="preload">` in `index.html` | 5min |
| **P2-14** | Re-encode 14 WAV demo files as MP3/Opus | 30min |
| **P2-15** | Fix heading hierarchy inconsistencies in workspace panels | 1hr |
| **P2-16** | Wire `uiMotionLevel` user preference into motion components | 2hr |

---

## 🟢 Priority 3 — Nice to Have

| # | Issue | Effort |
|---|---|---|
| **P3-1** | Add layout primitives (Container, Stack, Flex, Grid) | 1hr |
| **P3-2** | Animate Tabs active indicator with `layoutId` | 30min |
| **P3-3** | Add Toast, DropdownMenu, Accordion components | 3-4hr |
| **P3-4** | Unify shadow system (`--elev-*` vs `--vf-shadow-*`) | 15min |
| **P3-5** | Add `asChild` support to all interactive primitives | 2hr |
| **P3-6** | Replace Dialog close button with shared `IconButton` | 15min |
| **P3-7** | Add displayName to all components | 1hr |
| **P3-8** | Consolidate Avatar + OptimizedAvatar | 30min |
| **P3-9** | Add Organization + WebSite JSON-LD schemas | 30min |
| **P3-10** | Add PWA manifest screenshots and `display_override` | 30min |
| **P3-11** | Minify `brand-logo.svg` | 5min |
| **P3-12** | Replace conic gradient in MorphingGenerateButton with lighter alternative | 1hr |

---

## Design Recommendations — Top 10

1. **Fix missing tokens** — `--vf-danger` and `--z-popover` are undefined → silent visual bugs
2. **Register typography in @theme** — `--text-display-1`, `--text-h1` etc. need to be in Tailwind's `@theme` block
3. **Add font-weight & line-height tokens** — remove hardcoded Tailwind classes
4. **Add Container/Stack/Flex/Grid layout primitives** — standardize layout patterns
5. **Consolidate theme application** — 4+ ways to toggle dark mode → pick one
6. **Add `asChild` support** — enable composition (e.g., Button as Dialog.Trigger)
7. **Unify shadow system** — `--elev-*` and `--vf-shadow-*` are duplicate scales
8. **Add Toast, DropdownMenu, Accordion** — essential missing primitives
9. **Animate Tabs indicator** — `layoutId` for smooth transitions
10. **Replace Dialog close button** — use shared `IconButton`

---

## Browser Verification Notes

### Landing Page (/) — ✅ RENDERING CORRECTLY
- Skip-to-content links present
- Semantic HTML: heading hierarchy H1→H2→H3, nav landmarks, article elements
- Hero section with "Script to voice. One workspace. No filler." H1
- Demo audio players with seek sliders, play buttons
- Navigation: Features, Demos, How it works, Pricing
- CTA buttons: "Open Studio" and "Hear real demos"

### Console Errors:
- ❌ Font files (sora.woff2) — ERR_CONNECTION_REFUSED (dev server not serving fonts)
- ❌ Some 500 errors on resource loading
- ❌ WebSocket HMR connection failed

### App Route (/app) — ❌ INTERNAL SERVER ERROR
- Expected — requires auth services not running in local dev
