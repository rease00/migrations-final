# Fix Plan — MainAppContent.tsx + MainAppShell.tsx Type Errors

## MainAppContent.tsx (19 errors)

### Imports
- Change `import type { WorkspaceTab }` → `import { WorkspaceTab }` (need enum value for comparisons)
- Add `type StudioEditorMode, type ActiveTtsEngineKey` to types import

### TS2367 (6x) — Dead comparisons
All `activeTab === 'studio'|'voice-cloning'|'billing'|'admin'` must use `WorkspaceTab.STUDIO|VOICE_CLONING|BILLING|ADMIN`

### TS2322 (13x) — Function signature mismatches
1. AdminTabContent.onToast: wrap `showToast` → `(msg) => showToast(msg, 'info')`
2. initialOpsTab: cast `initialAdminOpsTab as union`
3. V2RightPanel.v2RightActiveTab: cast
4. V2RightPanel.setV2RightActiveTab: wrap
5. V2RightPanel.setV2Presets: wrap
6. V2RightPanel.setV2DeletedHistoryIds: wrap
7. V2RightPanel.activateTtsEngine: wrap + return Promise.resolve
8-13. StudioWorkspaceViewWrapper: wrap setText, cast studioEditorMode, wrap showToast, wrap setStudioEditorMode, wrap setIsStudioEditorFullscreen, cast activeGenerationEngine

## MainAppShell.tsx (5 errors)
### Imports
- Add `GenerationSettings, type ActiveTtsEngineKey` from `@/types`

### TS2740 + TS2322
1. settings: change interface from `Record<string, any>` to `GenerationSettings`
2. activateTtsEngine: wrap
3. setCenterOpen: wrap
4. showToast: wrap
5. activeGenerationEngine: cast
