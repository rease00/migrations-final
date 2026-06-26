# B5-TTS-Pipeline: Results

## Verification
- ✅ All 9 modified files pass TypeScript type check (0 errors)
- ✅ Only pre-existing error in `VoiceLibrarySection.tsx` (not related to our changes)
- ✅ Each fix was verified individually with `get_errors`

## Changes Made

| # | Fix | Files | Status |
|---|-----|-------|--------|
| 1 | WAV→Opus compression | `audioCompression.ts` (NEW), `tts-consumer.ts` | ✅ |
| 2 | CJK token miscount | `vfConsumptionTracker.ts`, `vf-service.ts`, `studioGenerationBudget.ts` | ✅ |
| 3 | Engine-level fallback | `tts-consumer.ts` | ✅ |
| 4 | SHA-256 → FNV-1a | `fnv.ts` (NEW), `r2AudioCacheService.ts`, `indexedDbCache.ts` | ✅ |
| 5 | Timeout consolidation | `tts-consumer.ts` | ✅ |

## Files Modified (9)
1. `src/server/workers/tts-consumer.ts` — Fallback chain, compression integration, timeouts
2. `src/server/services/audioCompression.ts` — NEW: Opus compression module
3. `src/features/wallet/vfConsumptionTracker.ts` — Token-aware VF billing (estimateVfCost, checkVfSufficiency)
4. `src/server/services/vf-service.ts` — Token-aware deduction (deductVfFromBalance)
5. `src/app/workspace/studioGenerationBudget.ts` — New token-aware estimator
6. `src/services/r2AudioCacheService.ts` — FNV-1a cache keys (no more SHA-256)
7. `src/shared/utils/fnv.ts` — NEW: Shared FNV-1a utility
8. `src/shared/audio/indexedDbCache.ts` — Uses shared FNV utility
9. `src/shared/audio/tokenEstimator.ts` — (pre-existing, now wired into billing pipeline)
