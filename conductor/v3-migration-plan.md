# Production Prompt v3: Comprehensive Visual & Structural Migration

## 1. Background & Motivation
The application is currently in a transitional state (a hybrid of Next.js and Vite). This plan outlines the definitive migration to a high-performance, edge-first architecture. The goal is to unify the tech stack under React Router v7 running on Cloudflare Workers, backed by edge-compatible databases and auth, while executing a massive visual overhaul across the three main pillars of the app.

## 2. Scope & Impact
- **Framework:** React Router v7 (Vite plugin, configured for Cloudflare Workers SSR).
- **Database:** Turso (libSQL) via `@libsql/client/web` instance pools.
- **Auth:** Firebase Auth via custom zero-dependency Edge JWT verification (Web Crypto API).
- **AI Services:** Google Cloud Vertex AI (Text & TTS REST APIs) streaming over `ReadableStream`.
- **UI:** Complete visual and structural overhaul of `/admin` (Pillar A), `/studio` (Pillar B), and `/reader` / `/discover` (Pillar C).

## 3. Proposed Solution
Executing a **"Foundation -> Pillar-by-Pillar"** implementation strategy. This ensures infrastructural stability (database, auth, routing) before building complex user interfaces, reducing integration risk.

## 4. Alternatives Considered
Considered "UI-First" and "Backend-First" approaches, but opted for the foundational pillar-by-pillar sequence to allow for continuous delivery and easier debugging of the new edge infrastructure.

## 5. Phased Implementation Plan

### Phase 1: Core Foundation & Infrastructure
- Initialize React Router v7 with the Vite plugin.
- Configure Cloudflare Workers SSR bindings.
- Implement zero-dependency Edge JWT verification for Firebase Auth.
- Setup Turso `@libsql/client/web` instance pools.
- Establish the baseline layout shells and routing architecture.
- Clean up legacy Next.js shims and unused ghost directories (e.g., `apps/reader`, `studio-app/test-results`).

### Phase 2: Pillar A - The Command Center (`/admin`)
- **Target Scope:** Strip all user-facing features from this route to create a decoupled, high-security dashboard.
- **Visuals:** Implement an ultra-minimalist, high-density data layout optimized for monitoring.
- **Logic:** Hook up Turso read/write load metrics, Vertex AI character usage, global billing reconciliations, and user plan override controls. Break down the massive `AdminPanel.tsx` into modular components.

### Phase 3: Pillar B - V-Flow Studio (`/studio`)
- **Main Workspace:** Build modular premium container cards with micro-borders (`border border-neutral-800/50`) and solid background blur (`backdrop-blur-md`).
- **Controls & Inputs:** Implement fluid panes for the scripting block, Cast & Crew, and Mix Console. Create interactive, responsive glowing fill states for sliders.
- **Generation State:** Build an interactive micro-interaction button that transforms into an animated glowing waveform tracking the live Vertex AI response stream.
- **Billing Matrix:** Integrate Tokenomics (character allowance/pools) tied directly to generating, translating, and mixing.

### Phase 4: Pillar C - Mythos Reader (`/reader` & `/discover`)
- **Unified Shell:** Deprecate the old mobile-web view layout and build an immersive media canvas.
- **Grid Layout:** Implement hover-reactive cards featuring smooth scale-ups (`scale-102`), soft dynamic shadows, and glowing border gradients on active states.
- **Navigation Bar:** Clean up top navigation and implement a sliding pills background highlight indicator tracking the active view.
- **Billing Matrix:** Integrate the Premium Subscription/Chapter lock system, separate from creator tokens.

## 6. Verification & Testing
- Unit testing Edge JWT verification logic.
- Load testing Turso connection pools.
- Visual regression testing for the new fluid UI components (sliders, waveforms, grid cards).
- End-to-end testing of the Vertex AI streaming generation flow.

## 7. Migration & Rollback
- Deploy infrastructure changes alongside the existing architecture initially.
- Route specific staging traffic to the new RRv7 worker.
- Maintain the Next.js/Node backend as a fallback; if edge errors spike during the cutover, revert DNS routing immediately.