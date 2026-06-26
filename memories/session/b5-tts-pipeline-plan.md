# B5-TTS-Pipeline: Fix Plan

## Issues

### 1. WAV→Opus compression
- **File**: `src/server/workers/tts-consumer.ts`
- **Fix**: Add `compressToOpus()` step after watermarking, before R2 put.
- **New file**: `src/server/services/audioCompression.ts`

### 2. CJK token miscount (text.length proxy)
- **Existing file**: `src/shared/audio/tokenEstimator.ts` — exists but unused
- **Fix**: Wire `estimateTtsTokens()` into VF billing pipeline:
  - `src/server/services/vf-service.ts`: Change `deductVfFromBalance` to accept text and use `estimateTtsTokens`
  - `src/features/wallet/vfConsumptionTracker.ts`: Same
  - `src/app/workspace/studioGenerationBudget.ts`: Same

### 3. No engine-level fallback
- **File**: `src/server/workers/tts-consumer.ts`
- **Fix**: In `handleTtsBatch`, if PRIME_V2 fails (non-policy), retry with PRIME tier, then VECTOR tier.

### 4. SHA-256 overhead for dedup
- **File**: `src/services/r2AudioCacheService.ts`
- **Fix**: Replace SHA-256 with FNV-1a non-cryptographic hash for cache keys.

### 5. novel import 60s vs batch 25s timeout mismatch
- **File**: `src/server/workers/tts-consumer.ts`
- **Fix**: Extract timeout constants. batch=25s, novel=60s.
