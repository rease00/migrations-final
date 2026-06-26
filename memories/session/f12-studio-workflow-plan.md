# F12-Studio-Workflow Execution Plan

## Phase 1: Remove Dead v1 Components
- Delete: `StudioShell.tsx`, `Editor.tsx`, `PropertiesPanel.tsx`, `Toolbar.tsx` from `features/studio/components/`

## Phase 2: Remove Unused Duplicate Hooks
- Delete: `v2/hooks/useStudioGeneration.ts`, `v2/hooks/useStudioDraft.ts` (zero imports)

## Phase 3: Fix Generation State Desync
- In `useStudioGeneration.ts`: subscribe to store `reset` actions to sync local state
- In `studioStore.ts`: add a callback mechanism or have `useStudioGeneration` listen for resets

## Phase 4: Verify
- TypeScript type check
- Build verification
- Report findings
