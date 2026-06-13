# Frontend Audit Report

**Date:** 2026-06-11T12:00:00.000Z
**Session:** master-20260611-full
**Overall Frontend Score:** 70 / 100

## Domain Scores

| Domain | Score | Top Issue |
|--------|-------|-----------|
| Components | 62 | ReaderView.tsx is a 2720-line god component; zero React.memo usage across 68 components |
| Routing | 78 | Most SSR pages lack loaders; auth route structure needs consolidation |
| State | 65 | 10/12 stores missing persist middleware; auth store holds server state inappropriately |
| Bundle | 78 | Missing vendor-react chunk; motion (72KB) and lucide-react (45KB) are heavy |
| Accessibility | 70 | Missing skip-to-content link; div onClick handlers lack keyboard support |
| TypeScript | 70 | 87+ `as any` usages; admin pages heavily type-unsafe with AnyRecord pattern |

---

## Critical Issues (fix now)

### C1 — God Component: ReaderView.tsx (2720 lines)
**File:** `frontend/src/features/library/components/ReaderView.tsx`
**Fix:** Split into 5 focused modules:
- `ReaderShell.tsx` — layout and orchestration (~100 lines)
- `TokenRenderer.tsx` — text token positioning and rendering (~400 lines)
- `AudioChunkManager.tsx` — TTS audio playback chunk orchestration (~300 lines)
- `ChapterNavigator.tsx` — chapter nav + scroll sync (~150 lines)
- `ReaderToolbar.tsx` — settings, speed, bookmarks (~100 lines)

### C2 — 87+ `as any` Type Escapes
**Files:** `server/admin/service.ts` (40+), `AdminSafetyPage.tsx` (10+), `AdminOpsPage.tsx` (8+), `AdminMoneyPage.tsx` (8+), `MainApp.tsx` (5+), `Visualizer.tsx` (4), `LiveWallpaper.tsx` (5)
**Fix:** 
- Add Zod schemas for all admin API endpoints → `z.infer<typeof AdminResponseSchema>`
- Remove `AnyRecord` type alias in `server/admin/service.ts` — use union of typed interfaces
- Replace `as any` with proper typed imports

### C3 — Server State in Zustand (auth + profile)
**Files:** `src/features/auth/stores/useAuthStore.ts`, `src/features/profile/stores/useProfileStore.ts`
**Fix:** Move user session, entitlements, and profile data from Zustand to React Router loaders. Use `useLoaderData()` on root route for user session, making it available for SSR and eliminating flash of unauthenticated content.

### C4 — Missing Persist Middleware (10/12 stores)
Affected: `useStudioStore`, `studioStore (v2)`, `useRuntimeStore`, `readerStore`, `settingsStore`, `useAssistantStore`, `useBillingStore`, `useAudioStore`, `useCharacterStore`
**Fix:** Add `persist` middleware to:
- `settingsStore` — appearance/audio/defaults must survive reload
- `useBillingStore` — coupon code and pack selection
- `useUiStore` — theme preferences (already partially handled via cookies, add Zustand persist as fallback)

---

## High Priority Issues (fix this week)

### H1 — 0 React.memo on Pure Components
5+ pure presentation components (`BookCard`, `GenerationIndicator`, `BottomTabBar`, `PageTransitions`, `GoogleDriveIcon`) re-render on every parent render. Add `React.memo` with shallow equality.

### H2 — Inline Arrow Functions in JSX
5+ instances in admin pages (`AdminOpsPage`, `AdminSafetyPage`, `AdminPanel`) create new closures every render. Wrap in `useCallback` or extract to component methods.

### H3 — Missing ErrorBoundary on library.tsx route
**File:** `frontend/app/routes/library.tsx`
**Fix:** Add `export function ErrorBoundary() { return <RouteErrorBoundary /> }`

### H4 — Admin Pages Need Zod-Typed API Responses
**Files:** `AdminSafetyPage.tsx`, `AdminOpsPage.tsx`, `AdminMoneyPage.tsx`
Each file casts entire fetch responses with `as any`. Create dedicated Zod schemas for every admin endpoint.

### H5 — Missing devtools Middleware (11/12 stores)
Only `useUiStore` and `useAuthStore` have devtools. Add `devtools()` to all stores for production debugging.

### H6 — Bundle: Missing vendor-react chunk
**File:** `vite.config.ts` `manualChunks`
**Fix:** Add rule: `if (id.includes('react') || id.includes('react-dom') || id.includes('react-router')) return 'vendor-react'`

---

## Medium Priority Issues

### M1 — Route Structure: app/login outside app/ namespace
`/app/login` sits at top level of route config while all other app routes are under `/app/*`. Move login into the app shell layout and conditionally render based on auth state.

### M2 — Non-null Assertions (14 instances)
Safe only when preceding guard exists. Fix unsafe cases:
- `voice!.id` / `voice!.accent` in `StudioShellV2.tsx` — guard with optional chaining
- `planRow!.name` in `billing/service.ts` — check for null before assertion
- `match[1]!` in `audioTagParser.ts` — guard with early return

### M3 — Split useUiStore into Theme + Layout
With 16 keys, `useUiStore` mixes themes, branding, layout, and UI state. Create `useThemeStore` (theme, brand, motion, fontScale, staticMode) and `useLayoutStore` (sidebar, tabs, modals, viewport).

### M4 — Accessibility: Skip-to-content Link
Add skip link as first focusable element in root layout:
```tsx
<a href="#main-content" className="sr-only focus:not-sr-only ...">Skip to content</a>
```

### M5 — Responsive Design Verification
`StudioControlsPanel.tsx` (1261 lines) has significant desktop-first assumptions. Verify mobile breakpoints and touch targets (min 44x44px).

---

## Low Priority Issues

### L1 — Prop Drilling (3 instances)
`onToast`/`onRefreshEntitlements` drilled through 4+ levels in admin pages. Use a context provider instead.

### L2 — import.meta.env Usage (5 instances)
All current usages are for public config values (API URLs, feature flags) — acceptable. Verify no new env vars are added without VITE_ prefix convention.

### L3 — Router Structure: Dual Reader Entry Points
Two reader routes (`/reader/*` and `/app/reader/*`) co-exist with no redirect. Consolidate into single route tree.

### L4 — Missing @ts-ignore / @ts-expect-error Comments
No suppress comments found — excellent discipline. Maintain this standard.

---

## Mermaid: Issue Severity Map

```mermaid
quadrantChart
    title Issues: Severity vs Effort to Fix
    x-axis Easy --> Hard
    y-axis Low Severity --> High Severity
    quadrant-1 "Fix Now"
    quadrant-2 "Plan"
    quadrant-3 "Defer"
    quadrant-4 "Quick Wins"
    "God Component: ReaderView (2720 lines)": [0.85, 0.90]
    "87+ as any type escapes": [0.75, 0.85]
    "Server state in Zustand (auth)": [0.65, 0.80]
    "Missing persist middleware (10/12 stores)": [0.35, 0.75]
    "0 React.memo usage": [0.20, 0.60]
    "Inline arrow functions": [0.15, 0.55]
    "Missing ErrorBoundary (library.tsx)": [0.10, 0.65]
    "Missing vendor-react chunk": [0.25, 0.50]
    "Missing devtools middleware (11/12 stores)": [0.15, 0.45]
    "Non-null assertions (14 instances)": [0.30, 0.50]
    "Split useUiStore": [0.50, 0.55]
    "Skip-to-content link": [0.05, 0.60]
    "Prop drilling (onToast)": [0.35, 0.40]
    "Dual reader entry points": [0.40, 0.30]
```

## Fix Roadmap

```mermaid
gantt
    title Frontend Fix Plan (4-week sprint)
    dateFormat  YYYY-MM-DD
    axisFormat  %b %d
    
    section Critical (Week 1)
    C1-Split ReaderView.tsx into 5 modules    :2026-06-15, 5d
    C2-Replace 87+ as any with typed interfaces :2026-06-15, 4d
    C3-Move auth state to loaders              :2026-06-17, 3d
    C4-Add persist middleware to stores        :2026-06-15, 2d
    
    section High (Week 2)
    H1-Add React.memo to pure components       :2026-06-22, 2d
    H2-Wrap inline callbacks in useCallback     :2026-06-22, 1d
    H3-Add ErrorBoundary to library.tsx         :2026-06-22, 0.5d
    H4-Zod schemas for admin API responses      :2026-06-23, 3d
    H5-Add devtools middleware to stores        :2026-06-24, 1d
    H6-Add vendor-react chunk in manualChunks   :2026-06-22, 0.5d
    
    section Medium (Week 3)
    M1-Consolidate route structure              :2026-06-29, 2d
    M2-Fix unsafe non-null assertions           :2026-06-29, 1d
    M3-Split useUiStore into 2 stores           :2026-06-30, 2d
    M4-Add skip-to-content link                 :2026-07-01, 0.5d
    
    section Low (Week 4)
    L1-Replace prop drilling with Context        :2026-07-06, 1d
    L3-Consolidate reader entry points           :2026-07-06, 1d
```

---

## Component Health Summary

| Metric | Count | Healthy Threshold | Status |
|--------|-------|-------------------|--------|
| Components >200 lines | 12 | 0 | ❌ HIGH |
| Components >500 lines | 8 | 0 | ❌ CRITICAL |
| React.memo usage | 0 | >20% of pure components | ❌ MISSING |
| useCallback usage | 27 | Moderate | ⚠️ LOW |
| useMemo usage | 14 | Moderate | ⚠️ MEDIUM |
| Lazy-loaded routes | 1 | All heavy routes | ⚠️ PARTIAL |
| ErrorBoundary on routes | 14/15 pages | All routes | ⚠️ 1 MISSING |
| Aria-label on interactive | ~60% coverage | 100% coverage | ⚠️ PARTIAL |
| `as any` count | 87+ | < 10 | ❌ HIGH |
| Non-null assertions | 14 | 0 | ⚠️ MEDIUM |
| Typecheck errors | 0 | 0 | ✅ PASS |
| Stores with devtools | 2/12 | All | ❌ MISSING |
| Stores with persist | 2/12 | UI/persistent state | ❌ MISSING |
| Strict TS flags | 5/6 enabled | 6/6 | ⚠️ 1 MISSING |
