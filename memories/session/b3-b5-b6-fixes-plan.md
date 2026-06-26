# Fix Plan: B3, B5, B6 Issues

## Fix 1 (B3-1): Make Turnstile mandatory
- File: `api.auth.ts` lines 320-340
- Change from optional `if (turnstileToken)` to required check with error return

## Fix 2 (B5-1): Fix Vertex AI wrong auth header
- File: `vertexAiRest.ts` line ~594
- Change `Authorization: Bearer ${project.apiKey}` to `X-Goog-Api-Key: project.apiKey`

## Fix 3 (B5-2): Fix isCloudTtsConfigured() never awaited
- File: `api.v2.tts.ts` line ~400
- Add `await` before `isCloudTtsConfigured()`

## Fix 4 (B5-3): Add timeout to TTS fetch calls
- File: `vertexAiRest.ts` line ~586
- Wrap fetch with AbortController + 60s timeout

## Fix 5 (B6-1): Fix coupon TOCTOU race
- File: `api.v2.billing.ts` lines ~484-520
- Replace SELECT-then-INSERT with INSERT + catch UNIQUE constraint
