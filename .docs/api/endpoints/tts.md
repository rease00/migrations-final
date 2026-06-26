# TTS Endpoints

**Base Path:** `/api/v2/tts`
**Handler:** `api.v2.tts.ts`, `api.v2.library.ts` (TTS via library)
**Worker:** Cloudflare Pages Function (React Router v7)

## Overview

Text-to-Speech generation using Vertex AI (Gemini TTS models). Uses Cloudflare Queues for async processing with R2 storage.

## Rate Limits

| Limiter | Rate | Scope |
|---------|------|-------|
| TTS_LIMITER | 10 req/min | Per-user |
| VOICE_CLONE_LIMITER | 15 req/min | Per-user |

## Endpoints

| Method | Path | Auth | Rate Limit | Description |
|--------|------|------|------------|-------------|
| POST | `/api/v2/tts/v2/jobs` | Bearer JWT | TTS_LIMITER | Create TTS synthesis job |
| GET | `/api/v2/tts/v2/jobs/{jobId}` | Bearer JWT | Standard | Get TTS job status |
| GET | `/api/v2/tts/v2/jobs/{jobId}/result/audio` | Bearer JWT | Standard | Download completed audio |
| GET | `/api/v2/tts/v2/jobs/{jobId}/chunks/{chunkIndex}/audio` | Bearer JWT | Standard | Download audio chunk |
| POST | `/api/v2/tts/v2/jobs/{jobId}/cancel` | Bearer JWT | Standard | Cancel queued job |
| POST | `/api/v2/tts/v2/sessions` | Bearer JWT | Standard | Create streaming session |
| POST | `/api/v2/tts/v2/sessions/{sessionKey}/cancel` | Bearer JWT | Standard | Cancel streaming session |
| GET | `/api/v2/studio/tts/novel/jobs/{jobId}` | Bearer JWT | Standard | Novel TTS job status |

## Zod Schemas

| Schema | Used By | File |
|--------|---------|------|
| `TtsJobCreateSchema` | POST `/api/v2/tts/v2/jobs` | `requestSchemas.ts` |
| `studioSynthesizeSchema` | POST `/api/v2/studio/tts/synthesize` | `studioSchemas.ts` |

## Security Notes

> **BOLA GAP (High Priority):** TTS job lookups (`GET /jobs/{jobId}`) do not verify job ownership. Any authenticated user can access any job's audio output if they know the jobId.

## Sequence Diagram

```mermaid
sequenceDiagram
  actor Client
  participant Worker as Cloudflare Worker
  participant Auth as better-auth
  participant DB as Turso (libsql)
  participant Vertex as Vertex AI (Gemini TTS)
  Client->>Worker: POST /api/v2/tts/v2/jobs
  Worker->>Auth: validate JWT
  Auth-->>Worker: userId
  Worker->>Worker: validate input (Zod TtsJobCreateSchema)
  Worker->>DB: deduct VF balance
  DB-->>Worker: updated balance
  Worker->>Vertex: POST gemini-2.5-flash-tts:generateContent
  Vertex-->>Worker: audioContent (base64)
  Worker->>DB: cache job result (kvStore)
  Worker->>DB: record token usage
  Worker-->>Client: 200 { jobId, status, audioBase64 }
```
