# V FLOW AI Architecture Overhaul Plan (10-Agent Execution Strategy)

## Objective
Perform a massive architectural overhaul of the V FLOW AI project, transitioning to a unified React Router v7 (Remix) Cloudflare-native application, while executing a complete UI overhaul. This plan is specifically structured for concurrent execution across 10 specialized subagents.

---

## Agent Tracks (Concurrent Execution)

### Track 1: Database Initialization & Cleanup (Agent 1)
- **Scope:** Clean up legacy database dependencies and initialize the new Turso system.
- **Tasks:**
  - Remove existing non-auth Firebase database SDKs and initialization logic (Firestore, Realtime DB) across the entire codebase.
  - Implement a database seeding script (`scripts/seed-admin.ts`) using Drizzle ORM and Turso/libSQL.
  - Pre-seed the super admin profile (`admin1@vflowai.com`, `rease1999`) with a 1k VF signup bonus.
  - Update user creation logic to set `monthlyFreeRemaining` to 0 and `vffBalance` to 1000.

### Track 2: Authentication Security & Session Management (Agent 2)
- **Scope:** Lock down Firebase Auth and integrate with edge sessions.
- **Tasks:**
  - Audit `backend/src/auth.ts` to ensure Firebase usage is strictly limited to Email/Password and Google Auth.
  - Implement zero-dependency Edge JWT verification (Web Crypto API) for Firebase Auth if not already present.
  - Update React Router session management to integrate cleanly with Firebase Auth ID tokens.

### Track 3: Admin & API Route Migration (Agent 3)
- **Scope:** Migrate core control routes to React Router v7.
- **Tasks:**
  - Migrate generic Hono API endpoints into React Router v7 `app/routes/api.*.ts` files.
  - Set up loaders and actions for admin-related data fetching.

### Track 4: Studio & Reader Route Migration (Agent 4)
- **Scope:** Migrate heavy UI routes to React Router v7.
- **Tasks:**
  - Migrate Hono backend routes for the Studio and Reader into React Router v7 `loader` and `action` functions.
  - Ensure correct data serialization between loaders and client components.

### Track 5: Cloudflare SSR Infrastructure (Agent 5)
- **Scope:** Finalize deployment configuration and SSR.
- **Tasks:**
  - Configure the `@react-router/cloudflare` adapter.
  - Update `wrangler.jsonc` and `package.json` for Cloudflare Pages deployment.
  - Enable SSR for Landing Pages (`app/routes/_public.*.tsx`) and Authentication flows (`app/routes/login.tsx`).
  - Refactor Studio canvas components to use `clientLoader` or remain Client-Side Rendered (CSR).

### Track 6: UI Core & CSS Clean up (Agent 6)
- **Scope:** Modernize styling foundations.
- **Tasks:**
  - Clean up manual CSS overrides in `frontend/index.css`.
  - Remove hacky CSS and strictly follow Tailwind v4 theme variables without removing features.
  - Ensure the `mockStripeReq` bypass is removed in billing routes.

### Track 7: User Preferences - Scrollbar Toggle (Agent 7)
- **Scope:** Implement granular user appearance settings.
- **Tasks:**
  - Keep invisible scrollbars by default (`::-webkit-scrollbar { display: none; }`).
  - Add `showScrollbars` boolean to user profile schema/preferences.
  - Add a toggle switch in the Account -> Appearance settings page.
  - Conditionally apply a `.show-scrollbars` class to the root `<html>` element based on user preference.

### Track 8: Pillar A - Command Center (Agent 8)
- **Scope:** UI Overhaul for `/admin`.
- **Tasks:**
  - Implement an ultra-minimalist, high-density data layout optimized for monitoring.
  - Hook up Turso read/write load metrics, Vertex AI character usage, and billing reconciliations.
  - Break down the massive `AdminPanel.tsx` into modular components.

### Track 9: Pillar B - V-Flow Studio (Agent 9)
- **Scope:** UI Overhaul for `/studio`.
- **Tasks:**
  - Build modular premium container cards with micro-borders and solid background blur.
  - Implement fluid panes for the scripting block, Cast & Crew, and Mix Console.
  - Build an interactive glowing waveform button tracking Vertex AI response streams.

### Track 10: Pillar C - Mythos Reader (Agent 10)
- **Scope:** UI Overhaul for `/reader` & `/discover`.
- **Tasks:**
  - Deprecate old mobile-web layouts and build an immersive media canvas.
  - Implement hover-reactive grid cards with scale-ups, dynamic shadows, and glowing border gradients.
  - Clean up navigation bar with a sliding pills background highlight indicator.

---

## Verification & Finalization
- [ ] Ensure all legacy V1 routes safely 404 or redirect.
- [ ] Verify super admin login works natively via Firebase Auth + Turso.
- [ ] Run Lighthouse audits on the landing page to verify SSR performance.
- [ ] Execute a test checkout flow to verify correct plan limits and Stripe webhooks.