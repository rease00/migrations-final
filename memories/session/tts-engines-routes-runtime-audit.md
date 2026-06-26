# TTS, Routes, Runtime, Engines & Generation Logic — Full Audit Report

**Date:** 2026-06-12  
**Scope:** Entire V-Flow AI codebase (frontend monolith + apps/landing + apps/studio)

---

## 1. TTS ENGINES AUDIT

### 1.1 Engine Architecture

| Engine | Provider | Model | VF Rate | Plans Allowed |
|--------|----------|-------|---------|---------------|
| **VECTOR** | Google Vertex AI (Gemini TTS REST) | `gemini-2.5-flash-tts` | 1.0× | All plans |
| **PRIME** | Google Vertex AI (Gemini TTS REST) | `gemini-2.5-flash-tts` | 1.5× | All paid plans |

**Critical finding:** Both VECTOR and PRIME use the **exact same model** (`gemini-2.5-flash-tts`). The difference is purely a **billing tier** — PRIME costs 1.5× more VF credits per character but offers no different backend. This is a design choice, not a bug, but means PRIME users pay more for the same model latency/quality.

### 1.2 TTS Service Layer — Files Found

| File | Role | Key Functions |
|------|------|---------------|
| `frontend/src/services/cloudTtsService.ts` | **Core TTS abstraction** | `synthesize()`, `streamBidirectionalSynthesize()`, `buildBidirectionalTextChunks()`, WAV/PCM utils |
| `frontend/src/services/vertexAiRest.ts` | **Vertex AI REST client** | `synthesizeSpeech()`, `streamingSynthesize()`, `generateContent()`, 3-project RPM failover |
| `frontend/src/services/gemini/geminiTtsService.ts` | **Gemini-specific TTS** | `generateSpeech()` — massive orchestration with fallback chains, multi-speaker, segmented generation, OpenVoice cloning |
| `frontend/src/services/ttsLongTextService.ts` | **Long-text chunker** | Sentence-aware splitting, per-engine profiles, retry logic |
| `frontend/src/services/ttsVoiceRegistryService.ts` | **Voice catalog fetch** | Dynamic voice list from runtime, metadata normalization |
| `frontend/src/services/ttsGatewayJobService.ts` | **Gateway job manager** | Create/poll/cancel TTS jobs |
| `frontend/src/services/synthesisContractService.ts` | **Request normalization** | Speed bounds, language detection, trace ID generation |
| `frontend/src/services/engineDisplay.ts` | **Engine UI labels** | Display names, sanitization |
| `frontend/src/services/mediaBackendService.ts` | **Engine status/switch** | `fetchTtsEngineStatus()`, `switchTtsEngineRuntime()` |
| `frontend/src/services/r2AudioCacheService.ts` | **R2 audio cache** | SHA-256-keyed cache |

### 1.3 Server-Side TTS

| File | Role |
|------|------|
| `frontend/src/server/services/tts-router.ts` | `MultiProjectTtsRouter` — 20+ GCP regions, 3 model tiers (ECONOMY/STANDARD/PREMIUM), KV-based RPM/block tracking, JWT token caching |
| `frontend/src/server/services/vertex.server.ts` | `extractVertexAudio()`, `buildTtsSafetySettings()`, `assertVertexNotBlocked()` |
| `frontend/src/server/vertex/regionRouter.ts` | CF colo → GCP region mapping (100+ colos) |
| `frontend/src/server/workers/tts-consumer.ts` | Cloudflare Queue consumer — batch TTS, novel import, watermark, billing webhooks |

### 1.4 ⚠️ Critical Issues Found

1. **TTS router has 3 model tiers but the app only uses 1 model:** `tts-router.ts` defines `ECONOMY`/`STANDARD`/`PREMIUM` tiers using `gemini-2.5-flash-lite-tts`/`gemini-2.5-flash-tts`/`gemini-2.5-pro-tts` respectively, but the consumer always requests `STANDARD`. The frontend never requests `ECONOMY` or `PREMIUM`. The VECTOR/PRIME engine distinction is not passed to the router. **VECTOR users could be served via `ECONOMY` tier (`gemini-2.5-flash-lite-tts`) for true cost savings.**

2. **Duplicate `doTtsRequest` payload construction:** `vertexAiRest.ts` uses the **old Neural2 voice API format** (with `audioConfig.audioEncoding`, `voice.name`), not the newer Gemini TTS `speechConfig` format used by `tts-consumer.ts`. This means:
   - The frontend REST calls (`cloudTtsService.ts` → `vertexAiRest.ts`) send payloads with `audioConfig.audioEncoding: 'LINEAR16'`
   - The queue consumer (`tts-consumer.ts`) sends payloads with `responseModalities: ['AUDIO']` + `speechConfig.voiceConfig`
   - **Two different API payload formats** for the same underlying model

3. **`vertexAiRest.ts` voice map is incomplete:** The `voiceMap` in `doTtsRequest()` only maps 10 Neural2-style voice names. The 30 Gemini voice names (Kore, Fenrir, Leda, etc.) are passed through as-is via `voiceMap[params.voice] ?? params.voice`, which works but bypasses any validation.

4. **No multi-provider abstraction:** The entire TTS pipeline is hard-wired to Google Vertex AI Gemini TTS. There's no provider abstraction layer (e.g., `TtsProvider` interface), making it impossible to switch to or add ElevenLabs, Cartesia, PlayHT, etc. without rewriting core logic.

5. **`geminiTtsService.ts` is excessively large:** This file is ~1550+ lines with deeply nested fallback logic, multi-speaker parsing, OpenVoice cloning, segmented generation, and error handling. It mixes concerns badly — a single refactor into smaller modules is overdue.

---

## 2. ROUTES AUDIT

### 2.1 Frontend Routes (`frontend/app/routes.ts`)

```
Public Routes:
  /                           → landing.tsx
  /landing/:tab               → landing.tsx
  /billing                    → billing.tsx
  /legal/:slug                → legal.tsx
  /offline                    → offline.tsx

API Routes (proxied to Workers):
  /api/v2/billing/*           → api.v2.billing.ts
  /api/v2/tts/*               → api.v2.tts.ts
  /api/v2/publishing/*        → api.v2.publishing.ts
  /api/v2/ai/*                → api.v2.ai.ts
  /api/v2/ops/*               → api.v2.ops.ts
  /api/v2/admin/*             → api.v2.admin.ts
  /api/v2/voice-clone/*       → api.v2.voiceClone.ts
  /api/auth/*                 → api.auth.ts
  /robots.txt                 → robots[.]txt.ts
  /sitemap.xml                → sitemap[.]xml.ts

Protected Workspace Routes (/app):
  /app/login                  → SSR login
  /app                        → app-shell (account index)
  /app/onboarding             → onboarding flow
  /app/user-id-setup          → user ID setup
  /app/profile                → profile
  /app/account                → account settings
  /app/studio                 → workspace-studio
  /app/billing                → workspace-billing
  /app/voices                 → workspace-voices
  /app/admin                  → workspace-admin
  /app/settings               → workspace-settings
  /app/runs                   → workspace-runs
  /app/*                      → workspace-catchall (404 coming soon)

Wildcard:
  /*                          → legacy-redirect.tsx
```

### 2.2 TTS API Endpoints

| Endpoint | Handler | Description |
|----------|---------|-------------|
| `POST /api/v2/tts/v2/jobs` | `api.v2.tts.ts` | Create TTS job (rate limited: 15 rpm) |
| `GET /api/v2/tts/v2/jobs/:jobId` | `api.v2.tts.ts` | Get job status |
| `GET /api/v2/tts/v2/jobs/:jobId/result/audio` | `api.v2.tts.ts` | Get completed audio |
| `GET /api/v2/tts/v2/jobs/:jobId/chunks/:chunkIndex/audio` | `api.v2.tts.ts` | Get chunk audio |
| `POST /api/v2/tts/v2/jobs/:jobId/cancel` | `api.v2.tts.ts` | Cancel job |
| `POST /api/v2/tts/v2/sessions` | `api.v2.tts.ts` | Create TTS session |
| `POST /api/v2/tts/v2/sessions/:sessionKey/cancel` | `api.v2.tts.ts` | Cancel session |

### 2.3 Studio TTS Endpoints (via shared API routes)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v2/studio/tts/synthesize` | POST | Synchronous TTS |
| `/api/v2/studio/tts/stream` | POST | Bidirectional streaming |
| `/api/v2/studio/tts/long-text` | POST | Long-form TTS |
| `/api/v2/studio/tts/engines/status` | GET | Engine health |
| `/api/v2/studio/tts/novel/jobs/:jobId` | GET | Novel job status |
| `/api/v2/studio/tts/export/drive` | POST | Google Drive export |

### 2.4 ⚠️ Route Issues Found

1. **Monorepo split creates route duplication:** The frontend monolith serves both the app routes AND the API routes. When traffic hits `app.v-flow-ai.com`, both the frontend monolith AND the studio app can match routes. The wrangler configs have overlapping route patterns (`app.v-flow-ai.com/*` in both `frontend/wrangler.jsonc` and `apps/studio/wrangler.jsonc`).

2. **Dev route left commented out:** `// route("api/dev/*", "routes/api.dev.ts", { id: "api-dev" })` — the comment warns to remove before production but it's still in the route config.

3. **Wildcard catchall at root (`/*`)**: `legacy-redirect.tsx` catches all unmatched routes, which could mask legitimate 404s and prevent proper error handling.

4. **No explicit HTTP method restrictions:** The route definitions don't specify which HTTP methods are allowed — individual route handlers must enforce this.

---

## 3. RUNTIME CONFIGURATION AUDIT

### 3.1 Cloudflare Workers Configuration

| Worker | Config File | Runtime Flags | Target |
|--------|-------------|---------------|--------|
| **v-flow-ai** | `frontend/wrangler.jsonc` | `nodejs_compat`, `global_fetch_strictly_public` | Main app |
| **v-flow-ai-landing** | `apps/landing/wrangler.jsonc` | `nodejs_compat` only | Landing page |
| **v-flow-ai-studio** | `apps/studio/wrangler.jsonc` | `nodejs_compat`, `global_fetch_strictly_public` | Studio workspace |

**Compatibility date:** `2026-04-18` (consistent across all workers)

### 3.2 Shared Bindings

| Resource | Binding Name |
|----------|--------------|
| R2: vf-novel-storage | `VF_NOVEL_STORAGE` |
| R2: vf-audio-storage | `AUDIO_BUCKET` |
| R2: vf-billing-receipts | `BILLING_RECEIPTS` |
| R2: vf-watermarks | `VF_WATERMARKS` |
| R2: vf-artifacts | `VF_ARTIFACTS` |
| KV: Cache | `CACHE` |
| Queue: vf-tts-jobs | `JOB_QUEUE` (producer + consumer) |
| DLQ: vf-tts-jobs-dlq | Dead letter queue |

### 3.3 Rate Limiters

| Limiter | Limit | Period | Applies To |
|---------|-------|--------|------------|
| TTS_LIMITER | 10 rpm | 60s | TTS generation |
| VOICE_CLONE_LIMITER | 15 rpm | 60s | Voice cloning |
| API_LIMITER | 60 rpm | 60s | Non-TTS/VC API |
| ADMIN_LIMITER | 30 rpm | 60s | Admin endpoints |
| AUTH_LIMITER | 10 rpm | 60s | Login/signup |
| PUBLIC_LIMITER | 30 rpm | 60s | Unauthenticated |

### 3.4 ⚠️ Runtime Issues Found

1. **Landing worker has different rate limiter config format:** `apps/landing/wrangler.jsonc` uses `rate_limiting.bindings[]` (object with `bindings` wrapper) while `frontend/` and `apps/studio/` use `rate_limiting[]` (array directly). This is a config format mismatch that could cause deployment issues.

2. **Landing worker has no TTS resources but still binds R2 buckets and has no TTS_LIMITER:** The landing page shouldn't need audio storage or TTS rate limiters — these are leftover bindings from the monolith copy.

3. **Environment variables for GCP projects are empty strings in wrangler.jsonc:** `GCP_PROJECT_1_NUMBER: ""`, `GCP_PROJECT_1_API_KEY: ""` — these are presumably set via Cloudflare secrets/Pages environment variables at deploy time, which is fine but the empty placeholder could be misleading.

4. **3 GCP projects with identical RPM limits but no per-project throughput measurement:** The RPM tracking is in-memory (`rpmCounters` Map), which resets on every worker cold start. The KV-based tracking in `tts-router.ts` is more robust but handles a different code path (the queue consumer).

5. **`global_fetch_strictly_public` flag is used inconsistently:** The landing worker doesn't have this flag, but the main app and studio do. If any code path in the landing worker tries to use `fetch` with a non-public (e.g., localhost) URL during SSR, it would fail.

---

## 4. ENGINES AUDIT

### 4.1 Engine Definitions

```typescript
// File: shared/plans.ts
export type PlanEngine = 'VECTOR' | 'PRIME';

export const ENGINE_VF_RATES = Object.freeze({
  VECTOR: 1,    // 1.0× VF cost per character
  PRIME: 1.5,   // 1.5× VF cost per character
});
```

### 4.2 Engine Availability by Plan

| Plan | Allowed Engines | VF Monthly Limit | RPM | Max Chars/Gen |
|------|----------------|-------------------|-----|---------------|
| Free | VECTOR only | 10,000 | 3 | 8,000 |
| Launcher | VECTOR + PRIME | 30,000 | 5 | 9,000 |
| Starter | VECTOR + PRIME | 75,000 | 5 | 10,000 |
| Creator | VECTOR + PRIME | 225,000 | 5 | 10,000 |
| Pro | VECTOR + PRIME | 500,000 | 5 | 10,000 |
| Scale | VECTOR + PRIME | 850,000 | 10 | 15,000 |

### 4.3 Engine Runtime Concept

Both VECTOR and PRIME share the same architectural routing:
```
App → cloudTtsService.ts / geminiTtsService.ts
  → vertexAiRest.ts (direct REST) OR
  → /api/v2/studio/tts/synthesize (backend gateway) OR
  → Queue → tts-consumer.ts (batch TTS)
  → Vertex AI REST API → gemini-2.5-flash-tts
```

### 4.4 ⚠️ Engine Issues Found

1. **VECTOR and PRIME use exact same model:** The pricing differentiation (1.0× vs 1.5× VF) has no technical backing — both hit the same GCP endpoint with the same model. Consider using `gemini-2.5-flash-lite-tts` for VECTOR to justify the cost difference with real latency savings.

2. **Engine availability is enforced at multiple levels but inconsistently checked in real-time:** The plans define `allowedEngines`, but the actual generation paths in `geminiTtsService.ts` check engine via `normalizeActiveEngine` which just validates it's a known string — no hard enforcement against plan limits during synthesis.

3. **Studio app has its own copy of VF rate logic:** `apps/studio/src/app/workspace/studioRuntimeLogic.ts` duplicates the `getEngineVfRate` logic from `frontend/src/app/workspace/studioRuntimeLogic.ts`. Same function, different file — divergence risk.

4. **`getEngineVfRate` in the frontend reads from `stats.rates[engine]`** rather than using `ENGINE_VF_RATES` from `shared/plans.ts`. This means the runtime VF rate overrides the canonical shared definition — actual VF burn rate depends on what the server returns for `rates`.

5. **No engine-level metrics or monitoring:** There's no tracking of per-engine usage, latency, error rates, or cost. You can't tell if VECTOR users are experiencing different latency than PRIME users.

---

## 5. GENERATION LOGIC AUDIT

### 5.1 Generation Pipeline Flow

```
User clicks "Generate" in Studio
  │
  ▼
useStudioGenerate.ts
  ├─ Checks VF budget (ledger system)
  ├─ Checks word/char limits
  ├─ Resolves engine (VECTOR/PRIME)
  ├─ Resolves voice (Gemini voice, cloned voice)
  └─ Calls generateSpeech()
      │
      ▼
  geminiTtsService.ts (CLIENT-SIDE)
    ├─ Detects: multi-speaker? SFX? long text? cloned voice?
    ├─ Route 1: Local runtime → gateway backend (queue job → poll)
    ├─ Route 2: Direct Vertex REST (cloudTtsService.ts → vertexAiRest.ts)
    ├─ Route 3: Segmented generation (per-speaker line synthesis)
    └─ Route 4: Mixed (grouped multi-speaker → fallback to segmented)
      │
      ▼
  Queue Consumer (SERVER-SIDE — tts-consumer.ts)
    ├─ MultiProjectTtsRouter.getOptimalRoute('STANDARD')
    ├─ Vertex REST call with access token
    ├─ Safety filter (GCP native)
    ├─ Watermark metadata injection
    ├─ R2 storage (audio/{uid}/studio/{genId}.wav)
    └─ User job cache write (kvStore table in Turso, 5-min TTL)
      │
      ▼
  UI Polls /api/v2/tts/v2/jobs/:jobId
      │  Returns status + audio URL when complete
      ▼
  User hears audio
```

### 5.2 Chunking & Streaming

| Strategy | Description | Limits |
|----------|-------------|--------|
| **Bidirectional streaming** | Chunks of 3,500 bytes via `buildBidirectionalTextChunks()`, sentence-aware splitting | Max 3,000 chars input |
| **Long-text windowing** | Sentence-aligned word windows of `MAX_WORDS_PER_WINDOW`, crossfade merge | Retry 3× per chunk |
| **Segmented generation** | Per-speaker/segment parallel synthesis with `BATCH_SIZE=2` concurrency | Falls back to grouped multi-speaker |

### 5.3 Multi-Speaker Handling

```
Studio dialogue script → parseStudioDialogue()
  ├─ Identifies: speakers, SFX cues, emotions
  ├─ Gemini Built-in Multi-Speaker: Grouped single-pass for 2+ speakers
  │     → Falls back to Segmented if grouped fails
  ├─ Segmented Generation: Per-line synthesis with speaker voice assignment
  │     → Gender-based voice heuristic fallback
  │     → OpenVoice clone on per-segment basis
  └─ SFX: Fetch from library URL or procedural generation
```

### 5.4 Audio Post-Processing

| Step | Module | Description |
|------|--------|-------------|
| Watermark | `watermark.ts` | Audio metadata stamping (UID, gen ID, timestamp, engine, voice) |
| R2 storage | `r2AudioCacheService.ts` | SHA-256(text+voice+speed+engine) keyed cache |
| VF deduction | `vf-service.ts` | Cost tracking against plan limits |
| User cache | `kvStore` table | 5-min TTL in Turso/SQLite |

### 5.5 ⚠️ Generation Logic Issues Found

1. **`geminiTtsService.ts` is a god file (~1550+ lines):** Orchestrates multi-speaker parsing, voice resolution, OpenVoice cloning, segmented synthesis, long-text windowing, multiple fallback strategies, error parsing, diagnostics events, and runtime detection. This single file is the biggest maintenance risk in the entire TTS pipeline.

2. **Segment generation recursion:** `synthesizeViaSegmentedGeneration` recursively calls `generateSpeech()` for each segment with `options.traceId` modified. This means each segment goes through the same full fallback chain (runtime → gateway → segmented), which could lead to extremely deep recursion for multi-speaker scripts with many speakers.

3. **Crossfade on long text windows:** Long text chunks are merged with `mergeChunkBuffersWithCrossfade`, but the crossfade parameters come from the chunking profile, not configurable per request. No audible click/pop detection.

4. **Parallel batch processing is limited to 2:** `const BATCH_SIZE = 2` in segmented generation — this is very conservative. Could be increased to 4-5 for faster multi-speaker synthesis.

5. **In-memory RPM counters reset on cold start:** The `rpmCounters` Map in `vertexAiRest.ts` is in-memory only, so every worker cold start resets RPM tracking, potentially allowing burst requests until the counter warms up.

6. **`vertexAiRest.ts` uses API key auth** (Bearer token = API key) while `tts-router.ts` uses JWT-based OAuth2 access tokens. Two different authentication mechanisms for the same Vertex AI API — one for frontend-direct calls, one for queue consumer calls.

7. **No audio validation after synthesis:** The code checks `audioBytes.byteLength < 100` as a basic check, but doesn't validate audio format, sample rate, bit depth, or detect silent/saturated output.

8. **SFX procedural generation fallback uses `createProceduralSfxBuffer`** — if the SFX URL fails to load, it generates a procedural tone. This could silently mask network failures and produce poor audio in the middle of a multi-speaker track.

---

## 6. CROSS-CUTTING ISSUES

### 6.1 Duplication Across Monorepo Split

| Concern | frontend/ | apps/studio/ | apps/landing/ |
|---------|-----------|--------------|---------------|
| `studioRuntimeLogic.ts` | ✅ | ✅ Duplicate | N/A |
| Engine display logic | `engineDisplay.ts` | Likely copy | N/A |
| `wrangler.jsonc` rate limiter format | Array `[]` format | Array `[]` format | Object `{ bindings: [] }` format |
| VF service | `vf-service.ts` | `vf-service.ts` (different import path) | N/A |

### 6.2 Missing Observability

- No per-engine latency tracking
- No per-voice popularity/usage metrics
- No char-to-audio-duration conversion tracking
- No 429 rate-limit frequency monitoring
- No queue depth monitoring for `vf-tts-jobs`

### 6.3 Security Observations

- API keys transmitted as Bearer tokens (no OAuth for frontend-direct path)
- Safety filters are GCP-native (Google decides what's blocked)
- No CSP violation monitoring for TTS audio endpoints
- Audio watermark contains UID for traceability (positive)
- No validation that the requesting user owns the generated audio (could be a bug)

---

## 7. SUMMARY — Priority Action Items

| # | Issue | Severity | Area | Suggested Fix |
|---|-------|----------|------|---------------|
| 1 | `geminiTtsService.ts` is 1550+ lines with everything jammed in | **HIGH** | TTS Logic | Split into: MultiSpeakerService, VoiceResolver, FallbackRouter, OpenVoiceCloneService, RuntimeErrorParser |
| 2 | VECTOR/PRIME use same model — no actual difference | **MEDIUM** | Engines | Use `gemini-2.5-flash-lite-tts` (ECONOMY) for VECTOR, reserve `gemini-2.5-flash-tts` (STANDARD) for PRIME |
| 3 | Two API payload formats (old Neural2 vs new Gemini speechConfig) | **MEDIUM** | TTS API | Unify on the Gemini `speechConfig` format across both `vertexAiRest.ts` and `tts-consumer.ts` |
| 4 | Landing worker has wrong rate limiter config format | **MEDIUM** | Runtime | Fix `apps/landing/wrangler.jsonc` to use array format or strip unnecessary bindings |
| 5 | Route overlap: both frontend and studio claim `app.v-flow-ai.com` | **MEDIUM** | Routes | Clarify deployment routing — studio should have unique sub-paths |
| 6 | Segment generation recurses into full fallback chain | **MEDIUM** | Generation | Pass a flag to skip fallback in recursive calls, or use a separate direct synthesis path |
| 7 | In-memory RPM counters reset on cold start | **LOW** | Runtime | Use KV-backed RPM tracking for the frontend-direct path (like tts-router does) |
| 8 | `getEngineVfRate` reads from server response, not shared constant | **LOW** | Engines | Use `ENGINE_VF_RATES` from `shared/plans.ts` as fallback if server rates unavailable |
| 9 | No audio validation after synthesis | **LOW** | Generation | Add WAV header validation, sample rate check, and clipping detection |
| 10 | Batch size limited to 2 in segmented generation | **LOW** | Generation | Increase to 4-5 with concurrency control for multi-speaker speedup |
