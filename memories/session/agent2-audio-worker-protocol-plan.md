# Agent 2: Audio Worker Protocol Fix — Plan

## Analysis
| File | Status |
|------|--------|
| `audioWorker.ts` | ❌ Response types are inconsistent (8 different type strings instead of normalized `'result'`/`'error'`) |
| `audioWorkerService.ts` | ✅ `onerror` handler already exists. `onmessage` already handles `type === 'error'` → reject, else → resolve. After worker sends `'result'`, this works unchanged. |
| `AudioPlayer.tsx` | ✅ Import `encodeBase64, decodeBase64` from `@/services/audioWorkerService` — both are exported, path is correct |

## Changes needed

### File 1: `audioWorker.ts` — 8 replacements
Change all response `type` values to `'result'`:
1. `'concatenate-result'` → `'result'`
2. `'encode-wav-result'` → `'result'`
3. `'convertFormat-result'` → `'result'`
4. `'normalizeAudio-result'` → `'result'`
5. `'chunkAudio-result'` → `'result'`
6. `'decodeAudio'` (response only) → `'result'`
7. `'encodeBase64'` (response only) → `'result'`
8. `'decodeBase64'` (response only) → `'result'`

### File 2: `audioWorkerService.ts` — Verified, no changes needed
- `onerror` handler IS present and correct
- `onmessage` handler correctly branches on `type === 'error'` for rejection
- After worker sends `'result'`, the `else` branch resolves correctly

### File 3: `AudioPlayer.tsx` — Verified, no changes needed
- Import `{ encodeBase64, decodeBase64 } from '@/services/audioWorkerService'` — both exported, path correct

## Verification
Run `npx tsc --noEmit --project tsconfig.vite.json` from frontend directory.
