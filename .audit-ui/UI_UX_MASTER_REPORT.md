# UI/UX Design Report — V-FLOW AI

**Date:** 2026-06-11T12:00:00.000Z
**Session:** master-20260611-full
**Overall UX Score:** 61 / 100

---

## Executive Summary

This UI/UX audit examined the V-FLOW AI application through four lenses: **user experience research**, **visual architecture**, **component design**, and **accessibility compliance**. The application shows a mature design system with a clear glass-morphism aesthetic, well-structured Radix UI primitives, and thoughtful motion vocabulary. However, several critical gaps prevent the UX from being production-ready.

### Key Findings by Domain

| Domain | Score | Critical Issues | High Issues |
|--------|-------|----------------|-------------|
| UX Research | 55/100 | 3 | 6 |
| Visual Architecture | 70/100 | 0 | 3 |
| Component Design | 65/100 | 1 | 4 |
| Accessibility | 55/100 | 5 | 4 |
| **Overall** | **61/100** | **9** | **17** |

### Top 5 Critical Issues

1. **Hidden scrollbars on all elements** (WCAG 4.1.3) — Global `scrollbar-width: none` on every element prevents Windows/Linux users from identifying scrollable content. This is the single most impactful fix.
2. **No skip-to-content link** (WCAG 2.4.1) — Root layout has `#main-content` target but no visible skip navigation link for keyboard users. Standard WCAG Level A violation.
3. **Auth redirect flow: 3+ hops before workspace** — Users go through login → auth-guard → onboarding → user-id-setup → workspace with no progress indication. High drop-off risk.
4. **Missing FormField molecule** — Input component has `error` prop but no associated label or error message rendering. Leads to inconsistent form labeling across the app.
5. **Glass surface contrast may fail WCAG AA** — Light mode glass panels (80% opacity) over light backgrounds with muted text (#5f6f84) likely fall below 4.5:1 contrast ratio.

---

## Design System Proposal

The existing design system has strong foundations but needs consolidation. The `tokens.css` system is comprehensive but contains duplicate shadow conventions and missing tokens.

### Current Strengths
- 4px base spacing grid fully defined in `@theme` block
- Comprehensive light/dark mode variable overrides
- Glass-morphism surfaces with blur, border, and opacity variables
- Three-tier elevation system (glass-1/2/3)
- Semantic colors for success/warning/error/info

### Consolidation Needed
- **Duplicate shadow systems**: `vf-shadow-*` and `shadow-vf-*` serve the same purpose
- **Missing `--vf-danger` token**: Referenced in `Button.tsx` but undefined in `tokens.css`
- **Dual variable naming**: `--vf-color-*` legacy alongside `--vf-*` shorthand — maintain both for backward compat but standardize forward
- **`--aurora-2` ambiguity**: Used in focus rings but not clearly defined in the variable cascade

### Proposed Token Architecture

```
Brand Colors → Primary/Secondary/Tertiary → Token Palette → CSS Variables → Tailwind @theme
                                                                    ↓
                                                              Components
```

See `.audit-ui/artifacts/design-tokens.css` for the complete proposed token file.

---

## Component Inventory & Gaps

### Existing UI Primitives (src/ui/)

| Component | Type | Lines | Radix | Status |
|-----------|------|-------|-------|--------|
| Button | Atom | ~100 | ✗ | ✅ Good (motion/react integration) |
| Input | Atom | ~45 | ✗ | ⚠️ Missing error message rendering |
| Badge | Atom | ~55 | ✗ | ⚠️ Color-only semantics |
| Avatar | Atom | ~70 | ✗ | ⚠️ Alt text fallback issue |
| Switch | Atom | ~55 | ✅ Radix | ✅ Good |
| Dialog | Molecule | ~75 | ✅ Radix | ✅ Good (focus trap, escape) |
| Select | Molecule | ~90 | ✅ Radix | ✅ Good |
| Tabs | Molecule | ~70 | ✅ Radix | ✅ Good |
| Tooltip | Molecule | ~55 | ✅ Radix | ✅ Good |
| Popover | Molecule | ~55 | ✅ Radix | ✅ Good |
| Sheet | Molecule | ~85 | ✗ (Vaul) | ⚠️ Focus trap verification needed |
| Card | Molecule | ~48 | ✗ | ✅ Good (glass elevation) |
| EmptyState | Molecule | ~45 | ✗ | ✅ Good |
| Skeleton | Atom | ~40 | ✗ | ✅ Good (aria-live) |
| Spinner | Atom | ~35 | ✗ | ✅ Good (aria-label) |

### Missing Critical Components

| Component | Priority | Why |
|-----------|----------|-----|
| SkipToContent | **HIGH** | WCAG 2.4.1 Level A violation — currently missing |
| FormField | **HIGH** | No standardized label + input + error pattern |
| NavigationBar | **HIGH** | App shell has no visible nav component |
| PageHeader | **HIGH** | No breadcrumbs, consistent titles, or action areas |
| ProgressStepper | **HIGH** | Onboarding and multi-step flows need it |
| DropdownMenu | **HIGH** | Context menus missing (Radix primitive available) |
| SearchBar | MEDIUM | Global search with autocomplete |
| DataTable | MEDIUM | Tabular data display for admin/billing |
| ToastNotification | MEDIUM | AppToaster exists but needs Radix Toast standard |

See `.audit-ui/artifacts/component-specs.md` for detailed specifications.

### Component Concerns

- **Large components**: `AdminPanel.tsx` (200+ lines), `AudioPlayer.tsx` (150+), `MarketingLanding.tsx` (300+) — should be split into sub-components
- **Duplicated concerns**: `Button`/`IconButton` share styling; `Dialog`/`ConfirmationDialog` overlap; `MarketingLanding`/`MarketingLandingV2` compete
- **Custom slider**: `Slider.tsx` should use `@radix-ui/react-slider` for accessibility
- **Motion inconsistency**: Motion vocabulary defined in `motion.ts` but components may import framer-motion directly

---

## Accessibility Violations (by Severity)

### Level A Violations (must fix — WCAG legal minimum)

| WCAG | Component | Issue | Priority |
|------|-----------|-------|----------|
| 2.4.1 | Root layout | No skip-to-content link | CRITICAL |
| 1.1.1 | Avatar | Empty alt text for non-decorative images | MEDIUM |
| 2.1.1 | Sheet (Vaul) | Focus trap verification needed | HIGH |
| 1.3.1 | Input/Form fields | Error messages not associated via aria-describedby | HIGH |
| 1.4.1 | Badge | Color-only semantics (no icon/text prefix) | MEDIUM |
| 2.2.1 | AppToaster | Auto-dismiss without pause control | MEDIUM |
| 2.4.3 | App shell | Focus order may include decorative background | MEDIUM |
| 3.2.2 | AuthGuard | Unexpected redirect without warning | MEDIUM |

### Level AA Violations (should fix — compliance target)

| WCAG | Component | Issue | Priority |
|------|-----------|-------|----------|
| 1.4.3 | Glass surfaces (light) | Text-muted over glass likely < 4.5:1 | HIGH |
| 1.4.3 | Glass surfaces (dark) | Text-muted over dark glass marginal | MEDIUM |
| 1.4.3 | Button aurora | Gradient background contrast | MEDIUM |
| 2.4.7 | Custom interactive | Non-focusable interactive elements | MEDIUM |
| 1.4.4 | Global | Text zoom support verification | MEDIUM |
| 4.1.3 | Global | Hidden scrollbars on all elements | CRITICAL |

### Passes (already compliant)

- ✅ Tooltip: Radix Tooltip with proper keyboard invocation
- ✅ Dialog: Radix Dialog with focus trap and escape dismissal
- ✅ Popover: Radix Popover with keyboard and click-outside dismissal
- ✅ Tabs: Radix Tabs with arrow key navigation
- ✅ Select: Radix Select with keyboard navigation and type-ahead
- ✅ Focus-visible: Global 2px outline style defined
- ✅ Reduced motion: Framer Motion respects `prefers-reduced-motion`
- ✅ Skeleton/Spinner: `role="status"` and `aria-label` present
- ✅ RouteErrorBoundary: `role="alert"` and `aria-live="assertive"`
- ✅ RouteLoadingFallback: `aria-live="polite"`
- ✅ AuthGuard loading: `role="status"` with descriptive label

---

## User Flow Scores

| Flow | Score | Critical Frictions |
|------|-------|-------------------|
| Sign Up → Onboarding → Workspace | **55/100** | 3+ redirects, no progress indicator |
| Create/Import Novel | **60/100** | Primary action buried in catchall |
| Reading Flow | **50/100** | Dual reader routes, no chapter navigation |
| Settings/Preferences | **65/100** | Scattered settings surfaces |
| Upgrade/Billing | **45/100** | No usage prompts, no loading states |

---

## Diagrams

### Site Map

```mermaid
graph TD
  Landing["/ (Landing / SSR)"] --> Login["/app/login"]
  Landing --> Legal["/legal"]
  Landing --> LegalSlug["/legal/:slug"]
  Login --> AuthGuard

  subgraph "App Shell"
    AuthGuard --> Onboarding["/app/onboarding"]
    AuthGuard --> UserIdSetup["/app/user-id-setup"]
    AuthGuard --> Dashboard["/app (Account)"]
    AuthGuard --> Profile["/app/profile"]
    AuthGuard --> ReaderV1["/app/library/:bookId/read"]
    AuthGuard --> ReaderV2["/app/reader-v2"]
    AuthGuard --> Workspace["/app/*"]
  end

  Landing --> Billing["/billing"]
  Landing --> Library["/library (SSR)"]
  Library --> ReaderV1
```

### UX Friction vs Impact

```mermaid
quadrantChart
    title UX Friction vs User Impact
    x-axis Low Friction --> High Friction
    y-axis Low Impact --> High Impact
    quadrant-1 "Fix Immediately"
    quadrant-2 "Monitor"
    quadrant-3 "Low Priority"
    quadrant-4 "Optimize Later"
    "Hidden scrollbars": [0.85, 0.90]
    "No skip-to-content": [0.10, 0.95]
    "Auth 3+ redirect hops": [0.75, 0.85]
    "No FormField": [0.65, 0.80]
    "Incomplete loading states": [0.60, 0.85]
    "Workspace catchall 404s": [0.80, 0.70]
    "Glass contrast": [0.45, 0.70]
    "No ProgressStepper": [0.70, 0.75]
    "No breadcrumbs": [0.40, 0.60]
    "Dual reader routes": [0.60, 0.40]
    "Generic page titles": [0.30, 0.50]
    "No usage/upgrade prompts": [0.50, 0.65]
    "Command palette hidden": [0.55, 0.30]
    "Badge color-only": [0.20, 0.35]
    "Avatar alt text": [0.15, 0.25]
```

---

## Implementation Roadmap

```mermaid
gantt
    title UI/UX Implementation Plan
    dateFormat  YYYY-MM-DD
    axisFormat  %b %d

    section Phase 1 — Critical A11y (Week 1)
    Skip-to-content link        :a11y1, 2026-06-15, 1d
    FormField molecule          :a11y2, after a11y1, 2d
    Input aria-describedby      :a11y3, after a11y2, 1d
    Remove global scrollbar hide :a11y4, after a11y1, 1d
    Vaul focus trap verification :a11y5, after a11y1, 1d

    section Phase 2 — UX Flow (Week 2)
    ProgressStepper component   :ux1, after a11y2, 2d
    PageHeader + Breadcrumbs    :ux2, after ux1, 2d
    NavigationBar component     :ux3, after ux2, 2d
    Consistent loading states   :ux4, after ux3, 2d

    section Phase 3 — Design Tokens (Week 3)
    Consolidate shadow systems  :dt1, after ux4, 1d
    Add missing tokens          :dt2, after dt1, 1d
    Glass contrast review       :dt3, after dt2, 2d

    section Phase 4 — Components (Week 3-4)
    DropdownMenu (Radix)        :comp1, after ux3, 2d
    SearchBar component         :comp2, after comp1, 2d
    DataTable component         :comp3, after comp2, 2d

    section Phase 5 — Cleanup (Week 4)
    Consolidate landing versions :clean1, after comp3, 2d
    Resolve dual reader routes   :clean2, after clean1, 2d
    Update all page titles       :clean3, after clean2, 1d
    Auth redirect UX improvement :clean4, after clean1, 1d
```

## Priority Matrix

| Priority | Items | Effort | Impact |
|----------|-------|--------|--------|
| **P0 — Now** | Skip nav, FormField, scrollbar, glass contrast | 3-5 days | WCAG compliance, usability |
| **P1 — This sprint** | ProgressStepper, PageHeader, NavigationBar, loading states | 4-6 days | Navigation UX, onboarding flow |
| **P2 — Next sprint** | Shadow tokens, DropdownMenu, SearchBar, page titles | 3-4 days | Design consistency, power users |
| **P3 — Backlog** | Landing consolidation, dual reader, Toast, DataTable | 5-7 days | Code cleanup, feature parity |

---

## Artifacts Produced

| File | Description |
|------|-------------|
| `.audit-ui/design-brief.json` | Design brief context ledger |
| `.audit-ui/reports/ux-researcher.json` | UX research: pages, journeys, scores |
| `.audit-ui/reports/visual-architect.json` | Visual token system audit & proposal |
| `.audit-ui/reports/component-designer.json` | Component inventory & missing specs |
| `.audit-ui/reports/accessibility-auditor.json` | WCAG 2.1 AA compliance audit |
| `.audit-ui/artifacts/design-tokens.css` | Proposed CSS variable token file |
| `.audit-ui/artifacts/component-specs.md` | Detailed specs for 9 missing components |
| `.audit-ui/artifacts/diagrams.md` | 7 mermaid diagrams (site map, journey, component tree, tokens, a11y, friction, gantt) |
| `.audit-ui/UI_UX_MASTER_REPORT.md` | This report — synthesis of all agents |
