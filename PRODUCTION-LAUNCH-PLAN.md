# V FLOW AI — Production Launch Plan

> Generated from deep audit (9 domains, 219 findings, overall score: 38.8/100)
> This plan covers 4 major workstreams with exact file paths and line-by-line instructions.

---

## Table of Contents

1. [Workstream A: RR7 Consolidation — Remove Next.js & Dual Routing](#workstream-a-rr7-consolidation)
2. [Workstream B: Split MainApp.tsx Monolith](#workstream-b-split-mainapptsx)
3. [Workstream C: Implement Voice Cloning](#workstream-c-implement-voice-cloning)
4. [Workstream D: Retain Dev Credentials (Explicitly Kept)](#workstream-d-retain-dev-credentials)

---

## Workstream A: RR7 Consolidation

### Goal
Eliminate all traces of Next.js App Router and React Router v6 inner routing. Everything runs through React Router v7 route definitions in `app/routes.ts`.

### Files to DELETE (34 total)

**Dead Next.js Pages — `app/(app)/` (27 files)**
```
app/(app)/layout.tsx
app/(app)/reader/page.tsx
app/(app)/reader/[...slug]/page.tsx
app/(app)/app/page.tsx
app/(app)/app/layout.tsx
app/(app)/app/login/page.tsx
app/(app)/app/login/LoginRouteClient.tsx
app/(app)/app/login/RouteLoginScreen.tsx
app/(app)/app/onboarding/page.tsx
app/(app)/app/profile/page.tsx
app/(app)/app/account/page.tsx
app/(app)/app/admin/page.tsx
app/(app)/app/billing/page.tsx
app/(app)/app/history/page.tsx
app/(app)/app/library/page.tsx
app/(app)/app/library/[bookId]/read/page.tsx
app/(app)/app/reader/page.tsx
app/(app)/app/reader-v2/page.tsx
app/(app)/app/runs/page.tsx
app/(app)/app/settings/page.tsx
app/(app)/app/studio/page.tsx
app/(app)/app/user-id-setup/page.tsx
app/(app)/app/voices/page.tsx
app/(app)/app/writing/page.tsx
```

**Dead Next.js Pages — `app/(public)/` (7 files)**
```
app/(public)/page.tsx
app/(public)/landing/page.tsx
app/(public)/landing/[tab]/page.tsx
app/(public)/billing/page.tsx
app/(public)/legal/page.tsx
app/(public)/legal/[slug]/page.tsx
app/(public)/library/page.tsx
```

**Dead Config & Entry Points (4 files)**
```
app/layout.tsx              # Next.js root layout
next.config.mjs              # Next.js config
src/main.tsx                 # Legacy Vite entry (zombie — replaced by entry.client.tsx)
app/routes/app.tsx           # Orphaned — not referenced in routes.ts
```

**Dead Compat Shims (1 file, delete at end of migration)**
```
src/shared/next-compat.tsx   # Remove AFTER all next/* imports are migrated
```

### Files to MODIFY

#### 1. `app/routes.ts` — Add missing routes to RRv7

Convert the following SPA-only routes (currently only in `src/App.tsx`) into RRv7 route definitions:

```typescript
// ADD to app/routes.ts:

// Public routes (no auth)
layout("layouts/public-layout.tsx", { id: "public-layout" }, [
  route("/", "routes/landing.tsx", { id: "landing-index" }),
  route("landing", "routes/landing.tsx", { id: "landing-page" }),
  route("landing/:tab", "routes/landing.tsx", { id: "landing-tab" }),
  route("billing", "routes/billing.tsx", { id: "billing-page" }),
  route("legal", "routes/legal.tsx", { id: "legal-page" }),
  route("legal/:slug", "routes/legal.tsx", { id: "legal-slug" }),
  route("offline", "routes/offline.tsx", { id: "offline" }),
])

// Authenticated shell routes
layout("layouts/app-shell-layout.tsx", { id: "app-shell" }, [
  route("login", "routes/login.tsx", { id: "login" }),
  layout("layouts/auth-guard.tsx", { id: "auth-guard" }, [
    route("onboarding", "routes/onboarding.tsx", { id: "onboarding" }),
    route("user-id-setup", "routes/user-id-setup.tsx", { id: "user-id-setup" }),
    route("profile", "routes/profile.tsx", { id: "profile" }),
    route("account", "routes/account.tsx", { id: "account" }),
    route("library", "routes/library.tsx", { id: "library" }),
    route("library/:bookId/read", "routes/reader-route.tsx", { id: "reader-route" }),
    route("writing", "routes/writing.tsx", { id: "writing" }),
    route("app/*", "routes/workspace-catchall.tsx", { id: "workspace" }),
  ]),
])

// Keep wildcard catchall for 404 handling
route("*", "routes/not-found.tsx", { id: "not-found" })
```

**Do NOT remove these existing RRv7 proxy routes (they are correct):**
```
route("api/v2/billing/*", "routes/api.v2.billing.ts")
route("api/v2/tts/*", "routes/api.v2.tts.ts")
route("api/v2/publishing/*", "routes/api.v2.publishing.ts")
route("api/v2/ai/*", "routes/api.v2.ai.ts")
route("api/v2/ops/*", "routes/api.v2.ops.ts")
route("api/v2/admin/*", "routes/api.v2.admin.ts")
route("api/v2/studio/*", "routes/api.v2.studio.ts")
route("api/v2/account/*", "routes/api.v2.account.ts")
route("api/v2/voiceClone/*", "routes/api.v2.voiceClone.ts")
route("api/v2/voice-clone/*", "routes/api.v2.voiceClone.ts")
route("api/v2/library/*", "routes/api.v2.library.ts")
route("api/auth/*", "routes/api.auth.ts")
route("api/dev/*", "routes/api.dev.ts")
route("reader/*", "routes/reader.tsx")
route("robots.txt", "routes/robots[.]txt.ts")
route("sitemap.xml", "routes/sitemap[.]xml.ts")
```

#### 2. Create New Route Files

**`app/routes/layouts/public-layout.tsx`**
- Copy from `src/App.tsx` lines ~30-60 (PublicLayout): FullAppProviders, LandingErrorBoundary
- Uses `<Outlet />` for child routes

**`app/routes/layouts/app-shell-layout.tsx`**
- Copy from `src/App.tsx` lines ~70-130 (AppShellLayout): LiveWallpaper, FullAppProviders, UiV2FlagProvider, GenerationIndicator, CommandPalette, AppToaster
- Uses `<Outlet />` for child routes

**`app/routes/layouts/auth-guard.tsx`**
- Copy from `src/App.tsx` lines ~77-101 (ClientAuthGuard): checks `useOptionalUser()`, redirects to `/login?mode=login&next=...`
- Uses `<Outlet />` for child routes

**`app/routes/login.tsx`** — wraps `LoginPageRoute` from `src/features/auth/...`
**`app/routes/onboarding.tsx`** — wraps `OnboardingRoutePage`
**`app/routes/profile.tsx`** — wraps `ProfileRoutePage`
**`app/routes/account.tsx`** — redirect to `/profile`
**`app/routes/library.tsx`** — wraps `NovelAppRoutePage`
**`app/routes/reader-route.tsx`** — wraps `ReaderRoutePage`
**`app/routes/writing.tsx`** — wraps `NovelAppRoutePage`
**`app/routes/offline.tsx`** — wraps `OfflinePageRoute`
**`app/routes/workspace-catchall.tsx`** — renders `<WorkspaceScreen />` directly (no more `catchall.tsx` -> `<App />` indirection)
**`app/routes/not-found.tsx`** — renders 404 page

#### 3. `src/App.tsx` — Remove shadowed routes

Delete these route definitions from `src/App.tsx` (they are shadowed by RRv7):
- `/` (index, redirect to `/landing`)
- `/landing`, `/landing/:tab`
- `/legal`, `/legal/:slug`
- `/offline`
- `/billing`
- `/reader/*`

After deletion, App.tsx should ONLY have:
- The `*` catchall that renders `WorkspaceScreen`
- The auth guard wrapper
- The `AppShellLayout` provider wrapper (keep for the SPA workspace)

**Alternative:** Delete `App.tsx` entirely and route `workspace-catchall.tsx` directly to `WorkspaceScreen`.

#### 4. `vite.config.ts` — Update aliases

Remove (after all imports are migrated):
```typescript
// Remove these aliases:
'next/navigation': 'src/shared/next-compat.tsx',
'next/link': 'src/shared/next-compat.tsx',
'next/image': 'src/shared/next-compat.tsx',
'next/dynamic': 'src/shared/next-compat.tsx',
```

#### 5. `src/shared/next-compat.tsx` — Delete

After all 12 files importing `next/navigation` are migrated to `react-router` (see below), delete this shim file.

#### 6. Migrate 12 Files from `next/navigation` to `react-router`

| File | Current Import | Replace With |
|------|---------------|--------------|
| `frontend/src/features/studio/v2/StudioShellV2.tsx` | `import { useRouter } from "next/navigation"` | `import { useNavigate, useParams, useSearchParams } from "react-router"` |
| `frontend/src/features/library/components/dock/MiniPlayer.tsx` | `"next/navigation"` | `"react-router"` |
| `frontend/src/features/library/components/dock/LibraryHubV2.tsx` | `"next/navigation"` | `"react-router"` |
| `frontend/src/app/workspace/MainApp.tsx` | `"next/navigation"` | `"react-router"` |
| `frontend/src/features/workspace/CommandPalette.tsx` | `"next/navigation"` | `"react-router"` |
| `frontend/src/features/studio/v2/GenerationIndicator.tsx` | `"next/navigation"` | `"react-router"` |
| `frontend/src/components/AudioPlayer.tsx` | `"next/navigation"` | `"react-router"` |
| `frontend/src/features/account/AccountShell.tsx` | `"next/navigation"` | `"react-router"` |
| `frontend/src/features/novel/NovelAppPage.tsx` | `"next/navigation"` | `"react-router"` |
| `frontend/src/app/workspace/WorkspaceScreen.tsx` | `"next/navigation"` | `"react-router"` |
| `frontend/src/app/workspace/WorkspaceRouteEntryScreen.tsx` | `"next/navigation"` | `"react-router"` |
| `frontend/src/features/notifications/NotificationProvider.tsx` | `"next/navigation"` | `"react-router"` |

**API Mapping:**
- `useRouter().push(url)` → `useNavigate()(url)`
- `useRouter().replace(url)` → `useNavigate()(url, { replace: true })`
- `useRouter().back()` → `useNavigate()(-1)`
- `usePathname()` → `useLocation().pathname`
- `useSearchParams()` → `useSearchParams()` (same API, from react-router-dom)
- `useParams()` → `useParams()` (same API)

#### 7. `app/root.tsx` — Remove duplicate DevCanonicalHostRedirect & ServiceWorkerRegistrar

These components render in BOTH `root.tsx` and `src/App.tsx`. Once App.tsx is deleted/slimmed:
- Keep the root.tsx copies (they will be the only ones)
- Remove from `src/App.tsx` if still exists

#### 8. `index.html` — Verify entry point

Ensure `index.html` references `app/entry.client.tsx`, not `src/main.tsx`:
```html
<!-- Should be: -->
<script type="module" src="/app/entry.client.tsx"></script>
```

### Dependency Changes

```
npm uninstall next @next/bundle-analyzer
# Keep react-router-dom if any file still imports from it
# Otherwise unify on react-router
```

### Verification Steps

1. `npm run dev` — all routes render without 404
2. Public routes (/, /landing, /billing, /legal) — SSR works
3. Auth routes (/login, /onboarding, /profile) — SPA works
4. `/app/*` routes — workspace loads
5. `npm run frontend:typecheck` — no "cannot find module 'next/navigation'" errors
6. `npm run build` — builds without errors

---

## Workstream B: Split MainApp.tsx

### Goal
Break the 7,746-line monolith (`MainApp.tsx`) into ~30 focused files, each <300 lines.

### Current Structure
```
frontend/src/app/workspace/
├── MainApp.tsx                    # 7,746 lines — THE MONOLITH
├── mainAppHelpers.ts              # 70+ helper functions
├── studioTypes.ts
├── studioUtils.ts
├── studioVoiceLogic.ts
├── studioVoicePreview.ts
├── studioRuntimeLogic.ts
├── studioQueueLogic.ts
├── studioGenerationEngine.ts
├── studioGenerationBudget.ts
├── studioCharacters.ts
├── studioAiTools.ts
├── ResourceMonitor.tsx
├── WorkspaceScreen.tsx
├── WorkspaceMainApp.tsx
├── workspaceMainAppLoader.ts
├── workspaceBootstrap.ts
├── WorkspaceRouteEntryScreen.tsx
├── stores/
│   ├── useUiStore.ts
│   ├── useStudioStore.ts
│   ├── useAudioStore.ts
│   ├── useCharacterStore.ts
│   ├── useBillingStore.ts
│   ├── useAssistantStore.ts
│   └── useRuntimeStore.ts
├── components/
│   ├── SidebarNavigation.tsx
│   ├── AiAssistantPanel.tsx
│   ├── CreditsSurface.tsx
│   ├── SettingsPanel.tsx
│   ├── StudioControlsPanel.tsx
│   ├── HoloCircle.tsx
│   ├── WorkspaceTour.tsx
│   └── WorkspaceLoadingShell.tsx
└── hooks/
    ├── useGenerationEngine.ts
    ├── useStudioSettings.ts
    ├── useStudioQueue.ts
    ├── useStudioAssistant.ts
    ├── useCharacterLibrary.ts
    └── useLiveStreamManager.ts
```

### Phase 1: Extract Inline Render Trees → UI Components (7 extractions)

#### Extraction 1: MobileNavDrawer (`MainApp.tsx` lines ~6782-6903)

**Create:** `frontend/src/features/workspace/ui/MobileNavDrawer.tsx`
```typescript
// Props: isMobileMenuOpen, onClose, activeTab, onTabChange, tabs, sidebarMode, user, onSignOut
// Extract the AnimatePresence + motion.aside block with tab buttons
```

**Remove from MainApp:** Lines 6782-6903 JSX block + its 6 useState/useCallback dependencies (`isMobileMenuOpen`, `handleSignOut`, `activeTab`, `setActiveTab`, `mountedWorkspaceTabs`, `sidebarMode`)

#### Extraction 2: WorkspaceHeader (`MainApp.tsx` lines ~6906-7086)

**Create:** `frontend/src/features/workspace/ui/WorkspaceHeader.tsx`
```typescript
// Props: activeEngine, engineDropdownOpen, onToggleEngineDropdown, engineRef, engines, onEngineChange,
//        hasWorkspaceInteracted, notifications, onOpenSettings, onToggleMobileMenu, uiTheme, onThemeToggle
// Extract the 52px top header bar + engine switcher dropdown
```

**Remove from MainApp:** Lines 6906-7086

#### Extraction 3: SidebarRail (`MainApp.tsx` lines ~7092-7206)

**Create:** `frontend/src/features/workspace/ui/SidebarRail.tsx`
```typescript
// Props: activeTab, onTabChange, tabs, sidebarMode, isNovelSwitchEnabled, uiFontScale, onOpenSettings, onSignOut
// Extract the 64px left sidebar with tab buttons
```

**Remove from MainApp:** Lines 7092-7206

#### Extraction 4: StudioWorkspaceView (`MainApp.tsx` lines ~7212-7471)

**Create:** `frontend/src/features/studio/ui/StudioWorkspaceView.tsx`
```typescript
// Props: text, settings, activeEngine, isGenerating, progress, audioPlayerState, generationDockState,
//        audioUrl, editorMode, directorMode, directorPreview, etc.
// Extract the main studio editor area + controls + GenerationDock + AudioPlayer
```

**Remove from MainApp:** Lines 7212-7471

#### Extraction 5: V2RightPanel (`MainApp.tsx` lines ~7534-7739)

**Create:** `frontend/src/features/studio/ui/V2RightPanel.tsx`
```typescript
// Props: activeRailTab, isRailOpen, onToggleRail, railTabItems, voicePickerProps, presetsProps, etc.
// Extract the right-side popup drawer with VoicePickerDrawer/PresetsPanel/SettingsPanel/MixPanel/TranslatePanel/HistoryPanel
```

**Remove from MainApp:** Lines 7534-7739

#### Extraction 6: EngineRuntimeStrip (`MainApp.tsx` — lazy loaded already, keep)

This is already a lazy-loaded component referenced via `const EngineRuntimeStrip = lazy(...)`. Keep as-is.

#### Extraction 7: CreditsSurface (`MainApp.tsx` — from `./components/CreditsSurface.tsx` already)

Already extracted! Keep as-is. MainApp imports it: `import { CreditsSurface } from './components/CreditsSurface'`

### Phase 2: Extract Inline Callbacks → Custom Hooks (20 extractions)

#### Hook: `useTtsRequest` (`MainApp.tsx` lines ~884-932)

**Create:** `frontend/src/features/studio/hooks/useTtsRequest.ts`
```typescript
export function useTtsRequest() {
  const runSingleFlightTtsRequest = useCallback(async (...) => { ... }, []);
  const setGeneratedAudioUrlManaged = useCallback(...) => { ... };
  const writeSingleInflightGenerationLedger = useCallback(...) => { ... };
  const patchSingleInflightGenerationLedger = useCallback(...) => { ... };
  const syncActiveGatewayIds = useCallback(...) => { ... };
  const setCustomMusicTrackUploadManaged = useCallback(...) => { ... };
  return { runSingleFlightTtsRequest, setGeneratedAudioUrlManaged, ... };
}
```

**Remove from MainApp:** Lines 884-1005

#### Hook: `useStudioLayout` (`MainApp.tsx` lines ~1048-1071)

**Create:** `frontend/src/features/studio/hooks/useStudioLayout.ts`
```typescript
export function useStudioLayout() {
  const toggleStudioMobilePanel = ...;
  const toggleStudioDirectorOption = ...;
  return { toggleStudioMobilePanel, toggleStudioDirectorOption };
}
```

**Remove from MainApp:** Lines 1048-1071

#### Hook: `useStudioGenerate` (`MainApp.tsx` lines ~5009-5430)

**Create:** `frontend/src/features/studio/hooks/useStudioGenerate.ts`
```typescript
export function useStudioGenerate() {
  const performGeneration = useCallback(...) => { ... };
  const runSingleGeneration = useCallback(...) => { ... };
  const handleGenerate = useCallback(...) => { ... };
  return { performGeneration, runSingleGeneration, handleGenerate };
}
```

This is the LARGEST hook extraction (~420 lines). Contains the core TTS generation logic.

**Remove from MainApp:** Lines 5009-5430

#### Hook: `useVoicePreview` (`MainApp.tsx` lines ~5670-5734)

**Create:** `frontend/src/features/voices/hooks/useVoicePreview.ts`
```typescript
export function useVoicePreview() {
  const playVoiceSample = ...;
  const handleVoicePreview = ...;
  const handlePreviewCharacter = ...;
  return { playVoiceSample, handleVoicePreview, handlePreviewCharacter };
}
```

**Remove from MainApp:** Lines 5670-5734

#### Hook: `useCharacterManagement` (`MainApp.tsx` lines ~5462-5518)

**Create:** `frontend/src/features/characters/hooks/useCharacterManagement.ts`
```typescript
export function useCharacterManagement() {
  const openCharacterModal = ...;
  const saveCharacter = ...;
  const deleteChar = ...;
  const handleCreateCharacterDraft = ...;
  return { openCharacterModal, saveCharacter, deleteChar, handleCreateCharacterDraft };
}
```

**Remove from MainApp:** Lines 5462-5518

#### Hook: `useAiTools` (`MainApp.tsx` lines ~5787-5928)

**Create:** `frontend/src/features/studio/hooks/useAiTools.ts`
```typescript
export function useAiTools() {
  const handleProofread = ...;
  const handleDirectorAI = ...;
  const handleStudioImportFiles = ...;
  const handleCustomMusicTrackInputChange = ...;
  return { handleProofread, handleDirectorAI, handleStudioImportFiles, handleCustomMusicTrackInputChange };
}
```

**Remove from MainApp:** Lines 5787-5960

#### Hook: `useTranslation` (`MainApp.tsx` lines ~5986-6005)

**Create:** `frontend/src/features/studio/hooks/useTranslation.ts`
```
handleTranslate logic
```

**Remove from MainApp:** Lines 5986-6005

#### Hook: `useAssistant` (`MainApp.tsx` lines ~6030-6173)

**Create:** `frontend/src/features/assistant/hooks/useAssistant.ts`
```typescript
export function useAssistant() {
  const handleAssistantRequest = ...;
  const assistantQuickActions = ...;
  const handleChatSubmit = ...;
  return { handleAssistantRequest, assistantQuickActions, handleChatSubmit };
}
```

**Remove from MainApp:** Lines 6030-6173

#### Hook: `useEngineActivation` (`MainApp.tsx` lines ~6460-6519)

**Create:** `frontend/src/features/studio/hooks/useEngineActivation.ts`
```
activateTtsEngine logic
```

**Remove from MainApp:** Lines 6460-6519

#### Hook: `useBillingActions` (`MainApp.tsx` lines ~6590-6656)

**Create:** `frontend/src/features/billing/hooks/useBillingActions.ts`
```typescript
export function useBillingActions() {
  const openBillingCenter = ...;
  const handleRedeemCoupon = ...;
  const handleBuyTokenPack = ...;
  return { openBillingCenter, handleRedeemCoupon, handleBuyTokenPack };
}
```

**Note:** Some of these may already exist in `features/billing/hooks/`. Consolidate.

**Remove from MainApp:** Lines 6590-6656

### Phase 3: Move Stores to Feature Directories

| Current | Move To |
|---------|---------|
| `./stores/useUiStore.ts` | `features/workspace/stores/useUiStore.ts` |
| `./stores/useStudioStore.ts` | `features/studio/stores/useStudioStore.ts` |
| `./stores/useAudioStore.ts` | `features/studio/stores/useAudioStore.ts` |
| `./stores/useCharacterStore.ts` | `features/characters/stores/useCharacterStore.ts` |
| `./stores/useBillingStore.ts` | `features/billing/stores/useBillingStore.ts` |
| `./stores/useAssistantStore.ts` | `features/assistant/stores/useAssistantStore.ts` |
| `./stores/useRuntimeStore.ts` | `features/studio/stores/useRuntimeStore.ts` |

Update all import references across the codebase.

### Phase 4: Finalize — Remove the `app/workspace` directory

After all extractions, the remaining MainApp.tsx skeleton should be:

```typescript
export function MainApp({ setScreen }) {
  // ~20 lines: compose the extracted components
  return (
    <>
      <MobileNavDrawer ... />
      <WorkspaceHeader ... />
      <div className="workspace-layout">
        <SidebarRail ... />
        <StudioWorkspaceView ... />
        <V2RightPanel ... />
      </div>
      <EngineRuntimeStrip ... />
      <WorkspaceTour ... />
      <BillingModal ... />
    </>
  );
}
```

Target: <200 lines.

Delete old files after extraction:
```
rm frontend/src/app/workspace/MainApp.tsx
rm frontend/src/app/workspace/mainAppHelpers.ts
rm frontend/src/app/workspace/stores/
rm frontend/src/app/workspace/components/
rm frontend/src/app/workspace/hooks/
```

The remaining `app/workspace/` files (`WorkspaceScreen.tsx`, `WorkspaceMainApp.tsx`, `workspaceMainAppLoader.ts`, `WorkspaceRouteEntryScreen.tsx`, `workspaceBootstrap.ts`, `ResourceMonitor.tsx`) stay as-is.

---

## Workstream C: Seed VC v2 — Build from Modal Endpoint Pattern (voice-Flow)

### Source Reference
The reference implementation lives at `C:\Users\1wasi\OneDrive\Desktop\voice-Flow\`:
- **Backend:** `api/src/routes/voice-clone.ts` — D1 + R2 + Modal runtime (227 lines, real implementation)
- **Frontend:** `app/src/features/voice-cloning/VoiceCloneModal.tsx` — Clean modal for Modal reference attachment (444 lines)
- **Frontend API:** `app/src/features/voice-cloning/api.ts` — Real API client calling Modal endpoint

### Goal
Replace all stub/fake voice cloning with a real "Seed VC v2" implementation using the Modal runtime endpoint pattern. Remove v1 and stress test code.

### Current State
- **Frontend:** `seedVcVersion` is already hardcoded to `'v2'` in `VoiceCloningTabContent.tsx:1300`
- **Backend:** Entire `backend/src/routes/v2/voiceClone.ts` (136 lines) is stubs returning fake `{ configured: true, ready: true }` or hardcoded `{ status: 'completed' }`
- **DB Schema:** `jsonTable('voice_clone_jobs')` / `jsonTable('voice_clone_artifacts')` — schemaless
- **v1 Toggle:** Dead code in `sections/VoiceTrainingSection.tsx` — the v1 option is never reached
- **Stress Test:** `sections/VoiceCloneStressModal.tsx` + `voiceCloneStressHelpers.ts` — admin stress test code
- **Backups:** `backend/backup-v1/voiceClone.ts` (identical to active), `frontend/backup-v1/v1/voice-clone/` (dead Next.js route)

### Phase 1: DELETE v1 + Stress Test + Backups

**Delete these files entirely:**

```
# Backend backup (identical stub — dead)
rm backend/backup-v1/voiceClone.ts

# Frontend backup (Next.js dead route — refers to non-existent service)
rm -rf frontend/backup-v1/

# Stress test (admin-only, not needed for Seed VC v2 launch)
rm frontend/src/features/voice-cloning/sections/VoiceCloneStressModal.tsx
rm frontend/src/features/voice-cloning/voiceCloneStressHelpers.ts
```

**Modify files:**

**`frontend/src/features/voice-cloning/VoiceCloningTabContent.tsx`** — Remove stress test imports and references:
- Remove imports: `canViewVoiceCloneStressControls`, `deriveStressRpmFromConcurrency`, `getStressRuntimeDeviceLabel`, `getStressValidationMessage`, `isVoiceCloneStressActiveStatus`, `isVoiceCloneStressTerminalStatus`, `mapVoiceCloneStressError`, `normalizeVoiceCloneStressTarget`, `shouldPollVoiceCloneStressStatus` (from `voiceCloneStressHelpers`)
- Remove imports: `cancelVoiceCloneStressTest`, `fetchVoiceCloneStressTestStatus`, `startVoiceCloneStressTest`, `VoiceCloneStressBenchmarkTarget`, `VoiceCloneStressConfig`, `VoiceCloneStressStartRequest`, `VoiceCloneStressStatusResponse` (from `./api`)
- Remove the stress test rendering block (likely a conditional near the end of the component)
- This should reduce the file from ~3,427 lines to ~3,100 lines

**`frontend/src/features/voice-cloning/sections/VoiceTrainingSection.tsx`** — Remove v1 toggle, hardcode to v2:
- Remove `{ id: 'v1', label: 'Seed VC', detail: 'Classic voice conversion' }` option (line ~96-97)
- Remove `seedVcVersion` prop and `setSeedVcVersion` prop
- Remove all `seedVcVersion === 'v1'` conditional branches
- Any logic referencing `seedVcVersion` becomes always v2

**`frontend/src/features/voice-cloning/api.ts`** — Clean up v1 fallback logic:
- Remove `stripV1Suffix` function (lines ~269-271)
- Remove inline `/v1` path fallback logic (lines ~338-354)
- Remove stress test API calls: `startVoiceCloneStressTest`, `fetchVoiceCloneStressTestStatus`, `cancelVoiceCloneStressTest`, `VoiceCloneStressConfig`, `VoiceCloneStressStartRequest`, `VoiceCloneStressStatusResponse`, `VoiceCloneStressBenchmarkTarget`
- Keep ONLY: `renderVoiceClone`, `startVoiceCloneRenderJob`, `fetchVoiceCloneJobStatus`, `fetchVoiceCloneJobStatusByRequest`, `cancelVoiceCloneJob`, `separateVoiceAndBackgroundWithDemucs`, `fetchVoiceCloneStatus`

### Phase 2: Fix Database Schema (Turso Drizzle — from voice-Flow D1 pattern)

**Modify `shared/schema.ts`** — Replace jsonTable with real typed schema matching the voice-Flow D1 pattern:

```typescript
// BEFORE:
export const voiceCloneJobs = jsonTable('voice_clone_jobs', 'id', true);
export const voiceCloneArtifacts = jsonTable('voice_clone_artifacts', 'id', true);

// AFTER:
export const voiceCloneJobs = sqliteTable('voice_clone_jobs', {
  jobId: text('job_id').primaryKey(),
  uid: text('uid').notNull().references(() => userProfiles.uid),
  name: text('name').notNull().default('Unnamed Clone'),
  language: text('language').default('en'),
  status: text('status', { enum: ['pending', 'queued', 'running', 'completed', 'failed', 'cancelled'] }).notNull().default('pending'),
  progress: integer('progress').default(0),
  audioUrl: text('audio_url'),
  storageKey: text('storage_key'),
  outputUrl: text('output_url'),
  errorMessage: text('error_message'),
  createdAt: text('created_at').notNull().default(sql`(current_timestamp)`),
  updatedAt: text('updated_at').notNull().default(sql`(current_timestamp)`),
});

export const voiceCloneArtifacts = sqliteTable('voice_clone_artifacts', {
  id: text('id').primaryKey(),
  jobId: text('job_id').notNull().references(() => voiceCloneJobs.jobId, { onDelete: 'cascade' }),
  artifactType: text('artifact_type', { enum: ['reference_audio', 'cloned_audio'] }).notNull(),
  storageUrl: text('storage_url').notNull(),
  fileName: text('file_name'),
  fileSize: integer('file_size'),
  contentType: text('content_type').default('audio/wav'),
  createdAt: text('created_at').notNull().default(sql`(current_timestamp)`),
});
```

**Add indexes:**
```typescript
export const voiceCloneJobsUidIdx = index('vc_jobs_uid_idx').on(voiceCloneJobs.uid);
export const voiceCloneJobsStatusIdx = index('vc_jobs_status_idx').on(voiceCloneJobs.status);
```

### Phase 3: Rewrite Backend Route (Use Modal Runtime Pattern from voice-Flow)

**Rewrite `backend/src/routes/v2/voiceClone.ts`** — Replace ALL stubs with real implementation modeled after `C:\Users\1wasi\OneDrive\Desktop\voice-Flow\api\src\routes\voice-clone.ts`:

| Endpoint | Method | Implementation |
|----------|--------|---------------|
| `POST /voice-clone/jobs` | Create clone job | Validate input (audioUrl or audioBlob required), store blob in R2, create DB record via Drizzle, fire-and-forget to Modal runtime via `c.executionCtx.waitUntil(fetch('https://runtime.v-flow-ai.com/voice-clone/start', ...))`, return `{ jobId, status: 'pending' }` |
| `GET /voice-clone/jobs/:jobId` | Poll job status | Query DB by jobId + uid, return job record with status/progress/error/outputUrl |
| `GET /voice-clone/jobs` | List user's jobs | Query DB by uid, paginated (limit/offset), filterable by status, ordered by createdAt DESC |
| `DELETE /voice-clone/jobs/:jobId` | Delete job | Check ownership, clean up R2 storage, delete DB record |
| `GET /voice-clone/status` | Provider health | Return `{ configured: true, ready: true, provider }` (always true if Modal token is configured) |

**Key implementation details copied from voice-Flow:**
```
// POST /voice-clone/jobs
1. Parse body: { audioUrl, audioBlob, name, language }
2. Sanitize name (max 100 chars, strip HTML)
3. Get authenticated UID from middleware
4. Validate: audioUrl or audioBlob must be present
5. Generate jobId via crypto.randomUUID()
6. If audioBlob provided:
   a. Check max size (10MB)
   b. Decode base64 → Uint8Array
   c. Store in R2 at path `voice-clone/{jobId}/input.wav`
7. INSERT job record via Drizzle
8. If GEMINI_RUNTIME_ADMIN_TOKEN env var set:
   c.executionCtx.waitUntil(fetch('https://runtime.v-flow-ai.com/voice-clone/start', {
     method: 'POST',
     headers: { Authorization: 'Bearer ' + token },
     body: JSON.stringify({ jobId, audioUrl, storageKey, name, language }),
   }).catch(err => console.error('Failed to notify runtime:', err)))
9. Return { jobId, status: 'pending' }
```

**IMPORTANT:** Use only Web Crypto API (not Node.js crypto). The voice-Flow implementation uses `crypto.randomUUID()` (available in Cloudflare Workers), `Uint8Array`, `atob()`, and `TextEncoder` — all workerd-compatible.

### Phase 4: Update Frontend API Client

**Modify `frontend/src/features/voice-cloning/api.ts`:**

The existing `renderVoiceClone` and `startVoiceCloneRenderJob` functions already call `/voice-clone/render` and `/voice-clone/jobs/render`. The new backend route mounts on `/api/v1/voice-clone/*` (via the existing Hono router).

The frontend API already correctly calls:
- `POST /voice-clone/jobs/render` → handled by new backend → forwards to Modal runtime

**Add these new API functions** (from voice-Flow pattern):
```typescript
export const createVoiceCloneJob = async (payload: {
  audioUrl?: string;
  audioBlob?: string;
  name?: string;
  language?: string;
}): Promise<{ jobId: string; status: string }> =>
  requestVoiceCloneJson('/voice-clone/jobs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const listVoiceCloneJobs = async (params?: {
  page?: number;
  limit?: number;
  status?: string;
}): Promise<{ jobs: VoiceCloneJobStatusResponse[]; pagination: any }> => {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.limit) query.set('limit', String(params.limit));
  if (params?.status) query.set('status', params.status);
  return requestVoiceCloneJson(`/voice-clone/jobs?${query}`);
};

export const deleteVoiceCloneJob = async (jobId: string): Promise<void> =>
  requestVoiceCloneJson(`/voice-clone/jobs/${encodeURIComponent(jobId)}`, {
    method: 'DELETE',
  });
```

### Phase 5: Wire VoiceCloneModal to Use New Backend

**The `VoiceCloneModal.tsx`** (444 lines) already calls `renderVoiceClone()` which posts to `/voice-clone/render`. This endpoint will forward to the Modal runtime for actual processing.

Verify the modal's flow:
1. User uploads reference audio file
2. Modal fetches source voice preview audio
3. Modal calls `renderVoiceClone({ referenceAudioBase64, sourceAudioBase64, ... })`
4. Backend starts async Modal job, returns immediately with jobId
5. Modal polls status via `fetchVoiceCloneJobStatus(jobId)`
6. On completion, calls `onCloneCreated` with the result

**No changes needed to the modal itself** — the UI and API calls are already correct. Only the backend needs to become real.

### Phase 6: R2 Storage Integration

**Modify `backend/src/routes/v2/voiceClone.ts`** to use the existing R2 bucket binding:

```
Backend wrangler.jsonc should have binding: AUDIO_BUCKET or VF_NOVEL_STORAGE
```

Storage path pattern: `voice-clone/{jobId}/input.wav`
Access pattern: Upload via R2 binding, serve via signed URLs or direct download

### Phase 7: DB Migration

After modifying `shared/schema.ts`:
```
cd backend
npx drizzle-kit generate
npx drizzle-kit migrate
```

This creates migration SQL for the new typed `voice_clone_jobs` and `voice_clone_artifacts` tables.
The old `jsonTable` entries remain in the schema until data migration is confirmed.

### Phase 8: Clean Up VoiceCloningTabContent.tsx

Remove the `seedVcVersion` variable and any v1 branching:
- Line 118: `type SeedVcVersion = 'v1' | 'v2';` → remove, or keep as just `type SeedVcVersion = 'v2';`
- Line 1300: Remove `const seedVcVersion: SeedVcVersion = 'v2';` — no longer needed
- Any `seedVcVersion === 'v1'` conditionals → delete those branches
- Any `seedVcVersion === 'v2'` conditionals → keep but evaluate whether the conditional is still needed

### Files to DELETE (v1 cleanup)
| File | Reason |
|------|--------|
| `backend/backup-v1/voiceClone.ts` | Duplicate stub backup |
| `frontend/backup-v1/` | Dead Next.js routes |
| `sections/VoiceCloneStressModal.tsx` | Stress test — not for launch |
| `voiceCloneStressHelpers.ts` | Stress test helpers — not for launch |

### Files to MODIFY
| File | Changes |
|------|---------|
| `shared/schema.ts` | Replace `jsonTable('voice_clone_jobs')` with typed Drizzle table |
| `backend/src/routes/v2/voiceClone.ts` | Complete rewrite — real D1+R2+Modal pattern from voice-Flow |
| `frontend/src/features/voice-cloning/api.ts` | Remove stress/v1 API calls, add list/delete/create functions |
| `frontend/src/features/voice-cloning/VoiceCloningTabContent.tsx` | Remove stress imports, simplify v2-only |
| `frontend/src/features/voice-cloning/sections/VoiceTrainingSection.tsx` | Remove v1 toggle, hardcode to v2 |
| `backend/drizzle.config.ts` | No changes needed (already points to shared/schema.ts) |

---

## Workstream D: Retain Dev Credentials (Explicitly Kept)

### Goal
Keep the hardcoded dev credentials (`admin@voiceflow.local` / `rease1999`) exactly as-is.

### What to NOT touch

**These files remain UNCHANGED:**
- `backend/src/routes/auth.ts` — lines 120-130: the mock login with hardcoded credentials
- `backend/src/auth.ts` — lines 91-117: mock token verification bypass

### What to add (minimum safeguard, not removal)

Add a build-time env check in `wrangler.jsonc` to ensure `ENVIRONMENT` defaults to `production` when not explicitly set:

```jsonc
// backend/wrangler.jsonc
{
  "vars": {
    "ENVIRONMENT": "production"  // overridden to "development" in dev.vars
  }
}
```

This ensures the mock login route is naturally gated off in production deployments without removing any code.

---

## Execution Order

| Phase | Workstream | Estimated Effort | Dependencies |
|-------|-----------|-----------------|--------------|
| **1** | A.1 — Delete dead Next.js files | 1 hour | None |
| **2** | A.2 — Migrate 12 next/navigation imports | 2 hours | None |
| **3** | A.3 — Remove main.tsx, update index.html | 30 min | None |
| **4** | A.4 — Fix vite.config.ts aliases | 30 min | Phase 2 done |
| **5** | A.5 — Delete next-compat shim | 5 min | Phase 2 done |
| **6** | A.6 — Uninstall next dependencies | 10 min | Phase 1-5 done |
| **7** | B.1 — Extract 7 UI components from MainApp | 4 hours | None |
| **8** | B.2 — Extract 10 custom hooks from MainApp | 6 hours | Phase 7 done |
| **9** | B.3 — Move stores to feature directories | 2 hours | Phase 7-8 done |
| **10** | B.4 — Slim MainApp to <200 lines | 1 hour | Phase 7-9 done |
| **11** | C.1 — Delete v1/stress/backup files (4 deletions) | 30 min | None |
| **12** | C.2 — Fix voice clone DB schema (shared/schema.ts) | 1 hour | None |
| **13** | C.3 — Rewrite backend route (voice-Flow Modal pattern) | 3 hours | Phase 12 done |
| **14** | C.4 — Clean up frontend api.ts (remove stress/v1) | 1 hour | None |
| **15** | C.5 — Simplify VoiceTrainingSection (remove v1 toggle) | 30 min | None |
| **16** | C.6 — Strip stress imports from VoiceCloningTabContent | 30 min | Phase 14 done |
| **17** | C.7 — Run DB migration | 30 min | Phase 12 done |
| **18** | A.7 — Create RRv7 layout routes (if not done in pre-work) | 4 hours | Phase 1-6 done |
| **19** | A.8 — Create RRv7 route files for SPA-only routes | 3 hours | Phase 18 done |
| **20** | D — Verify dev credentials still work (QA) | 30 min | Ongoing |

### Estimated Total: ~34-36 hours of engineering work

---

## Rollback Plan

For each workstream:

**A (RR7 Consolidation):** Keep a branch copy of:
- `app/routes.ts` (original)
- `src/App.tsx` (original)
- `src/main.tsx` (original)

If hydration fails, revert the routes.ts changes and restore App.tsx. The Next.js files are already dead so their deletion is safe.

**B (MainApp Split):** Keep original `MainApp.tsx` as `MainApp.legacy.tsx`. If extracted components fail, import and use `MainApp.legacy` instead.

**C (Seed VC v2):** Before deleting v1/stress/backup files, move them to a temporary `_archive/` directory:
```
mkdir _archive/voice-clone-v1
mv backend/backup-v1 _archive/voice-clone-v1/
mv frontend/backup-v1 _archive/voice-clone-v1/
mv frontend/src/features/voice-cloning/sections/VoiceCloneStressModal.tsx _archive/voice-clone-v1/
mv frontend/src/features/voice-cloning/voiceCloneStressHelpers.ts _archive/voice-clone-v1/
```
If the new Modal runtime pipeline fails, restore old `voiceClone.ts` stub from `_archive/`. If the new DB schema causes issues, the old `jsonTable` entries can coexist.

---

## Success Criteria

| Metric | Current | Target |
|--------|---------|--------|
| Bundle size (initial JS gzipped) | ~300KB+ | <200KB |
| MainApp.tsx lines | 7,746 | <200 |
| Routing frameworks | 3 (RRv7 + RRv6 + Next.js) | 1 (RRv7 only) |
| next/navigation imports | 12 files | 0 |
| Voice cloning | Stub (fake data) | Real (Modal runtime pipeline, modeled from voice-Flow) |
| v1 code/stress tests | Present (v1 toggle + stress modal) | Removed (v1 deleted, stress deleted) |
| Backend backups | Present (backup-v1 duplicates) | Removed |
| Dev credentials | Present + working | Present + working (kept) |
| TypeScript `any` count | 613 | 0 (separate workstream) |
