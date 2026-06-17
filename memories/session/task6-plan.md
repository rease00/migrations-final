# TASK 6 — Vertex AI Multi-Region LB Execution Plan

## Files to edit:

1. **`frontend/src/server/vertex/regionRouter.ts`** — Replace old `GcpProjectKey`/`createGcpKeyRing`/`selectBestKey` with enhanced `GcpKeyState`-based versions + add `recordKeySuccess`, `recordKeyFailure`, `isRpmQuotaError`, `logVertexAiMetrics`

2. **`frontend/src/services/vertexAiRest.ts`** — Update re-exports from `GcpProjectKey` → `GcpKeyState`

3. **`frontend/app/routes/api.v2.tts.ts`** — Wire load balancer with health tracking + retry around `synthesize()` call

4. **`apps/studio/app/routes/api.v2.tts.ts`** — Same as #3

5. **`apps/studio/app/routes/api.v2.voiceClone.ts`** — Wire load balancer pattern

## Steps:
1. Edit regionRouter.ts — replace old types/functions, add new
2. Edit vertexAiRest.ts — update imports/re-exports
3. Edit both TTS handlers — wire load balancer
4. Edit voice clone handler — wire load balancer
