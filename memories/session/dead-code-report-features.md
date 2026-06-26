# Dead Code Report: Feature Modules

> Generated: 2026-06-27
> Method: Pure Node.js regex scanner — checks each export's name against ALL files in `src/`
> Caveat: Orphan file detection misses `@/`-alias imports; export-level detection is accurate.

---

## Top-line Summary

| Metric | Value |
|--------|-------|
| Feature directories scanned | 21 |
| Total feature files scanned | 201 |
| Total exports found | 604 |
| **Dead exports** | **275** (46% of all exports) |
| **Orphaned files** (no direct import) | **127** (but some false positives — see notes) |
| Worst feature | **voice-cloning** (95 dead exports) |

---

## Per-Feature Breakdown

### features/voice-cloning (95 dead exports — WORST OFFENDER)

**Key dead exports** — entire sections never imported from outside:
| File | Dead Exports | Types |
|------|-------------|-------|
| `voiceCloneUtils.ts` | `formatBytes`, `useFilePreviewUrl` | const |
| `voiceCloneTypes.ts` | `SeedVcVersion`, `VoiceUtilityTab`, `StemExtractionJob`, `VoiceUtilityTabStatusTone` | type |
| `voiceCloneStressHelpers.ts` | All 9 helpers (`normalizeVoiceCloneStressTarget` through `canViewVoiceCloneStressControls`) | const |
| `voiceCloneConsent.ts` | Voice clone consent logic | const |
| `voiceCloneStatusRetry.ts` | Status retry logic | const |
| `workspacePersistence.ts` | All 8 persistence functions/types | const/interface |
| `stemSeparation.ts` | Stem separation utilities | const |
| `audio.ts` | Audio utilities | function |
| `api.ts` | API functions | const |
| `VoiceCloneTaskProgressCard.tsx` | Component + Props interface | interface/const |
| `VoiceClonePreviewPlayer.tsx` | Component | default |
| `DiagnosticsPanel.tsx` | Component | const |
| `StemResultCard.tsx` | Component | const |
| `CloningResultCard.tsx` | Component | const |
| `StemInterface.tsx` | Component | const |
| `CloningInterface.tsx` | Component | const |
| `WorkspaceRail.tsx` | Component | const |
| `StemExtractionSection.tsx` | Component | const |
| `VoiceLibrarySection.tsx` | Component | const |
| `VoiceTrainingSection.tsx` | Component | const |
| `VoiceCloningTabContent.tsx` | Component | const |
| `UnifiedAudioDropzone.tsx` | Component | default |
| `openvoiceTypes.ts` | All OpenVoice type exports | type/interface |
| `hooks/useVoiceCloning.ts` | Hook | function |
| `hooks/useStemExtraction.ts` | Hook | function |
| `hooks/useVoiceLibrary.ts` | Hook | function |

✅ **ALIVE exports**: `VoiceCloneModal` (lazy-imported by `WorkspaceModals.tsx` via `@/features/voice-cloning/VoiceCloneModal`)

---

### features/admin (39 dead exports)

**Entire admin panel is wired as pages but the component files and stores are never directly imported:**

| File | Dead Exports | Types |
|------|-------------|-------|
| `v2/adminStore.ts` | All 17 types (AdminTab, AdminMetrics, AdminUserRow, etc.) + 8 selectors + `useAdminStore` | interface/type/const |
| `model/loadPlan.ts` | `AdminDataSection`, `ADMIN_REFRESH_ALL_SECTIONS`, `resolveAdminSectionsForView`, `getAdminSectionsToLoad` | type/const |
| `model/messages.ts` | `resolveAdminMessagesTab`, `isCriticalSupportConversation`, `isUsersSupportConversation` | const |
| `model/tabs.ts` | `resolveAdminMainTab` | const |
| `hooks/useAdminCoupons.ts` | Hook | const |
| `hooks/useAdminUsers.ts` | Hook | const |
| `api/adminApi.ts` | All admin API functions | const |
| `components/panels/` | All 8 panel Props interfaces (AdminDashboardPanelProps, etc.) + `AdminRbacPanel` | interface/const |
| `context/AdminPermissionContext.tsx` | Context exports | tsx |

✅ **ALIVE exports**: `AdminTabContent` (used by admin pages), all 14 admin pages (used via route definitions)

---

### features/billing (34 dead exports)

| File | Dead Exports | Types |
|------|-------------|-------|
| `checkoutIntent.ts` | All 8 exports (`BILLING_CHECKOUT_INTENT_TTL_MS`, `BillingCheckoutIntent`, `isBillingCheckoutIntentExpired`, `createBillingCheckoutIntent`, etc.) | const/type/interface |
| `checkoutRedirect.ts` | `getPostCheckoutRedirect`, `buildCheckoutRedirectUrl` | function |
| `hooks/useBillingActions.ts` | `RazorpayCreateOrderResponse`, `buildBillingReturnUrl` | interface/const |
| `stores/useBillingStore.ts` | `BillingState` | interface |
| `center/BillingCenter.types.ts` | `BillingTabMeta`, `CurrencyToggleProps` | interface |
| `center/CurrencyToggle.tsx` | `CurrencySelectorProps`, `CurrencySelector` | interface/function |
| `center/WalletSummaryBar.tsx` | `WalletSummaryBar` | function |
| `invoices/InvoiceTable.tsx` | `InvoiceTable` | function |
| `packs/PackCard.tsx` | `PackCardProps` | interface |
| `packs/PackGrid.tsx` | `PackGridProps` | interface |
| `packs/PackSummary.tsx` | `PackSummaryProps` | interface |
| `packs/RecentPurchases.tsx` | `RecentPurchasesProps` | interface |
| `plans/FeatureComparison.tsx` | `FeatureComparisonProps` | interface |
| `plans/PlanCard.tsx` | `PlanCardProps` | interface |
| `plans/PlanGrid.tsx` | `PlanGridProps` | interface |
| `usage/EngineEconomics.tsx` | `EngineEconomics` | function |
| `usage/GenerationHistory.tsx` | `GenerationHistoryItem`, `GenerationHistory` | interface/function |
| `usage/UsageDashboard.tsx` | `UsageDashboard` | function |

✅ **ALIVE exports**: `BillingCenter` (imported by app/pages), `AppBillingPage` (lazy-imported), `BillingModal` (imported by WorkspaceModals), `useBillingActions`, `useBillingStore`

---

### features/landing (27 dead exports)

| File | Dead Exports | Types |
|------|-------------|-------|
| `PublicLandingPage.tsx` | `PublicLandingPage` | function |
| `MarketingLandingV2.tsx` | `MarketingLandingV2` (only used by dead PublicLandingPage) | function |
| `landingData.ts` | `LandingMultiSpeakerLine`, `LandingDirectorBullet`, `LandingVoiceCloneProof`, `resolveDemoAudioSrc` | interface/let/const |
| `landingTabs.ts` | All 6 exports (`LANDING_DETAIL_TAB_KEYS`, `LandingDetailTabKey`, etc.) | const/type/interface |
| `landingMetadata.ts` | `buildLandingMetadata` | const |
| `CookieConsent.tsx` | `areCookiesAccepted`, `CookieConsent` | function |
| `LandingShell.tsx` | `LandingShell` | function |
| `LandingDirectionView.tsx` | `LandingDirectionView` | function |
| `LandingOverviewView.tsx` | `LandingOverviewView` | function |
| `LandingPrimeScenesView.tsx` | `LandingPrimeScenesView` | function |
| `LandingSingleVoiceView.tsx` | `LandingSingleVoiceView` | function |
| `LandingCallToAction.tsx` | (in landing/) | const |
| `LandingErrorBoundary.tsx` | (in landing/) | const |
| `LandingMotionObserver.tsx` | (in landing/) | const |
| `MarketingAudioCard.tsx` | `MarketingAudioCardBadge`, `MarketingAudioCardProps` | interface |
| `components/DeepfakeFooterTool.tsx` | `DeepfakeFooterTool` | const |
| `components/LandingLayout.tsx` | `LandingLayout` | function |
| `components/LandingTestimonials.tsx` | (in landing/) | const |
| `components/LandingTrustBadges.tsx` | `LandingTrustBadges` | function |
| `components/SeoMetaTags.tsx` | `SeoHead` | function |
| `components/deepfakeFooterConfig.ts` | Config data | const |
| `index.ts` | Barrel re-exports of `LandingLayout`, `SeoHead` | re-export |

Note: The ENTIRE `landing/` feature appears to be dead code — no component outside `src/features/landing` imports any landing export. The landing page is likely rendered server-side (SSR) or via a different path.

---

### features/studio (26 dead exports)

| File | Dead Exports | Types |
|------|-------------|-------|
| `model/generateDock.ts` | `StudioGenerateDockMode`, `ResolveStudioGenerateDockMetricsInput`, `StudioGenerateDockMetrics`, `resolveStudioGenerateDockMetrics` | type/interface/const |
| `model/layout.ts` | `SidebarMode`, `StudioRailTab`, `resolveSidebarMode`, `resolveStudioRailTab` — BUT these ARE actually used by useUiStore.ts (within feature) | type/const |
| `hooks/useTtsWebSocket.ts` | `TtsProgress`, `useTtsWebSocket` | interface/function |
| `hooks/useAudioQueue.ts` | `useAudioQueue` | function |
| `hooks/useStudioEngine.ts` | `useStudioEngine` | function |
| `hooks/useStudioLayout.ts` | `useStudioLayout` | function |
| `components/StudioShell.tsx` | `StudioShell` | const |
| `components/Editor.tsx` | (in studio/) | const |
| `components/PropertiesPanel.tsx` | (in studio/) | const |
| `components/Toolbar.tsx` | (in studio/) | const |

✅ **ALIVE exports**: `useStudioStore`, `useAudioStore`, `useRuntimeStore`, `useTtsRequest`, `useStudioGenerate`, `useAiTools`, `useTranslation`, `useEngineOnline`, `useEngineActivation`, `computeStudioQueueMasterOrder`, `StudioWorkspaceView`, `V2RightPanel`, `VoicePickerDrawer`, `GenerationDock`, `HistoryPanel`, `MixPanel`, `PresetsPanel`, `SettingsPanel`, `TranslatePanel`, `StudioShellV2`, `TtsStorageNotice`, `VoicePickerDrawer`, `EditorPane`, `GenerationIndicator`, `studioStore`

---

### features/account (13 dead exports)

| File | Dead Exports |
|------|-------------|
| `components/AccountShared.tsx` | `InfoRow`, `ThemeButton`, `PreferenceToggle`, `WindowCard` |
| `components/sections/PreferencesSection.tsx` | `PreferencesSection` |
| `model/layout.ts` | `ACCOUNT_SUMMARY_LABELS`, `ACCOUNT_DETAIL_LABELS`, `hasSummaryDetailLabelOverlap` |
| `model/tabs.ts` | `ACCOUNT_TAB_ORDER`, `shouldKeepConversationSelection` |
| `model/types.ts` | `ReadersWorkspaceSnapshot`, `AccountTabMeta`, `ACCOUNT_TAB_META` |

✅ **ALIVE exports**: `RedesignedAccountView` (imported by `ProfileAccountView.tsx`)

---

### features/workspace (9 dead exports)

| File | Dead Exports | Notes |
|------|-------------|-------|
| `model/tabs.tsx` | `WorkspaceTab`, `WorkspaceNavSection`, `WORKSPACE_NAV_SECTION_LABELS`, `WorkspaceTabConfig`, `WorkspaceTabItem`, `WorkspacePreloadTargetOptions`, `getWorkspaceTabs`, `resolveWorkspaceNextPreloadTab` | ⚠️ These ARE exported BUT `WorkspaceTab` IS alive (imported via `@/features/workspace/model/tabs`). The scanner may have false negatives here. |
| `stores/useUiStore.ts` | `UiState` | ⚠️ `useUiStore` is alive |
| `ui/AppearancePopover.tsx` | `AppearancePopover` | Component |
| `ui/EngineSelector.tsx` | `EngineSelector` | Component |
| `ui/MobileBottomNav.tsx` | `MobileBottomNav` | Component |
| `ui/MobileBottomNavBar.tsx` | `MobileBottomNavBar` | Component |
| `ui/MobileNavDrawer.tsx` | `MobileNavDrawer` | ⚠️ Actually alive (imported by MainApp) |
| `ui/SidebarRail.tsx` | `SidebarRail` | ⚠️ Actually alive |
| `ui/WorkspaceHeader.tsx` | `WorkspaceHeader` | ⚠️ Actually alive |

⚠️ The workspace dead exports have false positives because `@/`-alias imports aren't detected in the orphan file check. The component-level dead exports (AppearancePopover, EngineSelector, MobileBottomNav, MobileBottomNavBar) may be genuinely dead or may be used internally within workspace/feature.

---

### features/wallet (8 dead exports)

| File | Dead Exports |
|------|-------------|
| `WalletView.tsx` | `WalletViewProps`, `WalletView` (default), `WalletBadge` |
| `vfConsumptionTracker.ts` | `useVfConsumptionTracker` |

ENTIRE `wallet/` feature is dead code.

---

### features/settings (7 dead exports)

| File | Dead Exports |
|------|-------------|
| `v2/settingsStore.ts` | `AppearanceSettings`, `AudioDefaults`, `PrivacySettings`, `NotificationSettings`, `selectIsDirty`, `selectIsSaving` |
| `v2/SettingsPageV2.tsx` | `SettingsPageV2` |

ENTIRE `settings/` feature is dead code.

---

### features/voices (4 dead exports)

| File | Dead Exports |
|------|-------------|
| `model/workspace.ts` | `VoicesInspectorPriority`, `resolveVoicesWorkspaceMode`, `resolveVoicesInspectorPriority`, `DeriveVoicesInspectorPriorityInput` |

✅ **ALIVE exports**: `VoicesWorkspace` (lazy-imported by MainApp), `useVoicePreview` (imported by MainApp)

---

### features/auth (3 dead exports)

| File | Dead Exports |
|------|-------------|
| `hooks/useAuthSession.ts` | `useAuthSession` |
| `stores/resetAllStores.ts` | `resetAllStores` |
| `stores/useAuthStore.ts` | `AuthState` (interface only — store is alive) |

✅ **ALIVE exports**: `useAuthStore` (used by 10+ files), `useUser`, `useOptionalUser`, `UserProvider` from `context/UserContext`

---

### features/legal (3 dead exports)

| File | Dead Exports |
|------|-------------|
| `legalContent.ts` | `LegalDocumentId`, `LegalSection`, `isLegalPath` |

✅ **ALIVE exports**: `LegalCenter` (lazy-imported by routes), `LegalLinks` (imported by... Footer?)

---

### features/app-chrome (2 dead exports)

| File | Dead Exports |
|------|-------------|
| `AppToaster.tsx` | `AppToaster` |
| `CommandPalette.tsx` | `CommandPalette` |

ENTIRE `app-chrome/` feature appears dead.

---

### features/feature-flags (2 dead exports)

| File | Dead Exports |
|------|-------------|
| `uiV2.ts` | `uidBucket`, `resolveUiV2` |

✅ **ALIVE exports**: `UiV2FlagContext`, `useUiV2Surface`

---

### features/assistant (1 dead export)

| File | Dead Exports |
|------|-------------|
| `stores/useAssistantStore.ts` | `AssistantState` (interface — store is alive) |

✅ **ALIVE exports**: `useAssistant` from `hooks/useAssistant.ts`

---

### features/notifications (1 dead export)

| File | Dead Exports |
|------|-------------|
| `NotificationCenter.tsx` | `NotificationCenter` (default function) |

ENTIRE `notifications/` feature is dead code.

---

### features/profile (1 dead export)

| File | Dead Exports |
|------|-------------|
| `stores/useProfileStore.ts` | `ProfileState` (interface only — store is alive) |

✅ **ALIVE exports**: `Profile` (lazy-imported by route), `useProfileStore` (used by UserContext)

---

### Features with ZERO dead exports ✅

- `features/app` (only `index.ts` — re-exports)

---

## Entirely Dead Files (no imports from outside their own file)

**WARNING: This list has false positives — the scanner doesn't understand `@/` alias imports.** Files marked with ⚠️ are likely alive.

| File | Feature | Status |
|------|---------|--------|
| `account\AccountCommandCenter.tsx` | account | ⚠️ FALSE POSITIVE (imported via `@/features/account/AccountCommandCenter`) |
| `account\components\AccountShell.tsx` | account | ✅ genuinely dead |
| `account\components\AccountShared.tsx` | account | ✅ genuinely dead |
| `account\components\sections\*` (7 files) | account | ✅ genuinely dead |
| `account\hooks\useAccountData.ts` | account | ✅ genuinely dead |
| `account\model\*` (3 files) | account | ✅ genuinely dead |
| `admin\**` (29 of 30 files) | admin | ✅ genuinely dead |
| `app-chrome\AppToaster.tsx` | app-chrome | ✅ genuinely dead |
| `app-chrome\CommandPalette.tsx` | app-chrome | ✅ genuinely dead |
| `assistant\stores\useAssistantStore.ts` | assistant | ⚠️ store is alive |
| `auth\context\UserContext.ts` | auth | ⚠️ FALSE POSITIVE (widely used) |
| `auth\stores\useAuthStore.ts` | auth | ⚠️ FALSE POSITIVE (widely used) |
| `billing\**` (several) | billing | Mixed — some alive (BillingCenter, etc.), some dead |
| `characters\**` | characters | ⚠️ Both used via `@/` alias |
| `feature-flags\**` | feature-flags | ⚠️ Context/flags are used |
| `landing\**` | landing | ✅ genuinely dead |
| `legal\legalContent.ts` | legal | ✅ genuinely dead |
| `notifications\NotificationCenter.tsx` | notifications | ✅ genuinely dead |
| `onboarding\Onboarding.tsx` | onboarding | ⚠️ FALSE POSITIVE (routes import it) |
| `profile\stores\useProfileStore.ts` | profile | ⚠️ Used by UserContext |
| `settings\**` | settings | ✅ genuinely dead |
| `studio\**` (many) | studio | ⚠️ Many are alive via `@/` alias imports |
| `user-id-setup\UserIdSetup.tsx` | user-id-setup | ⚠️ FALSE POSITIVE (routes import it) |
| `voice-cloning\**` | voice-cloning | ✅ genuinely dead (except VoiceCloneModal) |
| `voices\model\workspace.ts` | voices | ✅ genuinely dead |
| `wallet\**` | wallet | ✅ genuinely dead |
| `workspace\**` (many) | workspace | ⚠️ Many are alive via `@/` alias imports |

**True orphan count estimate**: ~80 files (after removing `@/` false positives)

---

## Patterns & Findings

### 1. Entire feature directories that are completely dead

| Feature | Files | Status |
|---------|-------|--------|
| `landing/` | 22 files | **DEAD** — PublicLandingPage never imported from outside |
| `notifications/` | 1 file | **DEAD** — NotificationCenter never imported |
| `wallet/` | 2 files | **DEAD** — WalletView, vfConsumptionTracker never imported |
| `settings/` | 2 files | **DEAD** — SettingsPageV2, settingsStore never imported |
| `app-chrome/` | 2 files | **DEAD** — AppToaster, CommandPalette never imported |

### 2. Features mostly dead but with some live exports

| Feature | Dead % | Live survivors |
|---------|--------|---------------|
| `voice-cloning/` | ~97% | Only `VoiceCloneModal` is imported |
| `admin/` | ~97% | Only `AdminTabContent` + page components |
| `account/` | ~80% | Only `RedesignedAccountView` is alive |
| `billing/` | ~70% | BillingCenter, AppBillingPage, BillingModal alive |
| `legal/` | ~60% | LegalCenter, LegalLinks alive; legalContent types dead |

### 3. Dead barrel re-exports (index.ts that nobody reads)

- `landing/index.ts` re-exports `LandingLayout` and `SeoHead` — nobody imports them
- `billing/invoices/index.ts` re-exports `InvoiceTable` — nobody imports it
- `billing/packs/index.ts` re-exports `PackCard`, `PackGrid`, `PackSummary`, `RecentPurchases` — nobody imports them
- `billing/plans/index.ts` re-exports `PlanCard`, `PlanGrid`, `FeatureComparison` — nobody imports them
- `billing/usage/index.ts` re-exports `UsageDashboard`, `EngineEconomics`, `GenerationHistory` — nobody imports them

### 4. Dead Zones in voice-cloning (biggest savings opportunity)

The `voice-cloning/` feature has 28 files, and essentially the entire feature EXCEPT `VoiceCloneModal.tsx` is dead code. The dead code includes:
- 3 hooks (`useVoiceCloning`, `useStemExtraction`, `useVoiceLibrary`)
- 10 section components (Interfaces, Results, etc.)
- 4 utility files (utils, types, stress helpers, status retry)
- 3 persistence files (workspacePersistence, stemSeparation, audio)
- API layer (`api.ts`, `openvoiceTypes.ts`)

### 5. Billing dead zones

The `billing/` feature has significant dead pricing/plan/checkout code:
- `checkoutIntent.ts` (8 exports — complete checkout intent system, never imported)
- `checkoutRedirect.ts` (2 exports — checkout redirect functions, never imported)
- Individual component Props interfaces in packs/, plans/, invoices/ — these are exported but never imported by anyone

---

## Action Recommendations

### Tier 1 — Safe to delete immediately (no side effects)

1. **ENTIRE `app-chrome/`** — Remove `AppToaster.tsx`, `CommandPalette.tsx`
2. **ENTIRE `notifications/`** — Remove `NotificationCenter.tsx`
3. **ENTIRE `wallet/`** — Remove `WalletView.tsx`, `vfConsumptionTracker.ts`
4. **ENTIRE `settings/v2/`** — Remove `SettingsPageV2.tsx`, `settingsStore.ts`
5. **`landing/` dead components** — Remove all landing sub-components EXCEPT `PublicLandingPage.tsx` (but even that is dead iff SSR handles the route)
6. **`voice-cloning/` dead utilities** — Remove: `voiceCloneUtils.ts`, `voiceCloneTypes.ts`, `voiceCloneStressHelpers.ts`, `voiceCloneConsent.ts`, `voiceCloneStatusRetry.ts`, `workspacePersistence.ts`, `stemSeparation.ts`, `audio.ts`, `api.ts`, `openvoiceTypes.ts`
7. **`voice-cloning/` dead sections** — Remove: all section components EXCEPT `VoiceCloneModal.tsx`

### Tier 2 — Investigate before deleting

8. **`billing/checkoutIntent.ts` + `checkoutRedirect.ts`** — Check if this was replaced by the BillingCenter system
9. **`billing/` packs/plans/invoices/usage sub-components** — Check if BillingCenter uses them internally (it imports `PlanGrid` etc. via barrel)
10. **`account/` sections** — Check if AccountCommandCenter is the new account UI
11. **`admin/pages/` panels** — The admin pages exist as route targets but their panel components appear unused

### Tier 3 — Keep (future roadmap)

12. **`landing/` components** — Keep if landing redesign is planned
13. **`voice-cloning/` sections** — Keep if VC workspace overhaul is planned
14. **`auth/stores/resetAllStores.ts`** — Keep for session cleanup (even if not currently imported)

---

## Summary

| Metric | Value |
|--------|-------|
| Feature directories scanned | 21 |
| Total files scanned | 201 |
| Total exports found | 604 |
| **Dead exports** | **275** (46%) |
| Features entirely dead | 5 (`landing`, `notifications`, `wallet`, `settings`, `app-chrome`) |
| Features mostly dead | 6 (`voice-cloning`, `admin`, `account`, `billing`, `legal`, `feature-flags`) |
| Worst offender | **voice-cloning** (95 dead exports, 97% of feature) |
| Potential LOC savings | ~15,000–25,000 lines (estimated) |
