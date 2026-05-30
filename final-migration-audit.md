# Final Execution & Verification Plan

## Objective
Complete all remaining tasks from the `MIGRATION_PLAN.md` and `AUDIT_FIX_PLAN.md`, stabilize the frontend build, and perform full system verification.

## Phase 1: Stabilize Frontend Build (Highest Priority)
The frontend currently has ~53 TypeScript errors stemming from the directory restructuring.
1. **Fix Missing Aliases:** Ensure all `../../../services/*` imports correctly use `@services/*`.
2. **Fix `adminPanelHelpers`:** Update import paths in `src/features/admin/v2/components/*.tsx`.
3. **Fix Proxy Imports:** Update `src/server/studio/proxy.ts` and `src/server/voiceClone/service.ts` to point to the correct backend proxy function.
4. **Fix Type Errors:** Resolve prop type errors in `MainApp.tsx` (e.g., `onProofread`, `currentTime`) and `PremiumBillingPage.tsx` (`TokenPackKey` mismatches).
5. **Goal:** `cd frontend && npx tsc --noEmit` must return 0 errors.

## Phase 2: Complete "God File" Extractions (WS-2)
1. **WS-2a: `MainApp.tsx` Extraction:** Extract hooks (`useGenerationEngine.ts`, `useStudioQueue.ts`, etc.) to reduce file size.
2. **WS-2b & 2c: Admin Services:** Split `admin/service.ts` (backend) and `services/adminService.ts` (frontend) into domain-specific files (`users.ts`, `billing.ts`, etc.).
3. **WS-2d: `ReaderView` Deduplication:** Remove `src/features/library/components/ReaderView.tsx` and point everything to `src/features/library/v2/ReaderView.tsx`.
4. **WS-2e: `VoiceCloningTabContent.tsx`:** Split the 3.9k line file into smaller section components.

## Phase 3: Finish Migration Tasks (Groups D, F, H)
1. **Group D (Rate Limiting):** Rewrite `backend/src/middleware/rateLimit.ts` to use atomic UPSERTs on the Turso `rate_counters` table instead of Cloudflare KV.
2. **Group F (Remix Routing):** Finalize the React-Router v7 / Remix routing tree in `frontend/app/routes.ts` (catchall SPA, api proxy).
3. **Group H (Infrastructure):** Remove `kv_namespaces`, `ratelimits`, and `d1_databases` from both `wrangler.jsonc` files.
4. **WS-3b (Circular Deps):** Move shared types used by both `services/` and `src/server/` into `src/shared/` to break circular imports.

## Phase 4: Full System Verification
1. **Build Check:** Ensure both `frontend` and `backend` pass `npx tsc --noEmit`.
2. **Backend Boot:** Start the Hono.js backend on Cloudflare Workers (local dev).
3. **Frontend Boot:** Start the Remix frontend.
4. **Browser Testing:** Use the `webapp-testing` skill (Playwright) to verify core flows: Auth, Studio Generation, Library, and Billing to ensure no regression from the migration.