# CSS + Frontend + Shell Deep Audit — Full Fix Plan

**Date:** 2026-06-12
**Goal:** Fix all 46 issues from the audit without altering the visual appearance of landing pages or the login page.
**Constraint:** Do NOT modify `login.css`, `MarketingLanding.css`, `landing-css-parts/*`, or any component's visual styling for landing/login.

---

## 🚫 NO-TOUCH FILES (visual of landing/login — do not modify)

| File | Reason |
|------|--------|
| `frontend/src/styles/login.css` | Login page visual — ~50 hardcoded colors, but user wants no visual change |
| `frontend/features/landing/MarketingLanding.css` | Landing page visual with --lp-* system |
| `frontend/features/landing/landing-css-parts/*` | Landing page CSS parts |
| `frontend/src/features/landing/MarketingLandingV2.css` | Landing v2 visual |
| `frontend/src/features/landing/*.tsx` | Landing components — no visual changes |
| `frontend/src/components/auth/*.tsx` | Auth/login panel components — no visual changes |
| `apps/landing/src/features/landing/*` | Landing copies — keep as-is |

---

## Phase 1 — 🔴 Security (Do First)

### P1.1 Remove hardcoded admin passwords

**Files:** `scripts/reset-admins.ts`, `scripts/seed-admin.ts`, `scripts/seed-admin-better-auth.ts`
**Fix:** Move password to environment variable with no default fallback. Use `process.env.ADMIN_PASSWORD` and error if not set.
**Effort:** 15 min

#### `scripts/reset-admins.ts` (line 115):
```ts
// CHANGE:
const hashedPassword = await bcrypt.hash('rease1999', 10);
// TO:
const adminPassword = process.env.ADMIN_PASSWORD;
if (!adminPassword) {
  console.error('ADMIN_PASSWORD environment variable is required');
  process.exit(1);
}
const hashedPassword = await bcrypt.hash(adminPassword, 10);
```

#### `scripts/seed-admin-better-auth.ts` (line ~48):
```ts
// CHANGE:
const adminPassword = process.env.ADMIN_PASSWORD || (await promptUser('Admin password', 'rease1999'));
// TO:
const adminPassword = process.env.ADMIN_PASSWORD || (await promptUser('Admin password'));
```

#### `scripts/seed-admin.ts` (line ~12):
```ts
// CHANGE:
const adminUid = 'rease1999';
// TO:
const adminUid = process.env.ADMIN_UID || 'admin1';
```

---

### P1.2 Fix authClient.ts process.env leak

**File:** `frontend/src/services/authClient.ts`
**Fix:** Remove `process.env.BETTER_AUTH_URL` fallback, use only `window.location.origin` path in browser, and add a build-time env var for SSR.
**Effort:** 5 min

**Change:**
```ts
export const authClient = createAuthClient({
  baseURL: typeof window !== "undefined" 
    ? `${window.location.origin}/api/auth` 
    : (import.meta.env.VITE_BETTER_AUTH_URL || "http://127.0.0.1:3000/api/auth")
})
```
This replaces `process.env.BETTER_AUTH_URL` with `import.meta.env.VITE_BETTER_AUTH_URL` to avoid leaking server-side env vars to the client.

---

### P1.3 Add jsx-a11y ESLint plugin

**Files:** `frontend/eslint.config.js`, `apps/studio/eslint.config.js`
**Fix:** Install and add `eslint-plugin-jsx-a11y` with recommended rules.
**Effort:** 15 min

Add to both config files:
```js
import jsxA11y from 'eslint-plugin-jsx-a11y';
```
And add to plugins/rules sections.

---

## Phase 2 — 🔴 SSR & Error Boundaries

### P2.1 Fix DevCanonicalHostRedirect SSR crash

**Files:** 
- `frontend/src/components/DevCanonicalHostRedirect.tsx`
- `apps/landing/src/components/DevCanonicalHostRedirect.tsx`
- `apps/studio/src/components/DevCanonicalHostRedirect.tsx`

**Fix:** Add `typeof window === 'undefined'` guard before component body, or wrap the `window.location` access.
**Effort:** 5 min

**Change (add early return at top of component):**
```tsx
// Before:
export const DevCanonicalHostRedirect: React.FC = () => {
  useEffect(() => {
// After:
export const DevCanonicalHostRedirect: React.FC = () => {
  useEffect(() => {
    if (typeof window === 'undefined') return;
```

---

### P2.2 Add ErrorBoundary to upcoming-soon.tsx

**Files:**
- `frontend/app/routes/upcoming-soon.tsx`
- `apps/landing/app/routes/upcoming-soon.tsx`
- `apps/studio/app/routes/upcoming-soon.tsx`

**Fix:** Add exported `ErrorBoundary` function that returns `<RouteErrorBoundary />`.
**Effort:** 5 min

Add at bottom of each file (before or after default export):
```tsx
import { RouteErrorBoundary } from "~/components/RouteErrorBoundary";

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}
```

---

## Phase 3 — 🔴 Deployment & CI/CD

### P3.1 Rename studio wrangler + fix routes

**File:** `apps/studio/wrangler.jsonc`
**Fix:** Change worker name to `v-flow-ai-studio`, remove conflicting routes, keep only `app.v-flow-ai.com/*`.
**Effort:** 15 min

Changes:
- `"name": "v-flow-ai"` → `"name": "v-flow-ai-studio"`
- Remove routes `v-flow-ai.com/*`, `www.v-flow-ai.com/*`, `dev.v-flow-ai.com/*`
- Keep only `app.v-flow-ai.com/*`
- Update staging env name/route

---

### P3.2 Fix CI/CD deploy command

**File:** `.github/workflows/deploy.yml`
**Fix:** Change `wrangler pages deploy` to `wrangler deploy` and add the proper flags. Also add `--env production` for production deploys.
**Effort:** 15 min

**Change:**
```yaml
# FROM:
- name: Deploy to Cloudflare Pages
  run: npx wrangler pages deploy build/ --project-name=v-flow-ai --branch=main
# TO:
- name: Deploy to Cloudflare Workers
  run: npx wrangler deploy --env production
```

---

### P3.3 Add CI/CD for apps/landing and apps/studio

**Files:** Create `.github/workflows/deploy-landing.yml` and `.github/workflows/deploy-studio.yml`
**Fix:** Matrix-based CI workflow that runs typecheck, lint, test, and deploy for each app.
**Effort:** 1 hr

Template for each:
```yaml
name: Deploy <App>
on:
  push:
    branches: [main]
    paths: ['apps/<app>/**', 'packages/**', 'shared/**']
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: cd apps/<app> && npm run typecheck
      - run: cd apps/<app> && npm run build
      - run: npx wrangler deploy --env production
```

---

### P3.4 Add missing R2 bindings to landing wrangler

**File:** `apps/landing/wrangler.jsonc`
**Fix:** Add the 5 R2 bucket bindings that the code references: VF_NOVEL_STORAGE, AUDIO_BUCKET, BILLING_RECEIPTS, VF_WATERMARKS, VF_ARTIFACTS.
**Effort:** 10 min

---

### P3.5 Fix Node version mismatch

**File:** `frontend/.github/workflows/ci.yml`
**Fix:** Change `node-version: 20` to `node-version: 22`.
**Effort:** 1 min

---

## Phase 4 — 🟡 CSS Infrastructure (Safe — No Visual Change)

### P4.1 Add design token imports to landing and studio

**Files:** `apps/landing/app/globals.css`, `apps/studio/app/globals.css`
**Fix:** Add `@import` for `tokens.css` and `index.css` (relative paths from each app). This provides theme variables without changing any component logic — they're just available for use.
**Effort:** 10 min

**For `apps/landing/app/globals.css`:**
```css
@import "tailwindcss" source(none);
/* Import shared design tokens */
@import "../../../frontend/src/styles/tokens.css" layer(base);
@import "../../../frontend/index.css";
@source ".";
@source "../src";
```

**For `apps/studio/app/globals.css`:**
```css
@import "tailwindcss" source(none);
/* Import shared design tokens */
@import "../../frontend/src/styles/tokens.css" layer(base);
@import "../../frontend/index.css";
@source ".";
@source "../src";
```

---

### P4.2 Remove dead CSS in apps/*/src/styles/

**Files:** Delete `apps/landing/src/styles/` and `apps/studio/src/styles/` (both contain tokens.css, auth-onboarding.css, login.css, app.css, features.css — NOT imported by either app's globals.css, ~2,750 lines of dead CSS each).
**Effort:** 5 min

---

### P4.3 Fix broken CSS syntax (`::selection`)

**File:** `frontend/app/globals.css` (around line where `::selection` is defined - search for `var(--vf-accent/30)`)
**Fix:** Change `var(--vf-accent/30)` to proper CSS: `color-mix(in oklab, var(--vf-accent-primary) 30%, transparent)` or similar.
**Effort:** 5 min

---

### P4.4 Fix VFFraunces font-display

**File:** `frontend/index.css`
**Fix:** Change `font-display: optional` to `font-display: swap` for VFFraunces.
**Effort:** 1 min

---

### P4.5 Fix overflow-x:hidden on body

**File:** `frontend/app/globals.css` (line ~178)
**Fix:** Remove `overflow-x: hidden;` from `body` and add it to a specific wrapper element instead, or remove entirely if not needed. This breaks sticky positioning in WebKit and masks real layout bugs.
**Effort:** 15 min — but needs careful testing. May defer to Phase 8 verification.

---

### P4.6 Clean up triplicated MarketingLanding CSS

**Action:** The same CSS exists in 3 paths. Keep the canonical version at `frontend/src/features/landing/` and remove the duplicate copies at `apps/landing/src/features/landing/` and `apps/landing/src/features/`. This is safe as `apps/landing/` already has the same file via its own copy.
**Effort:** 15 min

**NOTE:** Verify that apps/landing doesn't import from these deleted paths before removing.

---

### P4.7 Fix duplicate `:focus-visible` rule

**File:** `frontend/app/globals.css` (lines 174-179 and 181-186 are identical)
**Fix:** Remove the duplicate `:focus-visible` block.
**Effort:** 2 min

---

## Phase 5 — 🟡 Components & Performance (Safe)

### P5.1 Add React.memo to stable leaf components

**Files:** Pure presentational components: `frontend/src/ui/Input.tsx`, `Textarea.tsx`, `Select.tsx`, `Button.tsx`, `Badge.tsx`, `Card.tsx`, `Dialog.tsx`, `Switch.tsx`
**Fix:** Wrap each with `React.memo()`.
**Effort:** 30 min

### P5.2 Fix key={i} → stable keys

**Files (6+ locations):**
- `frontend/src/app/workspace/MainApp.tsx` (lines 82, 108, 133)
- `frontend/src/app/workspace/components/AiAssistantPanel.tsx` (line 161)
- `frontend/src/components/auth/BrandingPanel.tsx` (line 22)
- `frontend/src/features/publishing/components/PublisherAgreementView.tsx` (line 120)
- `frontend/src/features/landing/LandingOverviewView.tsx` (line 67)
- `frontend/src/features/admin/components/panels/AdminGeminiSlotPanel.tsx` (line 45)

**Fix:** Replace `key={i}` with stable unique identifiers from each item (id, slug, or composite key).
**Effort:** 30 min

### P5.3 Fix useLayoutEffect → useEffect

**Files (3 copies):**
- `frontend/src/shared/ui/useWorkspaceViewport.ts`
- `apps/landing/src/shared/ui/useWorkspaceViewport.ts`
- `apps/studio/src/shared/ui/useWorkspaceViewport.ts`

**Fix:** Change `useLayoutEffect` to `useEffect` for SSR compatibility.
**Effort:** 5 min

### P5.4 Add id prop to Input/Textarea

**Files:** `frontend/src/ui/Input.tsx`, `frontend/src/ui/Textarea.tsx`
**Fix:** Add `id?: string` to the props interface and forward it to the underlying element. This enables `<label htmlFor>` association.
**Effort:** 10 min

---

## Phase 6 — 🟡 Config, Assets & SEO

### P6.1 Add manualChunks to landing vite config

**File:** `apps/landing/vite.config.ts`
**Fix:** Add `build.rollupOptions.output.manualChunks` and `experimentalMinChunkSize: 5_000` — mirror the pattern from `frontend/vite.config.ts`.
**Effort:** 10 min

(Note: `apps/studio/vite.config.ts` already has manualChunks — good.)

### P6.2 Add missing VITE_ env var declarations

**File:** `frontend/src/vite-env.d.ts`
**Fix:** Add type declarations for 12+ VITE_ env vars used across the codebase.
**Effort:** 10 min

### P6.3 Add .env.example

**File:** Root `.env.example`
**Fix:** Create from template documenting all required env vars with placeholder values.
**Effort:** 15 min

### P6.4 Add missing static assets

**Files needed:**
- `frontend/public/favicon.ico` — use an inline SVG favicon in root.tsx instead (no binary file needed)
- `frontend/public/icons/apple-touch-icon.png` — reference an SVG or generate from existing icon
- Fix preload font 404 — either add fonts or remove preload links
- `frontend/public/marketing_v2.png` — switch to existing `og-landing.png` or generate

**Effort:** 30 min

### P6.5 Fix ESLint configs — add missing plugins

**Files:** `frontend/eslint.config.js`, `apps/studio/eslint.config.js`
**Fix:** Install and configure `eslint-plugin-jsx-a11y` and `eslint-plugin-tailwindcss`.
**Effort:** 15 min

---

## Phase 7 — 🟡 Shell Scripts

### P7.1 Consolidate duplicate Python test scripts

**Action:** Archive all test_login*.py and test_signup*.py files into a single consolidated `scripts/test_auth.py` with parameterized test variants.
**Effort:** 1 hr

### P7.2 Archive abandoned fix_admin_panel scripts

**Action:** Move `fix_admin_panel.js`, `fix_admin_panel2.cjs`, `fix_admin_panel3.cjs` to an `scripts/archive/` directory.
**Effort:** 5 min

### P7.3 Add error handling to unsafe scripts

**Files:** 16 scripts lack error handling. Priority ones:
- `scripts/remove-sidebar.mjs` — add try/catch around fs operations
- `scripts/replace-phase2-state.mjs` — add try/catch around file mutations
- `check_css.mjs`, `check_tailwind_css.mjs` — add error handling
- All Python scripts — add try/except blocks
**Effort:** 1 hr

---

## Phase 8 — ✅ Verification

After all fixes, run:
1. `npm run typecheck` — verify no type errors
2. `npm run lint` — verify lint passes
3. `npm run build` — verify production build succeeds
4. Verify dev server starts: `npm run dev` → check landing + login + studio pages render correctly
5. Browser verify: no console errors, layout unchanged on affected pages
6. Check all 3 apps build independently

---

## Risk Register

| # | Fix | Risk | Mitigation |
|---|-----|------|------------|
| 1 | P4.5 overflow-x:hidden removal | MEDIUM — could cause horizontal scrollbars on some pages | Test thoroughly after fix, revert if issues |
| 2 | P4.1 Design token imports for apps | LOW — adds CSS variables, doesn't change existing values | Verify apps build with no warnings |
| 3 | P4.2 Delete dead CSS | LOW — files aren't imported, deletion is safe | Can restore from git if needed |
| 4 | P2.2 ErrorBoundary additions | LOW — additive only, no existing behavior changed | Verify route renders normally |
| 5 | P3.1 Studio wrangler rename | HIGH — affects deployment routing | Test after deploy, verify routes work |
| 6 | P3.2 CI/CD deploy command change | HIGH — affects production deployment | Test in staging first |

---

## Summary of Changes by Phase

| Phase | Category | Fixes | Risk | Visual Change? |
|-------|----------|-------|------|----------------|
| 1 | Security | 3 | Low | No |
| 2 | SSR/ErrorBoundary | 2 | Low | No |
| 3 | Deployment/CI/CD | 5 | Medium | No |
| 4 | CSS Infrastructure | 7 | Low-Medium | No |
| 5 | Components | 4 | Low | No |
| 6 | Config/Assets/SEO | 5 | Low | No |
| 7 | Shell Scripts | 3 | Low | No |

**Total: 29 fix tasks** | **Estimated: ~6-8 hours**
