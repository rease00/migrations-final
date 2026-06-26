# V-Flow AI Browser Fix Targets — 10 Parallel Sub-Agent Specification

## Context
- **Dev server**: `http://127.0.0.1:3101`
- **Stack**: React 19 + React Router v7 SSR + Vite 6 + Tailwind 4 + Zustand + Radix + Framer Motion
- **Backend**: Cloudflare Pages Functions (auth via better-auth, libsql/Turso DB)
- **Auth creds**: `admin1@vflowai.com` / `rease1999`
- **Viewports**: mobile 375×812, tablet 768×1024, desktop 1280×800

---

## Sub-Agent 1: Landing Page + TTS Demo Fixes

### Bug Targets
1. **Missing character count cap on textarea** (`TtsDemoWidget.tsx:261-270`) — Studio has 8000-char hard cap, landing demo has none. Could cause issues for very long inputs or backend overload.
2. **Paste event not sanitized** — Rich text paste → formatting artifacts. Missing `onPaste` handler that strips HTML.
3. **Demo fallback audio never releases resources** — `usingFallback` flag logic may leak audio objects.
4. **Voice/language selector disabled during active generation** — Correct, but no re-enable timeout if generation silently fails.

### Fix Instructions
- Add `maxLength={8000}` to the textarea in `TtsDemoWidget.tsx`
- Add `onPaste` handler with `e.preventDefault(); const text = e.clipboardData.getData('text/plain');` pattern
- Verify audio cleanup in `handleStop()` releases blob URLs
- Add error-state re-enable for controls after failed generation

### Files to Read/Edit
- `frontend/src/features/landing/components/TtsDemoWidget.tsx`
- `frontend/src/features/landing/MarketingLandingV2.tsx`
- `frontend/app/routes/landing.tsx`

---

## Sub-Agent 2: Auth Flow Fixes (Login/Signup/Reset)

### Bug Targets
1. **Form double-submit** (`AuthPanel.tsx` ~line 400) — No `isLoading` check in submit handler for the second concurrent click. `onSubmit` is not guarded against re-entry.
2. **OAuth error handling gap** — `onGoogleSignIn` (line ~450) has no try/catch for the popup flow; if the popup is blocked, there's no user feedback.
3. **Password reset flow** — `onForgotPassword` callback may silently fail if network is offline.
4. **Display name validation too strict** — Minimum 2 chars (`AuthPanel.tsx:51`) but no max length check.

### Fix Instructions
- Add `if (isLoading) return;` at the start of the `onSubmit` callback where it's wired up in the parent component
- Wrap `onGoogleSignIn` in try/catch with error toast
- Add network detection before forgot-password API call
- Add `if (trimmed.length > 50) return "Display name must be under 50 characters.";` validation

### Files to Read/Edit
- `frontend/src/components/auth/AuthPanel.tsx`
- `frontend/app/routes/landing.tsx` (where auth routes are)
- Search: `app/routes/app.login.*` or similar

---

## Sub-Agent 3: Studio Workspace — Generation Race Conditions & Queue

### Bug Targets
1. **Engine switch during active generation** — `handleGenerate` in `useStudioGenerate` doesn't check if generation is in-flight before allowing engine change event to propagate in the SettingsPanel.
2. **Concurrent generation queue** — `useStudioQueue.ts` queue may process stale entries if a generation is cancelled mid-flight.
3. **Slider persistence** — `v2Stability` state initialized at 0.75 hardcoded (`MainApp.tsx:199`) but never synced to localStorage. Loss on refresh.
4. **8000-char hard cap overflow** — Past limit, no visual error feedback, generation silently fails.

### Fix Instructions
- In `SettingsPanel.tsx`, add `disabled={isGenerating}` prop to engine `Select`
- In `useStudioQueue.ts`, add a generation ID check to ignore stale completions
- Add localStorage read/write for v2Stability, v2StyleExaggeration, v2BgMusicVolume
- Add char-count display near the 8000 limit with warning color and explicit error state

### Files to Read/Edit
- `frontend/src/features/studio/v2/SettingsPanel.tsx`
- `frontend/src/app/workspace/hooks/useStudioQueue.ts`
- `frontend/src/features/studio/hooks/useStudioGenerate.ts`
- `frontend/src/app/workspace/MainApp.tsx` (v2Stability init)

---

## Sub-Agent 4: Voice Preview & Character CRUD

### Bug Targets
1. **Voice preview not cleaned up on navigation** (`useVoicePreview.ts`) — When user navigates away while preview is playing, audio context isn't stopped → memory leak.
2. **Character draft incomplete** (`createCharacterDraft` in `useCharacterManagement.ts`) — When called without `presetVoiceId`, the returned draft may have undefined required fields.
3. **Character name XSS** — Save/display doesn't sanitize character name or description before rendering.
4. **Delete character confirmation missing** — `onDeleteCharacter(id)` fires without confirmation dialog.

### Fix Instructions
- Add `useEffect` cleanup in `useVoicePreview` that calls `stopPreview()` on unmount
- In `createCharacterDraft`, provide sensible defaults for every field when `presetVoiceId` is undefined
- Add `textContent` rendering (or DOMPurify) for character name/description in the UI
- Add `window.confirm()` or a modal dialog before deleteCharacter dispatch

### Files to Read/Edit
- `frontend/src/features/voices/hooks/useVoicePreview.ts`
- `frontend/src/features/characters/hooks/useCharacterManagement.ts`
- `frontend/src/features/voices/VoicesWorkspace.tsx`
- `frontend/src/features/characters/components/` (search for character card/modal)

---

## Sub-Agent 5: Billing — Double-Charge, Coupon, Checkout

### Bug Targets
1. **Double-click on "Buy Token Pack"** (`BillingSurface.tsx` ~line 600) — Button not disabled during active checkout → `startTokenPackCheckout` can fire twice.
2. **Coupon loading state** — Coupon redeem button shows no spinner, button not disabled while checking → user can click multiple times.
3. **Checkout intent lock not consumed on failure** — `consumeBillingCheckoutIntent` is only called on success, not in catch block → failed checkout blocks future attempts until manual cleanup.
4. **Razorpay test mode** — The `RAZORPAY_TEST_MODE` flag at line 53-63 uses try/catch but doesn't validate that `window.Razorpay` is loaded.

### Fix Instructions
- Add `isCheckoutLoading` state, disable all Buy buttons during checkout
- Add `isApplyingCoupon` state with spinner on coupon button
- In the catch block of `handleCheckout`, call `consumeBillingCheckoutIntent` to clear the lock
- Add a check for `typeof window !== 'undefined' && typeof window.Razorpay !== 'undefined'` before attempting Razorpay order

### Files to Read/Edit
- `frontend/src/features/billing/surface/BillingSurface.tsx`
- `frontend/src/features/billing/hooks/useBillingActions.ts`
- `frontend/src/features/billing/components/BillingModal.tsx`

---

## Sub-Agent 6: Audio Player & IndexedDB Cache

### Bug Targets
1. **No automatic cache eviction** (`indexedDbCache.ts`) — Cache grows unboundedly. Long sessions accumulate stale entries.
2. **Audio object not released** — After navigating away or stopping playback, object URLs created via `URL.createObjectURL` are never revoked.
3. **Play/pause state race** — `playerState` and actual HTML5 `<audio>` state may desync if `onEnded`, `onPause`, and `onPlay` events fire in unexpected order.
4. **Volume slider resets to 100%** — Audio volume not persisted across sessions.

### Fix Instructions
- Add LRU cache eviction in `indexedDbCache.ts` (keep max 50 entries, delete oldest when exceeded)
- In the audio component, add `useEffect` cleanup that calls `URL.revokeObjectURL(audioUrl)` on unmount or URL change
- Add a state synchronization effect that reconciles `playerState` with `audioRef.current` events
- Add localStorage volume persistence key, read on mount in the audio player component

### Files to Read/Edit
- `frontend/src/shared/audio/indexedDbCache.ts`
- `frontend/src/features/studio/components/AudioPlayer.tsx` (search for it)
- `frontend/src/features/studio/stores/useAudioStore.ts`

---

## Sub-Agent 7: Settings Panel & Theme Persistence

### Bug Targets
1. **Font scale slider breaks layouts at 2x** (SettingsPanel.tsx ~line 80) — When scale > 1.5x, some panels overflow their containers.
2. **Theme not persisted on initial load** — `useUiStore` doesn't initialize theme from localStorage on first render → flash of wrong theme.
3. **Motion level setting not used** — `"Off"` / `"Reduced"` / `"Full"` motion level stored but no components check it for disabling animations.
4. **Static mode toggle** — Toggled on but no visual feedback that it's active; no CSS class to disable framer-motion.

### Fix Instructions
- Add `max-w-[calc(100vw-2rem)]` and `overflow-x-hidden` to root containers to prevent font-scale overflow
- In `useUiStore`, add `persist` middleware or an init effect that reads from localStorage key `vf-ui-theme`
- Create a `useMotionLevel()` hook that components can import; update the root layout to add a `data-motion-level` attribute
- Add `data-static-mode` to `<body>` and add CSS that disables transitions/animations when present

### Files to Read/Edit
- `frontend/src/features/studio/v2/SettingsPanel.tsx`
- `frontend/src/features/workspace/stores/useUiStore.ts`
- `frontend/app/root.tsx`
- `frontend/index.css` or `frontend/src/styles/`

---

## Sub-Agent 8: Admin Panel — Authorization & Sanitization

### Bug Targets
1. **Non-admin can access admin routes** — `hasAdminConsoleAccess` boolean in `MainAppContent.tsx:124` controls visibility in UI, but route guard is missing in the router → direct URL navigation bypasses.
2. **Admin form inputs not sanitized** — User management fields (name, email, notes) rendered as `dangerouslySetInnerHTML` or without sanitization.
3. **No rate limiting on admin user search** — Search API can be hammered; no input debounce on the search field.
4. **Audit log not visible** — Admin actions (ban, reset password, adjust credits) not logged with actor ID.

### Fix Instructions
- Add a route guard in `app-shell-layout.tsx` or the admin component that checks `hasAdminConsoleAccess` and redirects non-admins (with toast)
- Add `textContent` rendering for all user-supplied values in admin components
- Add 300ms debounce to search input in the users table
- Add admin audit logging wrapper that sends `{ actorId, action, targetUserId, timestamp }` to a `/api/v2/admin/audit` endpoint

### Files to Read/Edit
- `frontend/src/features/admin/components/AdminTabContent.tsx`
- `frontend/src/services/admin/userManagement.ts`
- `frontend/src/server/admin/service.ts`
- `frontend/app/routes/layouts/app-shell-layout.tsx`
- Search: `admin routes` in `frontend/app/routes/`

---

## Sub-Agent 9: API Error Handling & Edge Cases

### Bug Targets
1. **Inconsistent API error shapes** — Some endpoints return `{ error: "msg" }`, others return `{ message: "msg" }`, others return `{ detail: "msg" }`. No normalization.
2. **Rate limiting absence** — No rate limiting middleware in `apiWrapper.ts` → any endpoint is vulnerable to abuse.
3. **401 on expired token returns HTML** — When token expires, better-auth redirect may return a login page HTML instead of JSON → client fails to parse.
4. **Missing input validation on file uploads** — `POST /api/v2/upload` doesn't validate file type on the server side.

### Fix Instructions
- Create a normalization layer in `apiWrapper.ts` that wraps all error responses to `{ success: false, error: string, code: number }` format
- Add rate limiting using Cloudflare `request.cf` or a simple in-memory counter per IP per minute
- Add `Accept: application/json` header to fetch calls in `httpClient.ts` and check response `Content-Type`
- Add file type validation (check magic bytes or MIME type) in the upload endpoint handler

### Files to Read/Edit
- `frontend/src/server/middleware/apiWrapper.ts`
- `frontend/src/shared/api/httpClient.ts`
- `frontend/src/shared/api/gatewayClient.ts`
- Search: upload route in `frontend/app/routes/`

---

## Sub-Agent 10: Mobile Responsiveness & Navigation

### Bug Targets
1. **MobileNavDrawer doesn't close on navigation** — When user taps a navigation item in the drawer, the drawer stays open → visual flicker.
2. **MobileBottomNavBar active state wrong** — Tab highlight not updated after navigation via another path (e.g., keyboard shortcut).
3. **Right panel stays open on mobile** — `v2RightPanelOpen` is auto-set to `false` on `isPhone` (`MainApp.tsx:194-198`) but the panel pushes content off-screen briefly before collapsing.
4. **SidebarRail pushes content** — On tablet widths, the sidebar takes space without proper responsive breakpoint.

### Fix Instructions
- In `MobileNavDrawer`, add `onOpenChange(false)` after navigation link click handler fires
- In `MobileBottomNavBar`, add a `useEffect` that syncs activeTab to `location.pathname`
- Add CSS transition or `hidden` class before collapse to prevent layout shift in V2RightPanel
- In `MainApp.tsx`, conditionally render `SidebarRail` only when width >= 1024px

### Files to Read/Edit
- `frontend/src/features/workspace/ui/MobileNavDrawer.tsx`
- `frontend/src/features/workspace/ui/MobileBottomNavBar.tsx`
- `frontend/src/features/workspace/ui/SidebarRail.tsx`
- `frontend/src/app/workspace/MainApp.tsx`
- `frontend/src/features/studio/ui/V2RightPanel.tsx`