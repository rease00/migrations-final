# Ops Endpoints

**Base Path:** `/api/v2/ops`
**Handler:** `api.v2.ops.ts`
**Worker:** Cloudflare Pages Function (React Router v7)

## Overview

Operational endpoints for health checks and contract inventory. These are the only unauthenticated API endpoints.

## Endpoints

| Method | Path | Auth | Rate Limit | Description |
|--------|------|------|------------|-------------|
| GET | `/api/v2/ops/health` | None | None | System health check |
| GET | `/api/v2/ops/contracts` | None | PUBLIC_LIMITER | Replatform contract inventory |

## Health Check Response

```json
{
  "ok": true,
  "service": "voice-flow-next-control-plane",
  "runtime": {
    "active": true,
    "mode": "cloudflare-native",
    "deploymentTarget": "cloudflare-workers",
    "nextRuntime": "workerd",
    "nodeEnv": "production",
    "nativeLaunchReady": true
  },
  "checkedAt": "2026-06-11T12:00:00.000Z"
}
```

## Sequence Diagram

```mermaid
sequenceDiagram
  actor Client
  participant Worker as Cloudflare Worker
  Client->>Worker: GET /api/v2/ops/health
  Note over Worker: bypassAuth: true
  Worker-->>Client: 200 { ok, service, runtime, checkedAt }
```
