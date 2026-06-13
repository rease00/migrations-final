# AI Endpoints

**Base Path:** `/api/v2/ai`
**Handler:** `api.v2.ai.ts`
**Worker:** Cloudflare Pages Function (React Router v7)

## Overview

Vertex AI (Gemini) powered generative AI endpoints. Supports text generation, script generation, and text modernisation using REST API calls to Vertex AI.

## Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v2/ai/generate-text` | Bearer JWT | Generate text from prompt |
| POST | `/api/v2/ai/generate-script` | Bearer JWT | Generate script/story |
| POST | `/api/v2/ai/modernize` | Bearer JWT | Modernize/improve text |

## GCP Configuration

Uses **3 Google Cloud projects** with service account keys for auto-region TTS routing:
- `VERTEX_SA_PROJECT_1` (primary — `VERTEX_SA_SERVICE_ACCOUNT_JSON`)
- `VERTEX_SA_PROJECT_2`
- `VERTEX_SA_PROJECT_3`

Tokens are cached in-memory with 1-hour expiry and refreshed automatically.

## Sequence Diagram

```mermaid
sequenceDiagram
  actor Client
  participant Worker as Cloudflare Worker
  participant Vertex as Vertex AI (Gemini)
  Client->>Worker: POST /api/v2/ai/generate-text
  Worker->>Worker: verify JWT
  Worker->>Worker: get Vertex SA JSON from env
  Worker->>Vertex: POST gemini-2.5-flash:generateContent
  Vertex-->>Worker: generated content
  Worker-->>Client: 200 { ok, candidates[] }
```
