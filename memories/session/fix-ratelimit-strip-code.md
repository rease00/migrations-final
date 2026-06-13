# Fix Rate Limiting — Strip Code-Based, Configure WAF 15 RPM

## Current State
- `wrangler.jsonc` ✅ Has all 6 rate limiters with correct RPMs (TTS/VC=15, API=60, ADMIN=30, AUTH=10, PUBLIC=30)
- `rateLimit.ts` ✅ Pure CF-native module, no DB/software rate limiting
- `apiWrapper.ts` ✅ Uses `checkNativeRateLimit` with CF bindings
- `entry.worker.ts` ✅ CF native rate limiting in fetch handler before routing
- `service.ts` ❌ Dangling `consumeUniversalTtsRateLimit(uid)` call (file deleted)
- `tests/userRateLimit.test.ts` ❌ Imports from deleted file
- `tests/audioNovelLiveStreaming.test.ts` ❌ Imports from deleted file

## Plan
1. Fix `service.ts` — Remove `consumeUniversalTtsRateLimit` call, replace with comment
2. Fix `audioNovelLiveStreaming.test.ts` — Remove deleted import
3. Delete `userRateLimit.test.ts` — Function tested no longer exists
4. Type check
