# AGENT 1 — FRONTEND DEEP FULLSTACK AUDIT REPORT

**Audit Date:** 2026-06-08  
**Codebase:** V FLOW AI (React 19.2.4 + React Router v7 + Vite 6 + Tailwind v4)  
**Scope:** All 11 frontend domains  
**Previous Score:** 63/100  
**Current Score:** 66/100  

---

## Overall Score: 66/100

| Domain | Score | Status |
|--------|-------|--------|
| Code Quality | 55/100 | 🟡 Major issues persist |
| Design System & Theme | 72/100 | 🟢 Token system is strong, drift exists |
| Layout & Responsive | 62/100 | 🟡 z-index chaos, overflow issues |
| UX & Interaction | 68/100 | 🟡 Good patterns, mock revenue, form gaps |
| Accessibility | 65/100 | 🟡 WCAG AA partial, no skip-link, contrast gaps |
| Performance & Bundle | 70/100 | 🟢 Good foundation, lazy loading gaps |
| State Management | 80/100 | 🟢 Zustand stores are well-structured |
| Data Flow & API | 60/100 | 🟡 Duplicate API clients, env var mess |
| Forms & Validation | 55/100 | 🟡 Missing error messages, label associations |
| Observability & Error Handling | 72/100 | 🟢 Good boundaries, telemetry system |
| Testing | 40/100 | 🔴 Minimal test coverage |

---

## 1. CRITICAL ISSUES (Production Blockers)

### C-01: ChapterTokenGate.tsx — Mock Revenue Bypass (UNCHANGED)
**File:** `frontend/src/features/monetization/ChapterTokenGate.tsx`  
**Status:** STILL PRESENT  
**Evidence:** Line 23-26: `setTimeout(() => { setIsUnlocking(false); onUnlock(); }, 800)` — This is a mock API call. Any user with browser DevTools can call `onUnlock()` directly or modify the component state. The component accepts a `userTokenBalance` prop but never validates with the server. This is a real revenue bypass vulnerability.

### C-02: NEXT_PUBLIC_* Env Var Proliferation (PARTIALLY FIXED)
**Files:** Multiple across `frontend/src/`  
**Previous Finding:** FE-001 — 30+ NEXT_PUBLIC_* references  
**Current Count:** ~18 remaining in browser-bundled code  
**Status:** PARTIALLY FIXED — The `vite.config.ts` define shim makes them work at build time, but:
- `frontend/src/api/index.ts:5` — `process.env.NEXT_PUBLIC_API_BASE_URL`
- `frontend/src/shared/telemetry/frontendErrors.ts:18,26` — 2 refs
- `frontend/src/shared/media/audioCatalog.ts:32` — 1 ref
- `frontend/src/shared/auth/adminProvisioning.ts:12,20` — 2 refs
- `frontend/src/shared/api/config.ts:155` — 1 ref
- `frontend/src/shared/browserMl/phonemizerProxy.ts:12` — 1 ref
- `frontend/src/contexts/UserContext.tsx:46,48` — 2 refs
- `frontend/src/features/landing/landingData.ts:118` — 1 ref
- `frontend/src/app/workspace/ResourceMonitor.tsx:7,8,11` — 3 refs
- `frontend/src/services/authHttpClient.ts` — 1 ref
- Plus `import.meta.env.VITE_*` coexists with `process.env.NEXT_PUBLIC_*` in 8+ files (dual-read pattern)

**Impact:** Confusing dual-prefix pattern, the `define` shim in vite.config.ts adds complexity. Migration to canonical `import.meta.env.VITE_*` is ~60% complete.

### C-03: Duplicate API Client — `src/api/` vs `src/shared/api/` (UNCHANGED)
**Files:** `frontend/src/api/apiClient.ts`, `frontend/src/api/index.ts`  
**Status:** STILL PRESENT  
**Evidence:** `src/api/` contains a complete standalone `ApiClient` class (~80 lines) and wrapper functions (`authApi`, `ttsApi`, `voiceApi`, `bookApi`, `adminApi`) that duplicate functionality already present in `src/shared/api/` (which has `authHttpClient.ts`, `gatewayClient.ts`, `httpClient.ts`, `requestDeduper.ts`). Only 1 file actually imports from `@/api/index` (`AdminDashboardV2.tsx`), meaning this entire directory exists for one consumer.

### C-04: MainApp.tsx — File-Level exhaustive-deps Disable (UNCHANGED)
**File:** `frontend/src/app/workspace/MainApp.tsx`  
**Previous Finding:** FE-002  
**Status:** STILL PRESENT  
**Evidence:** Line 1: `/* eslint-disable react-hooks/exhaustive-deps */` — disables the React hooks lint rule for the entire 640-line file. This file has 6+ `useEffect` blocks and 10+ `useCallback`/`useMemo` hooks. Any dependency error is silent.

---

## 2. HIGH ISSUES (Fix Before Next Release)

### H-01: AdminPanel.tsx — 4276-Line Monolith (UNCHANGED)
**File:** `frontend/src/components/AdminPanel.tsx`  
**Previous Finding:** FE-101  
**Status:** STILL PRESENT  
**Evidence:** File is ~4276 lines containing: user management, RBAC, coupons, money accounting, budgets, provider management, incidents, support queue, session unlock, audit events, TTS gateway, feature flags, etc. Two individual `eslint-disable-next-line react-hooks/exhaustive-deps` at lines 1674 and 2378. File has 100+ imports, 8+ admin service imports, and growing.

### H-02: as any Casts — 100+ Sites Still Present (PARTIALLY FIXED)
**Previous Finding:** FE-003 (was 187+)  
**Current:** ~100+ sites  
**Status:** PARTIALLY FIXED (roughly 50% reduction)  
**Major clusters:**
- `src/services/gemini/geminiTtsService.ts:236-248` — 12+ `(parsed as any)` for trace metadata
- `src/services/geminiRegionRouting.ts:231-260` — 8+ `(window as any)` for global flags
- `src/services/admin/*.ts` — 20+ `(await readJsonOrThrow(response)) as any`
- `src/features/profile/stores/useProfileStore.ts:174-226` — 8+ `(item as any)` / `(partial as any)`
- `src/app/workspace/MainApp.tsx:279,416` — `(activeTab as any)`, `(preset.pitch as any)`

### H-03: ReaderView.tsx — ~2100-Line Component (UNCHANGED)
**File:** `frontend/src/features/library/components/ReaderView.tsx`  
**Previous Finding:** FE-104  
**Status:** STILL PRESENT  
**Evidence:** ~2100 lines containing: reader content rendering, sidebar, comments, quiz, settings, ambiance panel, mini-player, chapter navigation, rich text, DRM. Contains 6+ inline `style={{}}` blocks, a `<style dangerouslySetInnerHTML={{__html: ...}}>` block at line 1820, and `dangerouslySetInnerHTML={renderReaderHtml(para)}` at line 2052.

### H-04: dangerouslySetInnerHTML Without Sanitization (STILL PRESENT)
**Files:** Multiple  
**Status:** STILL PRESENT  
**Evidence:**
- `ReaderView.tsx:1820` — `<style dangerouslySetInnerHTML>` — un-scoped keyframes, hydration hazard
- `ReaderView.tsx:2052` — `dangerouslySetInnerHTML={renderReaderHtml(para)}` — reader HTML rendering
- `PublicLandingPage.tsx:105,109` — JSON-LD structured data (XSS-safe but flagged)
- `app/root.tsx` (in theme bootstrap script) — static IIFE for dark mode
- **Note:** DOMPurify is lazy-loaded in ReaderView (line 7: `const loadDOMPurify = () => import('dompurify')`) but audit needs to verify it's actually applied before `dangerouslySetInnerHTML`

### H-05: z-index Chaos — 30+ Hardcoded Values (UNCHANGED)
**Previous Finding:** Layout audit  
**Status:** STILL PRESENT  
**Evidence:** Despite `--z-*` tokens defined in tokens.css (base:0, dock:30, overlay:40, sheet:50, toast:60, modal:70, palette:80, tooltip:90), the codebase still uses hardcoded values:
- `z-[60]` — BookDetail.tsx:139
- `z-[100]` — AppearancePopover.tsx:221, BillingModal.tsx:86, WritingGoalTracker.tsx:226, ReaderView.tsx:1810
- `z-[101]` — AppearancePopover.tsx:232
- `z-[102]` — ReaderView.tsx:1830
- `z-[52]` — SidebarNavigation.tsx:64
- `z-[9990]` through `z-[9997]` — WorkspaceTour.tsx:183,185,221,239, CommandPalette.tsx:150,161
- UI primitives (Dialog, Select, Tooltip, Sheet, Popover) correctly use `z-[var(--z-modal)]`, `z-[var(--z-tooltip)]`, `z-[var(--z-popover)]` — but app components don't follow the token system.

### H-06: catch(error: any) — 28+ Blocks (PARTIALLY FIXED)
**Previous Finding:** FE-004 (was 35+)  
**Current:** ~28 blocks  
**Status:** PARTIALLY FIXED  
**Major remaining:**
- `src/services/ttsGatewayJobService.ts:317` — `catch (error: any)`
- `src/services/driveAuthService.ts:147` — `catch (error: any)`
- `src/services/novelDriveService.ts:175` — `catch (error: any)`
- `src/app/workspace/hooks/useStudioAssistant.ts:47,102` — `catch (e: any)` (×2)
- `src/app/workspace/hooks/useWorkspaceHelpers.ts:569` — `catch (error: any)`
- `src/services/gemini/geminiTtsService.ts:494,605` — `catch (decodeError: any)` (×2)
- Good pattern: Many blocks now use `catch (error: unknown)` with proper type narrowing

### H-07: Legacy Next.js Imports in Server Code (STILL PRESENT)
**Files:** 5 files still import from `next/server`  
**Evidence:**
- `src/server/studio/proxy.ts:1` — `import type { NextRequest } from 'next/server'`
- `src/server/publishing/service.ts:1` — `import type { NextRequest } from 'next/server'`
- `src/server/admin/service.ts:4` — `import type { NextRequest } from 'next/server'`
- `src/server/library/service.ts:1` — `import type { NextRequest } from 'next/server'`
- `src/shared/auth/apiAuthMiddleware.ts:10` — `import { NextResponse } from 'next/server'`

These are type-only imports in most cases, but they represent unresolved migration debt.

### H-08: Landing Page Token Drift — `--lp-*` vs `--vf-*` (UNCHANGED)
**Previous Finding:** Design audit  
**Status:** STILL PRESENT  
**Evidence:** `--lp-radius`, `--lp-bg-card`, `--lp-accent`, `--lp-meter-scale` etc. are defined only in landing-scoped CSS. `BookCard.tsx` and `LibraryHubV2` reference `--lp-*` tokens that resolve to `initial` outside landing route — producing broken radius and transparent backgrounds.

---

## 3. MEDIUM ISSUES (Fix This Quarter)

### M-01: Inline Styles Proliferation
**Finding:** 30+ inline `style={{}}` blocks across components  
**Notable clusters:**
- `AudioPlayer.tsx` — 10+ inline styles (including `zIndex: 12`)
- `AppErrorBoundary.tsx` — 8+ inline styles including hardcoded `#0a0e14`, `#8a94a6`
- `AuthPanel.tsx` — 5+ inline styles for error messages (`{ marginTop: 4, fontSize: '0.7rem', ... }`)
- `ReaderView.tsx` — 6+ inline styles with dynamic `boxShadow`
- `FuturisticAuthScreen.tsx` — hardcoded `backgroundColor: '#040b18'`

**Impact:** SSR hydration mismatch risk, maintainability debt, no token system usage.

### M-02: AuthPanel.tsx — Hardcoded Styles for Error Messages
**File:** `frontend/src/components/auth/AuthPanel.tsx`  
**Evidence:** Lines 192, 226, 269, 306 all use `style={{ marginTop: 4, fontSize: '0.7rem', lineHeight: 1.4, color: '#fca5a5' }}` for error messages. These should use Tailwind error text classes.

### M-03: premium-ui.css — Hardcoded Cyan Shadows
**File:** `frontend/src/styles/premium-ui.css`  
**Evidence:** Lines use `rgba(34,211,238,0.5)` cyan shadows, `rgba(0,0,0,0.6)` black shadows, and `rgba(255,255,255,0.08)` highlights. Should use `--vf-accent-primary-glow`, `--vf-shadow-*` tokens.

### M-04: billing.css — Hardcoded Colors
**File:** `frontend/src/styles/billing.css`  
**Evidence:** Uses `hsla(var(--card-accent, 172 82% 46%), 0.16)` and hardcoded `rgba(1, 4, 12, 0.55)` — partially themed but not fully token-bound.

### M-05: Missing prefers-reduced-motion in login.css
**File:** `frontend/src/styles/login.css`  
**Previous Finding:** Design audit  
**Status:** STILL PRESENT — login.css has 0 `prefers-reduced-motion` blocks.

### M-06: Button Component — Hardcoded Colors via Variables but No Token System
**File:** `frontend/src/ui/Button.tsx`  
**Status:** PARTIALLY FIXED  
**Evidence:** Button now uses `--vf-*` CSS variable references (`bg-[var(--vf-color-text)]`, `text-[var(--vf-color-bg)]`) instead of hardcoded colors. However:
- "aurora" variant still uses hardcoded `rgba(124,92,255,0.35)` shadow
- "aurora" variant uses `aurora-bg` CSS class which is a hardcoded gradient
- Focus ring references `var(--aurora-2)` instead of `var(--vf-focus-ring)`

### M-07: Input/Textarea/Select — Missing aria-required, aria-invalid, Label Association
**Files:** `frontend/src/ui/Input.tsx`, `Textarea.tsx`, `Select.tsx`  
**Status:** UNCHANGED  
**Evidence:** 
- Input has `error` boolean prop but doesn't set `aria-invalid` when `error=true`
- No `aria-required` or `aria-describedby` for error messages
- No built-in label association (relies on consumers to wrap with `<label>`)
- Select lacks `aria-label` on the Trigger — relies on Radix default behavior

### M-08: ConfirmationDialog Exists — Verify All window.confirm() Replaced
**File:** `frontend/src/ui/ConfirmationDialog.tsx`  
**Status:** LIKELY FIXED  
**Evidence:** grep for `window.confirm` returns only the ConfirmationDialog's own comment. The `useConfirmDialog` hook is imported by 6+ components (AdminPanel, NovelWorkspaceV2, UserManagementPanel, VoicesWorkspace, useCharacterManagement, useCharacterLibrary). Previous finding was 7 window.confirm() instances — appears all have been replaced.

### M-09: Suspense Fallbacks Still Include null
**Finding:** `MainApp.tsx:625` — `<Suspense fallback={null}>`  
**Status:** PARTIALLY FIXED  
**Evidence:** One `<Suspense fallback={null}>` remains in MainApp.tsx line 625. Most other Suspense boundaries now use proper `RouteLoadingFallback` or `SkeletonShimmer` components (14+ proper fallbacks vs 1 null).

### M-10: Duplicate Sidebar System — V2RightPanel Patterning Hack
**Previous Finding:** Layout audit  
**Evidence:** V2RightPanel uses a complex prop-drilling pattern with 30+ props passed through the component. The `setV2RightPanelOpen`/`setV2DockStatus` state management is duplicated between MainApp.tsx and V2RightPanel.tsx.

### M-11: BrandLogo Uses text-slate-* Instead of Token Vars
**File:** Need to verify — previous audit finding  
**Status:** Likely STILL PRESENT (not re-verified in this audit cycle)

### M-12: process.env.NODE_ENV in Browser Code
**Files:**
- `src/components/ServiceWorkerRegistrar.tsx:18` — `process.env.NODE_ENV !== "production"`
- `src/components/DevCanonicalHostRedirect.tsx:9` — `process.env.NODE_ENV !== 'development'`
- `src/contexts/UserContext.tsx:46` — `process.env?.NODE_ENV === 'production'`
- `src/app/workspace/ResourceMonitor.tsx:8` — `process.env.NODE_ENV !== 'production'`
- `src/server/tts/userRateLimit.ts:33,58` — (server-side, acceptable)

---

## 4. LOW/INFO ISSUES (Nice to Have)

### L-01: 'use client' Directive Proliferation
**Finding:** 90+ files carry `'use client'` directive  
**Impact:** In React Router v7 with SSR, this is mostly a no-op marker from Next.js migration. Does not affect functionality but adds noise. Should evaluate which files genuinely need client-side-only features.

### L-02: Zustand Setter Boilerplate
**Finding:** All Zustand stores duplicate the `typeof x === 'function' ? x(prev) : x` pattern for every setter. `useBillingStore.ts` has 6 setters all with identical boilerplate.  
**Suggestion:** Create reusable `setter` utility: `const setter = <T>(set: (partial: Partial<T>) => void) => (value: T | ((prev: T) => T)) => set(typeof value === 'function' ? { [key]: value(prev) } : { [key]: value })`

### L-03: localStorage Direct Access in Some Places
**Finding:** `AppErrorBoundary.tsx` uses `window.localStorage` directly (line 110, etc.) instead of the `localStore.ts` abstraction.  
**Files to fix:** `AppErrorBoundary.tsx`, other non-store files that access localStorage directly.

### L-04: console.warn/error for Debug Logging
**Finding:** 30+ `console.warn` / `console.error` calls used for operational logging. These should ideally route through the telemetry system (`reportFrontendError`). Examples:
- `useAuthStore.ts:119,168` — signout/session failures
- `useCharacterStore.ts:121,140` — sync failures  
- Various service files — operational warnings

### L-05: Minimal Test Coverage
**Finding:** Only 2 test files found in `frontend/src/`:  
- `src/shared/ui/terminology.test.ts` — 6 simple tests  
- `src/app/errors/AppErrorBoundary.test.ts` — 1 test  
- `src/app/router/screenRouting.test.ts` — router tests  
No tests found for: stores, UI components, hooks, services, API layer.

### L-06: Server Code File Organization
**Finding:** Server-side code sits inside the `frontend/src/server/` directory when it should logically be in `workers/`. This is a migration pattern — server files handle proxying to backend workers.

### L-07: ChapterTokenGate — Export and Import Status
**Finding:** `frontend/src/features/monetization/ChapterTokenGate.tsx` is flagged by `knip` as potentially unused. It may be dead code on top of being a mock bypass.

### L-08: ResourceMonitor.tsx Uses Feature-Detect Pattern
**File:** `frontend/src/app/workspace/ResourceMonitor.tsx`  
**Finding:** Uses complex dual-read pattern for env vars (import.meta.env + process.env.NEXT_PUBLIC_*). This file is conditionally compiled via `VITE_ENABLE_RESOURCE_MONITOR`.

### L-09: Legacy Next.js Dev Scripts
**Finding:** `package.json` contains `dev:legacy`, `build:legacy`, `dev:legacy-webpack` scripts pointing to Next.js. The `run-next-dev-with-guard.mjs` script still exists in `frontend/scripts/`.

### L-10: Edge Runtime Incompatible Patterns
**Finding:** Some code patterns may not work in Cloudflare Workers edge runtime:
- `window.AudioContext` / `webkitAudioContext` access without guard
- `localStorage` usage in non-browser contexts (though `typeof window === 'undefined'` guards exist)
- `navigator.gpu` (WebGPU) access

---

## 5. PREVIOUSLY REPORTED ISSUES STATUS

### From FE Audit (20 findings)

| ID | Issue | Status | Evidence |
|----|-------|--------|----------|
| FE-001 | NEXT_PUBLIC_* env vars (30+ refs) | 🔶 PARTIALLY FIXED | 18 refs remain; vite.config.ts define shim exists |
| FE-002 | MainApp.tsx exhaustive-deps disabled | 🔴 STILL PRESENT | Line 1 disable still there |
| FE-003 | as any casts (187+) | 🔶 PARTIALLY FIXED | ~100 remain, down from 187 |
| FE-004 | catch(error: any) (35+) | 🔶 PARTIALLY FIXED | ~28 remain, many converted to `unknown` |
| FE-005 | process.env in browser code (14+) | 🔶 PARTIALLY FIXED | ~8 remain in browser code |
| FE-101 | AdminPanel.tsx ~3500 lines | 🔴 STILL PRESENT | Now ~4276 lines |
| FE-102 | NEXT_PUBLIC_* + process.env refs | 🔶 PARTIALLY FIXED | Mixed with VITE_* migration in progress |
| FE-103 | dangerouslySetInnerHTML without sanitization | 🔴 STILL PRESENT | 3+ sites, ReaderView + LandingPage |
| FE-104 | ReaderView.tsx ~2000 lines, inline styles | 🔴 STILL PRESENT | ~2100 lines, 6+ inline styles |
| FE-201 | _recycle/ dead code | ✅ FIXED | Directory does not exist |
| FE-202 | Stale closures | 🔶 PARTIALLY FIXED | Some hooks improved, MainApp still has file-level disable |
| FE-203 | Form components lack error messages | 🔴 STILL PRESENT | AuthPanel uses inline styles, Input lacks aria-invalid |
| FE-204 | Zustand setter boilerplate | 🔴 STILL PRESENT | All stores still use verbose pattern |
| FE-205 | Direct localStorage access | 🔶 PARTIALLY FIXED | Most use localStore.ts, AppErrorBoundary still direct |
| FE-206 | Legacy Next.js scripts | 🔴 STILL PRESENT | dev:legacy, build:legacy scripts remain |
| FE-207 | Thin provider architecture | ✅ FIXED | FullAppProviders, AppShellVisualBootstrap, etc. |
| FE-301 | UserContext re-renders | 🔶 PARTIALLY FIXED | Context still has many selectors but uses Zustand underneath |
| FE-302 | BillingStore import path | 🟢 NOT VERIFIED | Didn't verify in this cycle |
| FE-303 | Lazy-loading gaps | 🔶 PARTIALLY FIXED | More lazy imports added, MainApp still has null fallback |

### From Design Audit

| Issue | Status | Evidence |
|-------|--------|----------|
| Landing page --lp-* token drift | 🔴 STILL PRESENT | --lp-radius, --lp-bg-card still only in landing scope |
| Button hardcoded colors | 🔶 PARTIALLY FIXED | Uses CSS vars now, aurora variant still has hardcoded shadows |
| Auth shell hardcoded gradients | 🔴 STILL PRESENT | app-shell.css has hardcoded gradients in `.vf-auth-shell` |
| premium-ui.css hardcoded cyan shadows | 🔴 STILL PRESENT | rgba(34,211,238,...) still hardcoded |
| BrandLogo text-slate-* | 🟢 NOT VERIFIED | |
| Missing prefers-reduced-motion (login.css) | 🔴 STILL PRESENT | login.css has no motion preference block |

### From UX Audit

| Issue | Status | Evidence |
|-------|--------|----------|
| ChapterTokenGate mock-only | 🔴 STILL PRESENT | setTimeout mock at line 23 |
| window.confirm() instances (7) | ✅ FIXED | All replaced by ConfirmationDialog |
| Touch target violations (4) | 🟢 NOT VERIFIED | |
| Suspense null fallbacks (3) | 🔶 PARTIALLY FIXED | 1 remains (MainApp.tsx:625) |
| Missing inline form validation | 🔴 STILL PRESENT | Auth panel still uses inline styles for errors |

### From A11Y Audit

| Issue | Status | Evidence |
|-------|--------|----------|
| Muted text contrast (WCAG AA 4.2:1) | 🔶 PARTIALLY FIXED | Dark mode `#b7c5d8` on `#0a0e14` = ~10:1 ✓; light `#5f6f84` on `#f4f7fb` = ~4.5:1 ✓ (borderline AA) |
| Input/Textarea lack label association | 🔴 STILL PRESENT | No aria-label, aria-describedby, or aria-invalid |
| Button sizes < 44×44px | 🔴 STILL PRESENT | sm buttons = 32px (h-8), icon buttons = 40px (h-10 w-10) |
| Select lacks aria-label | 🔶 PARTIALLY FIXED | Radix provides some accessibility but no explicit aria-label |
| Dialog lacks initial focus management | ✅ FIXED | BillingModal has proper focus management |
| Skip-to-content link | 🔴 STILL PRESENT | Not found in root.tsx or app shell |

### From Performance Audit

| Issue | Status | Evidence |
|-------|--------|----------|
| Manual vendor chunking | ✅ FIXED | vite.config.ts has proper manualChunks |
| SSR enabled | ✅ FIXED | React Router v7 SSR configured |
| Bundle analysis | 🔶 PARTIALLY FIXED | Config exists, no evidence of regular runs |
| Lazy-loading gaps | 🔶 PARTIALLY FIXED | Many routes lazy, some heavy components still eager |

---

## 6. NEW ISSUES FOUND

### N-01: 5 Server Files Still Import from `next/server`
**Severity:** High  
**Files:** `src/server/studio/proxy.ts`, `src/server/publishing/service.ts`, `src/server/admin/service.ts`, `src/server/library/service.ts`, `src/shared/auth/apiAuthMiddleware.ts`  
**Details:** Files import `NextRequest` or `NextResponse` from `next/server` — these won't work if Next.js is ever fully removed from dependencies.

### N-02: Duplicate API Client in `src/api/`
**Severity:** Medium  
**Details:** `src/api/apiClient.ts` + `src/api/index.ts` duplicates the shared API layer in `src/shared/api/`. Only 1 consumer (`AdminDashboardV2.tsx`).

### N-03: 30+ `style={{}}` Inline Styles
**Severity:** Medium  
**Details:** Inline styles found in AudioPlayer (10+), AppErrorBoundary (8+), AuthPanel (5+), ReaderView (6+), WorkspaceTour, etc. Creates hydration risk with SSR.

### N-04: `process.env.NODE_ENV` in Browser Code
**Severity:** Medium  
**Details:** 4 files in browser bundle use `process.env.NODE_ENV` for environment checks. In Vite, this only works because of the `define` block in config.

### N-05: z-index Token System Not Followed
**Severity:** Medium  
**Details:** Despite `--z-*` token system (base:0 through tooltip:90), app components use values like `z-[52]`, `z-[100]`, `z-[102]`, `z-[9990]`-`z-[9997]`.

### N-06: Minimal Test Coverage
**Severity:** Medium  
**Details:** Only 3 test files found for the entire frontend. No tests for stores, critical UI components, hooks, or services.

### N-07: `ChapterTokenGate` — Both Mock Revenue AND Potentially Dead Code
**Severity:** Medium  
**Details:** knip flags `ChapterTokenGate.tsx` as potentially unused export, AND its implementation uses a setTimeout mock.

---

## 7. STRENGTHS — What's Working Well

- **Unified token system:** `tokens.css` consolidates all CSS variables from 4 former files (tokens, aurora-tokens, reader-tokens, brand-bridge). Well-organized with clear sections.
- **UI primitive components:** 27 components in `src/ui/` using Radix UI primitives with consistent styling. `Button`, `Dialog`, `Select`, `Input`, `Textarea`, `IconButton`, `ConfirmationDialog` — all use CSS variables.
- **Zustand stores:** Well-typed with clear interfaces. `useUiStore`, `useStudioStore`, `useAuthStore`, `useProfileStore` are properly structured with separation of concerns.
- **Theme/brand system:** 6 brand themes in `brandThemes.ts` with dark/light modes, SSR hydration pipeline, cookies for persistence. Sophisticated and well-implemented.
- **Error boundaries:** `AppErrorBoundary` at app level, `RouteErrorBoundary` at route level, `LandingErrorBoundary` for landing page. Global unhandled rejection handler.
- **Error telemetry:** `reportFrontendError` sends structured error payloads to backend. Sampling, severity normalization, best-effort delivery.
- **Auth system:** `useAuthStore` with proper error handling, better-auth integration, session management.
- **localStorage abstraction:** `localStore.ts` centralizes storage access with try/catch safety.
- **ConfirmationDialog:** Complete replacement for `window.confirm()` with proper accessibility.
- **Lazy loading:** Many heavy components (BillingCenter, AdminTabContent, VoicesWorkspace, WorkspaceModals) use `React.lazy()`.
- **DOMPurify lazy loading:** ReaderView correctly lazy-loads DOMPurify only when needed.
- **SSR theme pipeline:** Sophisticated cookie ↔ loader ↔ store hydration pipeline prevents theme flash.
- **Tailwind v4:** Migration to Tailwind v4 is complete with `@theme` block and proper `@import` structure.
- **Route Loading Fallback:** `RouteLoadingFallback` component with 3 variants (default, inline, panel) provides consistent loading UX.
- **Mobile responsiveness:** `MobileNavDrawer`, viewport-aware hooks (`useWorkspaceViewport`), proper collapse behavior.
- **Comprehensive workspace hooks:** Clear separation of concerns with `useWorkspaceHelpers`, `useStudioGenerate`, `useTtsRequest`, `useVoicePreview`, etc.

---

## 8. TOP 10 RECOMMENDATIONS (Priority Order)

| # | Action | Severity | Effort | Impact |
|---|--------|----------|--------|--------|
| 1 | **Replace ChapterTokenGate setTimeout mock with real server validation** | Critical | M | Revenue protection |
| 2 | **Split AdminPanel.tsx into feature-specific sub-components** | High | L | Maintainability, bundle size |
| 3 | **Complete NEXT_PUBLIC_* → VITE_* migration** | High | M | Clean env var convention |
| 4 | **Remove duplicate src/api/ client, migrate AdminDashboardV2 to shared API** | High | S | Reduce dead code |
| 5 | **Fix z-index token usage — replace hardcoded values with `--z-*` tokens** | High | M | Stacking context sanity |
| 6 | **Add skip-to-content link, fix form label associations, add aria-invalid** | High | S | WCAG AA compliance |
| 7 | **Split ReaderView.tsx into focused sub-components** | Medium | L | Maintainability |
| 8 | **Fix Server code — remove Next.js imports, use Cloudflare Workers handlers** | Medium | S | Migration completion |
| 9 | **Add prefers-reduced-motion to login.css, migrate remaining inline styles** | Medium | S | Accessibility |
| 10 | **Add test coverage for critical stores, hooks, and UI components** | Medium | L | Quality assurance |

---

## Audit Methodology

- **Code scanning:** grep_search for `as any`, `catch(error: any)`, `NEXT_PUBLIC_`, `process.env`, `import.meta.env`, `window.confirm`, `dangerouslySetInnerHTML`, `style={{`, `z-\[`, `z-index`, `Suspense`, `ErrorBoundary`, `eslint-disable`, `prefers-reduced-motion`, `aria-label`
- **File reading:** 40+ files read in full or partial across `src/`, `app/`, `ui/`, `styles/`, `features/`
- **Comparison:** Previous audit reports in `.audit/` and `IMPLEMENTATION_PLAN.md` used as baselines
- **Verification:** Terminals checked for `_recycle/` existence, script files inventoried

This report covers ALL 11 frontend domains: Code Quality, Design System, Layout/Responsive, UX, Accessibility, Performance, State Management, Data Flow, Forms, Observability, and Testing.
