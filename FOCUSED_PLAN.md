# Focused Implementation Plan — Phases A, B, C

> **Generated:** 2026-06-07 from final Phase 5 audit (80.1/100, 146 findings)
> **Goal:** Push score from 80.1 to 88+ across 3 focused phases
> **Pattern:** 5 implementation subagents per phase → 2 audit subagents → fix errors → next phase

## Current State (Post-Phase 5)

| Domain | Score | Findings | Target |
|--------|-------|----------|--------|
| UX | 86 | 20 | 90+ (done) |
| Perf | 86 | 25 | 90+ (done) |
| Truth | 85 | 24 | 90+ (done) |
| Visuals | 77 | 22 | 85+ |
| Themes | 77 | 18 | 85+ |
| Responsive | 78 | 20 | 85+ |
| Layout | 68 | 17 | 78+ |

## Remaining 146 Findings — Top Opportunities

| Finding | Impact | Effort | Phase |
|---------|--------|--------|-------|
| root.tsx body hardcodes `className="vf-theme-dark"` ignoring resolvedTheme | +8 pts Themes | trivial | A |
| 13 min-h-screen across 8 files (iOS 100vh bug) | +5 pts Layout + Responsive | trivial | A |
| root.tsx:223 body class should use `data-vf-resolved-theme` | +5 pts Themes | trivial | A |
| ~149 inline hex values bypassing tokens | +5 pts Visuals | medium | B |
| Sub-12px font sizes (8px, 9px, 10px, 11px in novel-dashboard) | +3 pts Layout + Visuals | trivial | B |
| 414 remaining bg-white in TSX (Phase 5 migrated 60) | +3 pts Themes | small | B |
| Duplicate @keyframes in AppErrorBoundary + WorkspaceLoadingShell | +2 pts Visuals | trivial | B |
| Icon stroke width inconsistency (1.8px to 3px) | +2 pts Visuals | medium | B |
| 13 min-h-screen remaining across 8 files (same as above) | +3 pts Layout + Responsive | trivial | A |
| LiveWallpaper bypasses canvasScheduler (2-loop race) | +2 pts Perf | small | C |
| CanvasWallpaper lacks FPS cap (60fps vs 24fps target) | +1 pts Perf | trivial | C |
| Missing prefers-reduced-motion in premium-ui.css | +1 pts Visuals | trivial | B |

## Phase A — Theme + Layout Foundation (Day 1)

**Goal:** Fix the single most impactful theme bug + all remaining 100vh issues.
**Expected impact:** +6-8 points (Themes 77→85+, Layout 68→75+, Responsive 78→85+)

### 5 Subagents

| # | Role | Target Files | Change |
|---|------|-------------|--------|
| 1 | `theme-fix` | `frontend/app/root.tsx` | Replace `className="vf-theme-dark"` with `className={data.vfResolvedTheme === 'dark' ? 'vf-theme-dark' : 'vf-theme-light'}` — use the resolved theme from loader |
| 2 | `layout-100dvh` | 8 files with min-h-screen | Replace `min-h-screen` with `min-h-[100dvh]` in: root.tsx body, HistoryPage.tsx (4 sites), BillingSurface.tsx (2), ReaderShellV2.tsx (2), LegalCenter.tsx, LandingErrorBoundary.tsx, FuturisticAuthScreen.tsx, auth-guard.tsx |
| 3 | `theme-system` | `frontend/index.html`, `frontend/app/root.tsx` | Add FOUC-blocking inline script in `<head>` to read cookie and set data-vf-resolved-theme BEFORE first paint; verify forced-colors media query |
| 4 | `layout-density` | `frontend/src/features/landing/`, dashboard components | Cap hero section height, tighten sidebar spacing, reduce vertical whitespace |
| 5 | `quick-wins` | Various | Fix any remaining text-[10px] in novel-dashboard, fix premium-ui.css missing prefers-reduced-motion, extract duplicate keyframes |

### 2 Audit Subagents (after Phase A)

| # | Audit Domain | Task |
|---|-------------|------|
| A1 | `ui-themes` | Verify root.tsx body class fix, FOUC script works, no regressions |
| A2 | `ui-layout` + `ui-responsive` | Verify 100dvh fixes, no new layout breakage, typecheck + build pass |

## Phase B — Visual Polish (Day 2)

**Goal:** Migrate remaining inline hex to tokens, fix sub-12px fonts, extract keyframes.
**Expected impact:** +5-7 points (Visuals 77→85+, Themes 77→82+)

### 5 Subagents

| # | Role | Target Files | Change |
|---|------|-------------|--------|
| 1 | `hex-migration-1` | Top 10 worst offender files | Replace inline hex → tokens (bg-[#xxx] → bg-vf-surface, text-[#xxx] → text-vf-text, etc.) |
| 2 | `hex-migration-2` | Next 10 worst offender files | Same pattern as above |
| 3 | `font-fixes` | novel-dashboard.tsx + other sub-12px files | Replace text-[8px], text-[9px], text-[10px], text-[11px] with text-xs where safe; keep where legally required |
| 4 | `keyframes-extract` | AppErrorBoundary.tsx, WorkspaceLoadingShell.tsx, globals.css | Extract inline @keyframes to shared CSS; remove duplicates |
| 5 | `icon-shadow-consistency` | Component files | Normalize icon stroke widths to 1.5px; replace raw shadow hex with token shadows |

### 2 Audit Subagents (after Phase B)

| # | Audit Domain | Task |
|---|-------------|------|
| B1 | `ui-visuals` | Verify hex migration didn't break light mode, keyframes extracted, font sizes ≥12px |
| B2 | `ui-perf` | Verify no new performance regressions from token changes, CSS bundle size |

## Phase C — Final Cleanup + Truth (Day 3)

**Goal:** Close remaining low-hanging fruit, verify all fixes, final comprehensive audit.
**Expected impact:** +3-5 points (push all domains to 85+)

### 5 Subagents

| # | Role | Target Files | Change |
|---|------|-------------|--------|
| 1 | `canvas-final` | LiveWallpaper.tsx, CanvasWallpaper.tsx | Route LiveWallpaper through useCanvasGating (fix 2-loop race); add FPS cap to CanvasWallpaper |
| 2 | `dead-code` | Various | Final dead code pass: remove unused imports, unused variables, unused CSS classes |
| 3 | `console-cleanup` | Various | Remove any remaining console.log in prod code; ensure all kept ones have `// kept for prod error visibility` comment |
| 4 | `mock-data-sweep` | Various | Final sweep for any remaining mock data, placeholder text, TODO comments in user-facing text |
| 5 | `typecheck-build` | N/A | Run full typecheck + build, fix any pre-existing errors that were deferred |

### 2 Audit Subagents (after Phase C)

| # | Audit Domain | Task |
|---|-------------|------|
| C1 | `ui-truth` + `ui-ux` | Final truth sweep: mock data, dead code, console.log, broken flows |
| C2 | COMPREHENSIVE | Run ALL 7 domain audits, aggregate, present final score |

## Expected Final Score

| Phase | Start | End | Δ |
|-------|-------|-----|---|
| A (Theme + Layout) | 80.1 | ~86 | +6 |
| B (Visual Polish) | ~86 | ~89 | +3 |
| C (Final Cleanup) | ~89 | ~91 | +2 |
| **Total** | **80.1** | **~91** | **+11** |

## Execution Order

```
Phase A (5 subagents) → Phase A audit (2 subagents) → fix errors
Phase B (5 subagents) → Phase B audit (2 subagents) → fix errors
Phase C (5 subagents) → Phase C audit (2 subagents) → final score
```

Total subagent invocations: 15 + 6 = 21
Estimated wall-clock: 3 days (1 day per phase)
