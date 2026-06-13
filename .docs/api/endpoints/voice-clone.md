# Voice Clone Endpoints

**Base Path:** `/api/v2/voice-clone`
**Handler:** `api.v2.voiceClone.ts`
**Worker:** Cloudflare Pages Function (React Router v7)

## Overview

Voice cloning operations: create voice clones from reference audio samples, list/query job status, and manage the voice clone lifecycle.

## Rate Limits

| Limiter | Rate | Scope |
|---------|------|-------|
| VOICE_CLONE_LIMITER | 15 req/min | Per-user |

## Endpoints

| Method | Path | Auth | Rate Limit | Description |
|--------|------|------|------------|-------------|
| GET | `/api/v2/voice-clone` | Bearer JWT | Standard | Provider status |
| GET | `/api/v2/voice-clone/jobs` | Bearer JWT | Standard | List voice clone jobs |
| GET | `/api/v2/voice-clone/jobs/{jobId}` | Bearer JWT | Standard | Get job details |
| POST | `/api/v2/voice-clone/jobs` | Bearer JWT | VC_LIMITER | Create voice clone job |
| DELETE | `/api/v2/voice-clone/jobs/{jobId}` | Bearer JWT | Standard | Delete voice clone job |

## Zod Schemas

| Schema | Used By | File |
|--------|---------|------|
| `VoiceCloneJobSchema` | POST `/api/v2/voice-clone/jobs` | `requestSchemas.ts` |

## Request Examples

### `POST /api/v2/voice-clone/jobs`

**Request:**
```json
{
  "name": "My Voice",
  "refAudioBase64": "UklGRiR...",
  "refAudioContentType": "audio/wav",
  "description": "Natural speaking voice",
  "consent": true
}
```

**Response 200:**
```json
{
  "ok": true,
  "jobId": "vc_abc123...",
  "kind": "voice_clone",
  "status": "queued",
  "createdAtMs": 1718000000000
}
```

## Sequence Diagram

```mermaid
sequenceDiagram
  actor Client
  participant Worker as Cloudflare Worker
  participant DB as Turso (libsql)
  participant R2 as Cloudflare R2
  Client->>Worker: POST /api/v2/voice-clone/jobs
  Worker->>Worker: verify JWT
  Worker->>Worker: validate Zod (VoiceCloneJobSchema)
  Worker->>R2: store reference audio
  R2-->>Worker: upload success
  Worker->>DB: INSERT voice_clone_jobs
  DB-->>Worker: job record
  Worker-->>Client: 200 { jobId, status: "queued" }
```
