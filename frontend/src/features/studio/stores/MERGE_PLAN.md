# Studio Store Merge Plan

## Current state

### `useStudioStore` (V1 — legacy mega-store)
**Location:** `stores/useStudioStore.ts`
**Purpose:** Monolithic store covering all Studio UI concerns — text input, generation settings, engine runtime status, editor tools, panel layout, etc.
**State shape (28 fields):** `text`, `settings`, `isGenerating`, `progress`, `generationTiming`, `engineSwitchInProgress`, `managedActiveEngine`, `ttsRuntimeStatus`, `ttsAccessState`, `studioMobilePanels`, `studioEditorMode`, `studioDirectorModeState`, `studioDirectorPreview`, `isStudioEditorFullscreen`, `customMusicTrackUpload`, `activeTab`, `studioRailTab`, `isStudioQueueModeEnabled`, `targetLang`, `isAiWriting`, `isStudioImporting`, `detectedLang`, `detectedSpeakers`, `previewState`

### `useStudioV2Store` (V2 — focused generation lifecycle store)
**Location:** `v2/studioStore.ts`
**Purpose:** Single source of truth for generation lifecycle (status, progress, audio result). Used by `GenerationIndicator` (reads) and `useStudioGeneration` / `StudioShellV2` (writes).
**State shape (5 fields):** `status`, `progress`, `audioUrl`, `errorMessage`, `job`

## Overlapping state

| V1 Field | V2 Field | Conflict |
|----------|----------|----------|
| `isGenerating: boolean` | `status === 'generating'` | Same conceptual state. V1 is boolean; V2 is tagged union with richer semantics. Components reading `isGenerating` from V1 may be stale when V2 updates. |
| `progress: number` | `progress: number` | Same field, same type. Components reading from one store will miss updates to the other. Actual updates may be racing between `useGenerationEngine` (writes V1) and `useStudioGeneration` (writes V2). |

## Merge strategy

**Goal:** Eliminate dual-writer problem + stale reads. Make `useStudioStore` the single store and deprecate `useStudioV2Store`.

1. **Phase 1 — Bridge (immediate, non-breaking):**
   - Add `useCombinedGenerationState()` selector to `useStudioStore.ts` that reads `isGenerating` from V1 and `status` from V2, merging into a unified return.
   - No consumers are changed yet — this just provides a coordination point for new code.

2. **Phase 2 — Migrate writes to V1:**
   - Move `status`, `progress`, `audioUrl`, `errorMessage`, `job` fields from `useStudioV2Store` into `useStudioStore`.
   - Add corresponding actions: `startGeneration`, `completeGeneration`, `failGeneration`, `cancelGeneration`, `setStatus`, `reset`.
   - Keep V1's existing `isGenerating` + `setIsGenerating` as derived aliases (or remove and update all callers).

3. **Phase 3 — Update consumers:**
   - Rewrite `GenerationIndicator` to read from `useStudioStore` (the merged fields).
   - Rewrite `useStudioGeneration` to write to `useStudioStore` instead of `useStudioV2Store`.
   - Rewrite `StudioShellV2` writes to use `useStudioStore`.

4. **Phase 4 — Remove V2 store:**
   - Delete `v2/studioStore.ts`.
   - Remove `selectIndicatorVisible` export.
   - Update barrel (`stores/index.ts`) and any remaining V2 imports.
   - Verify `GenerationIndicator` works correctly.

## Risk

| Risk | Severity | Mitigation |
|------|----------|------------|
| **Stale generation indicator** after merge if progress sync is missed | High | Phase 1 bridge provides immediate coordination. Phase 2 ensures single-writer discipline. |
| **Race condition** between `useGenerationEngine` (writes V1 `isGenerating`) and `useStudioGeneration` (writes V2 `status`) | High | Single-store approach eliminates this entirely. Until then, the bridge selector reads both and returns a unified boolean. |
| **Re-render cascade** if merged store grows too large | Medium | Zustand's selector-based subscriptions already mitigate this. Existing fine-grained selectors in `useGenerationEngine` already use `useShallow`. |
| **Missed consumers** — some component reads `isGenerating` from V1 in a way that bypasses the bridge | Medium | grep all `isGenerating` usages and audit each one. There are 40+ matches to review. |
| **`GenerationIndicator` visibility logic** depends on `pathname !== '/app/studio'` — this is layout logic mixed into state | Low | Can be kept as-is or moved to a layout-level concern. No impact from merge. |
| **Backward compatibility** — exported `useStudioStore` from barrel must not break | Low | The store is re-exported from `index.ts`. Merge adds fields, never removes them. Phase 1 is purely additive. |
