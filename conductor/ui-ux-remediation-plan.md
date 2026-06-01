# SaaS UI/UX Remediation Plan

## Objective
Address the visual appearance, accessibility, performance, and truth integrity issues identified in the Deep Audit of the V-Flow AI SaaS application.

## Background & Motivation
The application features a high-end "Always On Display" (AOD) aesthetic with glassmorphism and motion. However, an audit revealed underlying technical debt: missing ARIA attributes, hardcoded hex values causing "token drift", bloated CSS gradients affecting performance, a misconfigured Service Worker breaking offline capabilities, and hardcoded "stub" metrics in the Admin Dashboard. This plan structures the remediation into isolated phases to ensure stability during execution.

## Scope & Impact
- **Accessibility:** Keyboard support and screen reader labels for core library and player components.
- **Design System:** Enforce CSS variable tokens (e.g., `var(--vf-bg)`) over hardcoded hex values (e.g., `#0a0e14`).
- **Performance:** Correct Service Worker cache routes and reduce CSS bundle size by simplifying complex gradients.
- **Backend/Truth Logic:** Replace decorative admin metrics and hardcoded plan limits with real data sources.

## Phased Implementation Plan

### Phase 1: Accessibility & Design Tokens (UI Polish)
**Goal:** Fix immediate UX blockers and enforce the design system.
1. **BookCard.tsx (`frontend/src/features/library/components/BookCard.tsx`)**:
   - Add `tabIndex={0}` and an `onKeyDown` handler to the main card div to allow keyboard navigation (Enter/Space to select).
   - Add `aria-label="Add to favorites"` to the heart button.
   - Replace the hardcoded `bg-[#0a0e14]` with `bg-[color:var(--vf-bg)]`.
2. **Button.tsx (`frontend/src/components/Button.tsx`)**:
   - Fix the contrast issue in the `cyan` button variant by adjusting the text color to a higher contrast value (e.g., dark text on bright cyan or a darker cyan background).
3. **AudioPlayer.tsx (`frontend/src/components/AudioPlayer.tsx`)**:
   - Add `aria-label="Seek playback"` and `aria-label="Adjust volume"` to the respective slider components.

### Phase 2: Performance (Service Worker & CSS)
**Goal:** Restore caching and reduce GPU overdraw.
1. **Service Worker (`frontend/public/sw.js`)**:
   - Update the stale-while-revalidate route matcher from `/_next/static/` to `/assets/` to correctly cache Vite build artifacts.
2. **App Shell CSS (`frontend/src/styles/app-shell.css`)**:
   - Audit and simplify the complex radial/linear gradients in `.vf-live-wallpaper` and `.vf-app-shell` to reduce GPU overdraw, potentially falling back to CSS composite images if necessary.

### Phase 3: Backend Logic (Admin Metrics & Truth)
**Goal:** Ensure the platform reflects actual usage data.
1. **Admin Service (`frontend/src/server/admin/service.ts`)**:
   - Remove the hardcoded `PLAN_META` object (specifically the `2_000_000` limit for Scale).
   - Import and utilize `SUBSCRIPTION_PLANS` from `shared/plans.ts` as the single source of truth for plan entitlements.
2. **Admin API (`frontend/app/routes/api.v2.admin.ts`)**:
   - Locate the `/dashboard/summary` endpoint returning `{ health: { ... 0 }, support: { ... 0 } }`.
   - Update the logic to perform basic database counts or aggregations to return real system data.

## Verification
- **A11y:** Verify `BookCard` is keyboard focusable and screen readers announce the sliders and favorite buttons.
- **Tokens:** Search the codebase for `#0a0e14` and `#` to ensure no hardcoded styles remain in core components.
- **Caching:** Build the app and verify via Chrome DevTools that `/assets/` are successfully cached by the Service Worker.
- **Truth:** Load the admin dashboard and verify metrics reflect database counts, and Scale plan limits match `shared/plans.ts`.