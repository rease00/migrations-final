# Phase 7: Performance Optimization Plan

## Task 7a: Split api.auth 763KB chunk
- Add `'vendor-auth': ['better-auth', 'better-auth/*']` to manualChunks in `vite.config.ts`
- File: `frontend/vite.config.ts`

## Task 7b: Enable Smart Placement
- Add `"placement": { "mode": "smart" }` to `wrangler.jsonc`
- File: `frontend/wrangler.jsonc`

## Task 7c: Parallelize TTS pipeline
- Parallelize sequential `for...of` + `await` loop in `studio/service.ts` around line 1025
- Use `Promise.all()` with mapped chunks
- File: `frontend/src/server/studio/service.ts`

## Task 7d: Add DB indexes
- Add `accountUserIdIdx` index on `account.userId`
- Add `sessionUserIdIdx` index on `session.userId`
- File: `shared/schema.ts`

## Task 7e: Add Cache-Control headers
- Already exists in `apiWrapper.ts` — update `private, no-cache` → `private, max-age=10`
- File: `frontend/src/server/middleware/apiWrapper.ts`
