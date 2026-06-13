# Studio Endpoints

**Base Path:** `/api/v2/studio`
**Handler:** `api.v2.studio.ts`
**Worker:** Cloudflare Pages Function (React Router v7)

## Overview

Studio provides TTS synthesis, text modernisation, Google Drive export, and audio novel generation — all powered by Vertex AI (Gemini models).

## Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v2/studio/tts/engines/status` | Bearer JWT | Engine health status |
| POST | `/api/v2/studio/tts/synthesize` | Bearer JWT | Synthesize audio with full options |
| POST | `/api/v2/studio/modernize` | Bearer JWT | Modernize/improve text quality |
| POST | `/api/v2/studio/export/drive` | Bearer JWT | Export audio to Google Drive |
| POST | `/api/v2/studio/novel/generate` | Bearer JWT | Generate full audio novel |
| GET | `/api/v2/studio/tts/novel/jobs/{jobId}` | Bearer JWT | Get audio novel job status |
| POST | `/api/v2/studio/sessions` | Bearer JWT | Create studio session |
| PATCH | `/api/v2/studio/sessions/:id` | Bearer JWT | Update studio session |
| POST | `/api/v2/studio/generations` | Bearer JWT | Create generation in session |

## Zod Schemas

| Schema | Used By | File |
|--------|---------|------|
| `createStudioSessionSchema` | POST `/api/v2/studio/sessions` | `studioSchemas.ts` |
| `updateStudioSessionSchema` | PATCH `/api/v2/studio/sessions/:id` | `studioSchemas.ts` |
| `studioGenerationSchema` | POST `/api/v2/studio/generations` | `studioSchemas.ts` |
| `studioSynthesizeSchema` | POST `/api/v2/studio/tts/synthesize` | `studioSchemas.ts` |
| `studioModernizeSchema` | POST `/api/v2/studio/modernize` | `studioSchemas.ts` |

## Sequence Diagram

```mermaid
sequenceDiagram
  actor Client
  participant Worker as Cloudflare Worker
  participant Vertex as Vertex AI (Gemini)
  participant R2 as Cloudflare R2
  Client->>Worker: POST /api/v2/studio/tts/synthesize
  Worker->>Worker: verify JWT
  Worker->>Worker: validate Zod
  Worker->>Vertex: POST gemini-tts:generateContent
  Vertex-->>Worker: audio content
  Worker->>Worker: apply watermark
  Worker->>R2: store audio
  R2-->>Worker: permanent URL
  Worker-->>Client: 200 { audioUrl, duration }
```
