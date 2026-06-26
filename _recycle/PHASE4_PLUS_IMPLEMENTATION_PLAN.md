# Phase 4+ Implementation Plan — Observability, Analytics, Durable Objects & Final QA

**Date:** 2026-06-22  
**Author:** DEV-AGENT  
**Status:** 🟡 Planned  
**Stack:** Cloudflare Pages (single project) + Turso + Vertex AI + R2 + KV + Queues

---

## Table of Contents

1. [Item 1: Analytics Engine](#item-1-analytics-engine)
2. [Item 2: Durable Objects for Real-time TTS Progress](#item-2-durable-objects-for-real-time-tts-progress)
3. [Item 3: Structured Logger Migration](#item-3-structured-logger-migration)
4. [Item 4: DO-Backed Per-User Rate Limiting](#item-4-do-backed-per-user-rate-limiting)
5. [Item 5: Final QA & Verification](#item-5-final-qa--verification)
6. [Complete Verification Checklist](#complete-verification-checklist)
7. [Rollback Procedures](#rollback-procedures)
8. [Dependency Graph & Execution Order](#dependency-graph--execution-order)

---

## Item 1: Analytics Engine

### Objective
Add Cloudflare Workers Analytics Engine bindings to track TTS job metrics, queue consumer latency, rate limit events, and Vertex AI failover — without using DB queries for observability.

### Files to Modify

| File | Change |
|------|--------|
| `frontend/wrangler.jsonc` | Add `analytics_engine` binding block |
| `frontend/cloudflare-env.d.ts` | Regenerate via `wrangler types` after binding is added |
| `frontend/functions/[[path]].ts` | Add `ANALYTICS` to `Env` interface; inject into `__vfRuntimeBindings` |
| `frontend/src/server/observability/analytics.ts` | **New file** — typed analytics client |
| `frontend/src/server/workers/tts-consumer.ts` | Instrument queue processing latency + results |
| `frontend/app/routes/api.v2.tts.ts` | Instrument TTS request counts, latency, failover events |
| `frontend/functions/_middleware.js` | Instrument rate limit hits |

### Exact Code Changes

#### 1.1 `wrangler.jsonc` — Add analytics engine binding

After the `queues` block, add:

```jsonc
"analytics_engine": [
  { "binding": "ANALYTICS", "dataset": "vf-usage" }
],
```

#### 1.2 `frontend/src/server/observability/analytics.ts` — New analytics client

```typescript
/**
 * Analytics Engine client for V-Flow AI.
 *
 * Wraps Cloudflare Workers Analytics Engine with typed event methods.
 * Each method writes a datapoint with consistent dimensions.
 *
 * Free tier: 1M datapoints/month (~33K/day). At our current scale of
 * ~1000 API calls/day, we use ~0.1% of free tier.
 *
 * Usage:
 *   import { analytics } from '~/server/observability/analytics';
 *   analytics.ttsGenerated({ uid, engine, latencyMs, success: true, charCount });
 */

export interface AnalyticsDimensions {
  uid?: string;
  endpoint?: string;
  engine?: string;
  region?: string;
  status?: string;
  errorCode?: string;
  plan?: string;
}

export interface AnalyticsDoubles {
  latencyMs: number;
  charCount?: number;
  retryCount?: number;
  rateLimitRemaining?: number;
  costVf?: number;
}

export interface AnalyticsBlobs {
  errorMessage?: string;
  userAgent?: string;
  cfRay?: string;
}

type AnalyticsEvent = [
  AnalyticsDimensions,  // indexes (fields you can filter/sum by)
  AnalyticsDoubles,     // numeric values (SUM, AVG, MIN, MAX)
  AnalyticsBlobs,       // arbitrary strings (not filterable)
];

/**
 * Get the Analytics Engine binding from runtime bindings.
 * Returns null if not configured (dev/test fallback).
 */
function getAnalytics(): { writeDataPoint: (event: AnalyticsEvent) => void } | null {
  const bindings = (globalThis as Record<string, unknown>).__vfRuntimeBindings as Record<string, unknown> | undefined;
  return (bindings?.ANALYTICS as { writeDataPoint: (event: AnalyticsEvent) => void } | undefined) ?? null;
}

function safeWrite(dimensions: AnalyticsDimensions, doubles: AnalyticsDoubles, blobs: AnalyticsBlobs): void {
  try {
    const engine = getAnalytics();
    if (engine) {
      engine.writeDataPoint([dimensions, doubles, blobs]);
    }
  } catch {
    // Analytics Engine write failures are non-critical — silently ignore.
  }
}

export const analytics = {
  /** TTS generation completed (sync or async) */
  ttsGenerated(
    dims: AnalyticsDimensions & { engine: string; status: string },
    doubles: AnalyticsDoubles & { latencyMs: number; charCount: number },
    blobs?: AnalyticsBlobs,
  ): void {
    safeWrite(
      { ...dims, endpoint: 'tts.generate' },
      doubles,
      blobs ?? {},
    );
  },

  /** Queue consumer processed a batch */
  queueProcessed(
    dims: AnalyticsDimensions & { status: string },
    doubles: AnalyticsDoubles & { latencyMs: number; batchSize: number },
  ): void {
    safeWrite(
      { ...dims, endpoint: 'queue.consume' },
      doubles,
      {},
    );
  },

  /** Rate limit triggered */
  rateLimitHit(
    dims: AnalyticsDimensions & { endpoint: string; limiterName: string },
    doubles: AnalyticsDoubles & { retryAfter: number },
  ): void {
    safeWrite(
      { ...dims },
      doubles,
      {},
    );
  },

  /** Vertex AI region failover */
  vertexFailover(
    dims: AnalyticsDimensions & { fromRegion: string; toRegion: string },
    doubles: AnalyticsDoubles & { latencyMs: number },
    blobs?: AnalyticsBlobs,
  ): void {
    safeWrite(
      { ...dims, endpoint: 'vertex.failover' },
      doubles,
      blobs ?? {},
    );
  },

  /** Billing event */
  billingEvent(
    dims: AnalyticsDimensions & { eventType: string; status: string },
    doubles: AnalyticsDoubles & { amount?: number },
  ): void {
    safeWrite(
      { ...dims, endpoint: 'billing.event' },
      doubles,
      {},
    );
  },
};
```

#### 1.3 `functions/[[path]].ts` — Add ANALYTICS to Env interface

Add inside the `interface Env {}` block:

```typescript
ANALYTICS?: {
  writeDataPoint: (event: unknown) => void;
};
```

And verify the runtime binding injection already captures it (the existing loop captures all `typeof value === "object"` — Analytics Engine binding matches this pattern, so it's auto-injected into `__vfRuntimeBindings`).

#### 1.4 `tts-consumer.ts` — Instrument queue processing

After the `const router = ...` line in `handleTtsQueue()`, add:

```typescript
import { analytics } from '../observability/analytics';

// At end of handleTtsQueue, after processing all messages:
const queueLatencyMs = Date.now() - new Date(job.createdAt).getTime();
analytics.queueProcessed(
  { status: 'ok' },
  { latencyMs: queueLatencyMs, batchSize: batch.messages.length },
);
```

Around each `catch` block, add error analytics:

```typescript
analytics.queueProcessed(
  { status: 'error', errorCode: errMsg.includes('policy') ? 'policy_block' : 'provider_error' },
  { latencyMs: Date.now() - start, batchSize: 1 },
);
```

#### 1.5 `api.v2.tts.ts` — Instrument TTS requests

After successful synthesis (around line 612), add:

```typescript
import { analytics } from '../../src/server/observability/analytics';

analytics.ttsGenerated(
  { uid: user?.uid, engine, status: 'completed', region: key?.region },
  { latencyMs: Date.now() - attemptStart, charCount: text.length },
);
```

In the catch/fail blocks, add with `status: 'failed'`.

#### 1.6 `_middleware.js` — Instrument rate limit hits

Inside `buildRateLimitResponse()` (around line 90), add before returning:

```javascript
try {
  const analytics = globalThis.__vfRuntimeBindings?.ANALYTICS;
  if (analytics) {
    analytics.writeDataPoint([
      { endpoint: limiterName, status: 'rate_limited' },
      { retryAfter: retryAfter },
      {},
    ]);
  }
} catch (_) { /* non-critical */ }
```

### Commands to Run

```powershell
# 1. Generate analytics client
# (Manual file creation — no command needed)

# 2. Regenerate Cloudflare env types after adding binding
cd frontend
npx wrangler types --env-interface CloudflareEnv cloudflare-env.d.ts

# 3. Type check
npm run typecheck

# 4. Build
npm run build
```

### Verification Steps

1. ✅ `npm run typecheck` passes with zero errors
2. ✅ `npm run build` produces successful build output
3. ✅ `cloudflare-env.d.ts` contains `ANALYTICS: AnalyticsEngine` binding
4. ✅ Manual: check `wrangler.jsonc` has the `analytics_engine` block
5. ✅ Runtime: TTS request completes without error (dev server smoke test)
6. ✅ Runtime: No console errors from analytics writes (graceful failure when binding missing in dev)

### Risk Level

**Low** — Analytics Engine binding is optional; code gracefully handles missing binding via null check. No existing functionality is changed.

### Estimated Time

**45 minutes** — 15 min new file + 10 min wrangler config + 10 min instrumentation + 10 min verification

---

## Item 2: Durable Objects for Real-time TTS Progress

### Objective
Replace polling-based TTS status checking (current `/api/v2/tts/v2/jobs/:jobId` endpoint) with WebSocket push via Durable Objects — reducing KV reads by ~95% and delivering sub-100ms status updates to the client.

> **⚠️ Performance Note:** This is a significant architectural change. The current polling approach (client polls every 2-5 seconds) consumes ~30× more KV reads than a push model. At 1000 concurrent users polling every 3 seconds, that's ~28M KV reads/day vs ~1M pushes/day with DO.

### Files to Modify

| File | Change |
|------|--------|
| `frontend/wrangler.jsonc` | Add `durable_objects` bindings block + migrations |
| `frontend/cloudflare-env.d.ts` | Regenerate types |
| `frontend/functions/[[path]].ts` | Add `TTS_PROGRESS` to `Env` interface; add DO fetch handler |
| `frontend/app/entry.worker.ts` | Add DO class export + update `Env` interface |
| `frontend/src/server/durable-objects/tts-progress-do.ts` | **New file** — Durable Object class |
| `frontend/src/server/workers/tts-consumer.ts` | Push status updates to DO instead of (or in addition to) KV |
| `frontend/app/routes/api.v2.tts.ts` | Add WebSocket upgrade endpoint |
| `frontend/src/features/studio/hooks/useTtsWebSocket.ts` | **New file** — Client WebSocket hook |
| `frontend/src/features/studio/stores/useStudioStore.ts` | Add WebSocket connection state |

### Exact Code Changes

#### 2.1 `frontend/src/server/durable-objects/tts-progress-do.ts` — New DO class

```typescript
/**
 * TtsProgressDO — Durable Object for real-time TTS job progress streaming.
 *
 * Architecture:
 *   Each DO instance tracks ONE user's active TTS sessions.
 *   The DO ID is derived from the user's UID (one DO per user).
 *   WebSocket connections are multiplexed within the DO.
 *
 * Lifecycle:
 *   1. Client connects via WebSocket upgrade at /api/v2/tts/v2/ws
 *   2. DO accepts the WebSocket, registers it for push updates
 *   3. Queue consumer (tts-consumer.ts) calls DO's fetch with status update
 *   4. DO broadcasts status to all connected WebSocket clients for that user
 *   5. On disconnect, DO cleans up the WebSocket reference
 *   6. DO hibernates when no connections remain (alarms auto-cleaned)
 *
 * Memory Safety:
 *   - WebSocket connections are tracked in a Map<string, WebSocket>
 *   - Max 5 concurrent WebSockets per user (enforced in constructor)
 *   - Stale connections auto-cleaned on each broadcast
 *
 * Cost:
 *   Free tier: 1M requests/mo, 64KB storage per DO
 *   At 1000 active users: ~1M requests/mo (free tier covers it)
 *   Storage: ~64KB × 1000 = 64MB (in-memory, doesn't count against storage)
 */

import type { UserJobCacheState } from '../workers/tts-consumer';

// ── Types ─────────────────────────────────────────────────────────────

interface ProgressUpdate {
  type: 'tts:progress';
  jobId: string;
  status: UserJobCacheState['status'];
  progress?: number;        // 0-100 percentage
  audioKey?: string;
  warning?: string | null;
  error?: string;
  code?: string;
  timestamp: number;
}

interface StoredJobState {
  jobId: string;
  status: UserJobCacheState['status'];
  progress: number;
  updatedAt: number;
}

// ── Durable Object ────────────────────────────────────────────────────

export class TtsProgressDo {
  private readonly storage: DurableObjectStorage;
  private readonly connections: Map<string, WebSocket> = new Map();
  private readonly jobStates: Map<string, StoredJobState> = new Map();
  private connectionCounter = 0;

  constructor(ctx: DurableObjectState) {
    this.storage = ctx.storage;

    // Auto-clean stale WebSocket on Hibernation restart
    ctx.storage.setAlarm(Date.now() + 86_400_000); // 24h safety alarm
  }

  /**
   * Main fetch handler — handles both WebSocket upgrades and HTTP POST
   * updates from the queue consumer.
   */
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // ── WebSocket Upgrade (Client connects here) ────────────────
    if (request.headers.get('Upgrade') === 'websocket') {
      return this.handleWebSocketUpgrade(request);
    }

    // ── Job Status Update (Queue consumer pushes here) ──────────
    if (request.method === 'POST' && url.pathname === '/update') {
      return this.handleStatusUpdate(request);
    }

    // ── Job State Query (HTTP fallback for non-WebSocket clients) ─
    if (request.method === 'GET' && url.pathname.startsWith('/job/')) {
      const jobId = url.pathname.slice(5);
      return this.handleJobQuery(jobId);
    }

    return new Response('Not Found', { status: 404 });
  }

  // ── WebSocket Upgrade ──────────────────────────────────────────
  private handleWebSocketUpgrade(request: Request): Response {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];

    // Enforce max 5 concurrent connections per user
    if (this.connections.size >= 5) {
      server.close(1013, 'Too many connections');
      return new Response('Too many connections', { status: 429 });
    }

    server.accept();

    const connId = `conn_${++this.connectionCounter}_${Date.now()}`;
    this.connections.set(connId, server);

    // Send current state of all tracked jobs on connect
    const initialState = Array.from(this.jobStates.entries()).map(([jobId, state]) => ({
      type: 'tts:state:init' as const,
      jobId,
      status: state.status,
      progress: state.progress,
      timestamp: Date.now(),
    }));
    if (initialState.length > 0) {
      server.send(JSON.stringify({ type: 'tts:state:bulk', jobs: initialState }));
    }

    // Send confirmation
    server.send(JSON.stringify({
      type: 'ws:connected',
      connId,
      activeJobs: this.jobStates.size,
      timestamp: Date.now(),
    }));

    // Handle messages from client
    server.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data as string);
        if (msg.type === 'ping') {
          server.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
        }
        if (msg.type === 'subscribe' && msg.jobId) {
          const state = this.jobStates.get(msg.jobId);
          if (state) {
            server.send(JSON.stringify({
              type: 'tts:state:update',
              jobId: msg.jobId,
              status: state.status,
              progress: state.progress,
              timestamp: Date.now(),
            }));
          }
        }
      } catch {
        // Malformed message — ignore
      }
    });

    // Cleanup on close
    server.addEventListener('close', () => {
      this.connections.delete(connId);
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  // ── Status Update (from queue consumer) ──────────────────────────
  private async handleStatusUpdate(request: Request): Promise<Response> {
    const update: ProgressUpdate = await request.json();

    // Update stored state
    this.jobStates.set(update.jobId, {
      jobId: update.jobId,
      status: update.status,
      progress: update.progress ?? (update.status === 'completed' ? 100 : update.status === 'running' ? 50 : 0),
      updatedAt: Date.now(),
    });

    // Persist to DO storage (survives hibernation)
    await this.storage.put(`job:${update.jobId}`, this.jobStates.get(update.jobId)!);

    // Broadcast to all connected WebSockets
    this.broadcast({
      type: 'tts:state:update',
      jobId: update.jobId,
      status: update.status,
      progress: update.progress ?? 0,
      audioKey: update.audioKey,
      warning: update.warning,
      error: update.error,
      code: update.code,
      timestamp: Date.now(),
    });

    return new Response('OK', { status: 200 });
  }

  // ── Job Query (HTTP fallback) ────────────────────────────────────
  private async handleJobQuery(jobId: string): Promise<Response> {
    const state = this.jobStates.get(jobId);
    if (!state) {
      return new Response(JSON.stringify({ error: 'Job not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(state), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ── Broadcast to all connected clients ───────────────────────────
  private broadcast(message: Record<string, unknown>): void {
    const payload = JSON.stringify(message);
    const staleIds: string[] = [];

    for (const [connId, ws] of this.connections) {
      try {
        ws.send(payload);
      } catch {
        staleIds.push(connId);
      }
    }

    // Clean stale connections
    for (const id of staleIds) {
      this.connections.delete(id);
    }
  }
}
```

#### 2.2 `wrangler.jsonc` — Add DO bindings + migrations

Add before `"vars"` block:

```jsonc
"durable_objects": {
  "bindings": [
    {
      "binding": "TTS_PROGRESS",
      "class_name": "TtsProgressDo"
    }
  ]
},
"migrations": [
  {
    "tag": "v1-tts-progress-do",
    "new_classes": ["TtsProgressDo"]
  }
],
```

#### 2.3 `functions/[[path]].ts` — Add to Env interface + DO fetch routing

Inside `interface Env {}`:

```typescript
TTS_PROGRESS: DurableObjectNamespace<TtsProgressDo>;
```

Also import the DO class at the top:
```typescript
import { TtsProgressDo } from "../src/server/durable-objects/tts-progress-do";
```

Finally, add the DO export (below the default export's closing brace):
```typescript
export { TtsProgressDo };
```

#### 2.4 `app/entry.worker.ts` — Add same Env change + DO export

Same Env change as `[[path]].ts`. Add:

```typescript
import { TtsProgressDo } from "../src/server/durable-objects/tts-progress-do";
// Add to interface Env: TTS_PROGRESS: DurableObjectNamespace;
export { TtsProgressDo };
```

#### 2.5 `tts-consumer.ts` — Push updates to DO

After writing to KV cache in `writeUserJobCache()` / `handleTtsBatch()`, add:

```typescript
// ── Push real-time update to Durable Object ─────────────────────
async function pushToTtsProgressDo(
  env: any,
  uid: string,
  jobId: string,
  state: UserJobCacheState,
): Promise<void> {
  try {
    const doNamespace = env.TTS_PROGRESS as DurableObjectNamespace | undefined;
    if (!doNamespace) return; // DO not configured — fall back to polling

    const doId = doNamespace.idFromName(`user:${uid}`);
    const doStub = doNamespace.get(doId);

    await doStub.fetch('http://do/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'tts:progress',
        jobId,
        status: state.status,
        progress: state.status === 'completed' ? 100 : state.status === 'running' ? 50 : 0,
        audioKey: state.audioKey,
        warning: state.warning,
        error: state.error,
        code: state.code,
        timestamp: Date.now(),
      }),
    });
  } catch {
    // DO push failure is non-critical — client falls back to KV polling
  }
}
```

Call `pushToTtsProgressDo(env, job.uid, jobId, state)` after each `writeUserJobCache()` call.

#### 2.6 `api.v2.tts.ts` — Add WebSocket upgrade endpoint

Add new route handler in the `loader` or `action`:

```typescript
// GET /api/v2/tts/v2/ws — WebSocket upgrade for real-time TTS progress
if (pathname === '/api/v2/tts/v2/ws') {
  const uid = user?.uid;
  if (!uid) {
    return respondError('Authentication required', 401, undefined, ErrorCode.AUTH_REQUIRED);
  }

  const doNamespace = (ctx.env as any)?.TTS_PROGRESS as DurableObjectNamespace | undefined;
  if (!doNamespace) {
    return respondError('Real-time updates not available', 503, undefined, ErrorCode.SERVICE_UNAVAILABLE);
  }

  const doId = doNamespace.idFromName(`user:${uid}`);
  const doStub = doNamespace.get(doId);

  // Forward the WebSocket upgrade to the DO
  return doStub.fetch(request);
}
```

This route must be registered as an SSR route in `[[path]].ts`:
- Add `"/api/v2/tts/v2/ws"` — but it's already caught by `SSR_PREFIXES` since it starts with `/api/`.

However, Pages Functions routing won't forward WebSocket upgrades through React Router properly. The WebSocket upgrade needs to be handled at the Pages Function level. **Alternative**: Handle the WS upgrade in `functions/[[path]].ts` directly, BEFORE calling `handleRequest`.

In `functions/[[path]].ts`, add before the SPA routing logic:

```typescript
// ── WebSocket Upgrade for TTS Progress DO ──────────────────────
if (url.pathname === '/api/v2/tts/v2/ws' && request.headers.get('Upgrade') === 'websocket') {
  initEnv(env);
  const uid = // ... extract from auth session
  const doNamespace = env.TTS_PROGRESS;
  const doId = doNamespace.idFromName(`user:${uid}`);
  const doStub = doNamespace.get(doId);
  return doStub.fetch(request);
}
```

#### 2.7 `src/features/studio/hooks/useTtsWebSocket.ts` — Client WebSocket hook

```typescript
import { useEffect, useRef, useCallback } from 'react';
import { useStudioStore } from '../stores/useStudioStore';

interface WsMessage {
  type: string;
  jobId?: string;
  status?: string;
  progress?: number;
  audioKey?: string;
  warning?: string | null;
  error?: string;
  code?: string;
  timestamp: number;
  jobs?: Array<{
    jobId: string;
    status: string;
    progress: number;
    timestamp: number;
  }>;
}

interface UseTtsWebSocketOptions {
  enabled?: boolean;
  onProgress?: (jobId: string, progress: number) => void;
  onComplete?: (jobId: string, audioKey?: string) => void;
  onError?: (jobId: string, error: string) => void;
}

export function useTtsWebSocket(options: UseTtsWebSocketOptions = {}) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const { enabled = true } = options;

  const connect = useCallback(() => {
    if (!enabled) return;

    // Close existing connection
    if (wsRef.current) {
      wsRef.current.close();
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/v2/tts/v2/ws`;

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        console.debug('[TTS-WS] Connected');
        // Start ping interval
        pingTimerRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 30_000);
      });

      ws.addEventListener('message', (event) => {
        try {
          const msg: WsMessage = JSON.parse(event.data);

          switch (msg.type) {
            case 'tts:state:bulk':
              if (msg.jobs) {
                for (const job of msg.jobs) {
                  if (job.status === 'completed' && options.onComplete) {
                    options.onComplete(job.jobId);
                  }
                }
              }
              break;

            case 'tts:state:update':
              if (msg.jobId && msg.progress !== undefined && options.onProgress) {
                options.onProgress(msg.jobId, msg.progress);
              }
              if (msg.jobId && msg.status === 'completed' && options.onComplete) {
                options.onComplete(msg.jobId, msg.audioKey);
              }
              if (msg.jobId && msg.status === 'failed' && msg.error && options.onError) {
                options.onError(msg.jobId, msg.error);
              }
              break;

            case 'ws:connected':
              console.debug('[TTS-WS] Connected, active jobs:', msg.activeJobs);
              break;

            case 'pong':
              break;
          }
        } catch {
          // Malformed message — ignore
        }
      });

      ws.addEventListener('close', () => {
        console.debug('[TTS-WS] Disconnected');
        if (pingTimerRef.current) {
          clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        // Auto-reconnect after 3 seconds
        reconnectTimerRef.current = setTimeout(connect, 3_000);
      });

      ws.addEventListener('error', () => {
        ws.close();
      });
    } catch {
      // Connection failed — retry
      reconnectTimerRef.current = setTimeout(connect, 5_000);
    }
  }, [enabled, options]);

  const disconnect = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pingTimerRef.current) {
      clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  useEffect(() => {
    connect();
    return () => disconnect();
  }, [connect, disconnect]);

  return { disconnect, reconnect: connect, isConnected: wsRef.current?.readyState === WebSocket.OPEN };
}
```

### Commands to Run

```powershell
# 1. Create DO class directory
mkdir -p frontend/src/server/durable-objects

# 2. Regenerate Cloudflare types
cd frontend
npx wrangler types --env-interface CloudflareEnv cloudflare-env.d.ts

# 3. Type check
npm run typecheck

# 4. Build
npm run build

# 5. Deploy (requires DO migration)
npx wrangler pages deploy build/client --project-name v-flow-ai
```

### Verification Steps

1. ✅ TypeScript compiles with `TtsProgressDo` class and DO binding types
2. ✅ Build succeeds with DO migration tag
3. ✅ Dev server starts without DO binding errors (graceful when missing)
4. ✅ Manual: WebSocket upgrade succeeds at `/api/v2/tts/v2/ws`
5. ✅ Manual: TTS job status pushed to DO updates connected clients
6. ✅ Manual: Disconnection auto-reconnects within 5 seconds
7. ✅ Manual: Fallback to KV polling works when DO is unavailable

### Risk Level

**Medium** — Durable Objects add a new runtime dependency. If DO binding is misconfigured, the app still works via KV polling fallback. The `TTS_PROGRESS` DO namespace must be created in production before deploy (wrangler handles migration automatically).

### Estimated Time

**4 hours** — 1.5h DO class + 1h wiring (wrangler, Env, routes) + 1h client hook + 30m verification

---

## Item 3: Structured Logger Migration

### Objective
Replace all ~56 `console.log/error/warn` calls across server-side files with the existing structured `createLogger()` from `src/server/observability/logger.ts`, providing consistent JSON output for log aggregation.

### Files to Modify

| File | console calls | Priority |
|------|---------------|----------|
| `frontend/src/server/workers/tts-consumer.ts` | 4 | 🔴 High |
| `frontend/src/server/voiceClone/service.ts` | 6 | 🟡 Medium |
| `frontend/src/server/voiceClone/consentService.ts` | 6 | 🟡 Medium |
| `frontend/src/server/vertex/regionRouter.ts` | 1 (logVertexAiMetrics) | 🟢 Low |
| `frontend/src/server/account/service.ts` | 6 | 🟡 Medium |
| `frontend/src/server/utils/env.ts` | 1 | 🟢 Low |
| `frontend/src/server/cron/daily.ts` | 2 | 🟢 Low |
| `frontend/src/server/auth/encryption.ts` | 2 | 🟡 Medium |
| `frontend/src/server/auth/better-auth.ts` | 1 | 🟢 Low |
| `frontend/src/server/services/r2-lifecycle.ts` | 3 | 🟢 Low |
| `frontend/app/routes/api.v2.tts.ts` | 2 (already uses ttsLog for most) | 🟢 Low |
| `frontend/app/routes/api.auth.ts` | 5 | 🟡 Medium |
| `frontend/app/routes/api.v2.voiceClone.ts` | 6 | 🟡 Medium |
| `frontend/app/routes/api.v2.billing.ts` | 1 | 🟢 Low |
| `frontend/app/routes/api.v2.ops.frontendErrors.ts` | 1 | 🟢 Low |
| `frontend/app/routes/helpers/billingWebhook.ts` | 7 | 🟡 Medium |
| `frontend/app/routes/helpers/razorpayWebhook.ts` | 1 | 🟢 Low |
| `frontend/app/routes/helpers/receiptView.ts` | 1 | 🟢 Low |
| `frontend/app/entry.worker.ts` | 1 | 🟢 Low |
| `frontend/functions/[[path]].ts` | 1 (validateSpaRoute) | 🟢 Low |
| `frontend/functions/_middleware.js` | 0 (JS file, skip) | ⚪ Skip |

**Total: ~56 console calls across 20 files**

### Migration Pattern

For every `console.log/error/warn` call, replace with the equivalent logger call:

```typescript
// BEFORE:
console.error('[tts-consumer] KV binding not available');

// AFTER:
consumerLog.error('kv_binding_unavailable', { component: 'tts-consumer' });
```

Or for JSON-stringified logs:

```typescript
// BEFORE:
console.log(JSON.stringify({ event, ...data, timestamp: new Date().toISOString() }));

// AFTER:
cronLog.info(event, data);
```

### Batch 1: Core Services (Priority 🔴)

#### `tts-consumer.ts` — Add logger at top

```typescript
import { createLogger } from '../observability/logger';
const consumerLog = createLogger('tts.consumer');
```

Replace:
- `console.error('[tts-consumer] KV binding not available'')` → `consumerLog.error('kv_binding_unavailable')`
- `console.error('[tts-consumer] user job cache write failed:', ...)` → `consumerLog.error('cache_write_failed', { error: (err as Error).message })`

#### `cron/daily.ts` — Replace logStructured helper

Replace:
```typescript
function logStructured(event: string, data: Record<string, unknown>): void {
  console.log(JSON.stringify({ event, ...data, timestamp: new Date().toISOString() }));
}
```

With:
```typescript
import { createLogger } from '../observability/logger';
const cronLog = createLogger('cron.daily');

function logStructured(event: string, data: Record<string, unknown>): void {
  cronLog.info(event, data);
}
```

### Batch 2: Route Handlers (Priority 🟡)

#### `api.auth.ts` — Add logger

```typescript
const authLog = createLogger('api.auth');
```

Replace:
- `console.warn(...)` → `authLog.warn('...', { ... })`
- `console.error(...)` → `authLog.error('...', { error: ... })`

#### `api.v2.voiceClone.ts` — Add logger

```typescript
const vcLog = createLogger('api.voiceClone');
```

Replace all 6 `console.error/log` calls with structured equivalents.

#### `billingWebhook.ts` — Add logger

```typescript
const webhookLog = createLogger('billing.webhook');
```

Replace all 7 `console.error/warn` calls.

### Batch 3: Auth & Remaining (Priority 🟢)

#### `encryption.ts` — Add logger

```typescript
import { createLogger } from '../../observability/logger';
const encLog = createLogger('auth.encryption');
```

#### `better-auth.ts` — Replace the console.warn

```typescript
import { createLogger } from '../observability/logger';
// already has access to a logger or use inline
```

#### `regionRouter.ts` — Replace logVertexAiMetrics

The `logVertexAiMetrics` function currently does:
```typescript
console.log(JSON.stringify({ type: 'vertex-ai-call', ...metrics, timestamp: new Date().toISOString() }));
```

Replace with:
```typescript
import { createLogger } from '../observability/logger';
const vertexLog = createLogger('vertex.router');

export function logVertexAiMetrics(metrics: VertexAiMetrics): void {
  vertexLog.info('vertex_ai_call', metrics);
}
```

### Exact File Edit Strategy

Rather than editing all 20 files individually, use a systematic approach:

1. **Create a migration script** that can be run file-by-file
2. **Phase the migration** in 3 batches (each independently verifiable)
3. **Each batch** covers a logical group of files

**Implementation notes:**
- Each file gets a `const xxxLog = createLogger('namespace');` at top
- Replace `console.log(str)` with `xxxLog.info('event_name', { ... })`
- Replace `console.error(prefix, err)` with `xxxLog.error('event_name', { error: err.message })`
- Replace `console.warn(str)` with `xxxLog.warn('event_name', { ... })`
- JSON-stringified logs: convert to structured fields

### Commands to Run

```powershell
# Batch 1: Core services
# Edit each file — then verify
cd frontend
npm run typecheck
npm run build

# Batch 2: Routes
# Edit each file — then verify
npm run typecheck
npm run build

# Batch 3: Auth + remaining
# Edit each file — then verify
npm run typecheck
npm run build
```

### Verification Steps

1. ✅ `npm run typecheck` passes after each batch
2. ✅ `npm run build` passes after each batch
3. ✅ `grep -r "console\.\(log\|error\|warn\|debug\)" frontend/src/server/ --include="*.ts" | wc -l` shows < 5 remaining (only logger.ts itself has console calls)
4. ✅ `grep -r "console\.\(log\|error\|warn\|debug\)" frontend/app/ --include="*.ts" | wc -l` shows < 5 remaining
5. ✅ Runtime: no functional changes — all logs now go through structured logger
6. ✅ Runtime: dev mode shows human-readable format, prod shows JSON

### Risk Level

**Low** — Purely additive change; replaces console calls with equivalent logger calls. Zero functional impact. Each file is small and independently verifiable.

### Estimated Time

**3 hours** — 1h per batch (each batch: 30min edits + 15min typecheck + 15min build)

---

## Item 4: DO-Backed Per-User Rate Limiting

### Objective
Replace the in-memory `Map`-based rate limiter in `functions/_middleware.js` with a Durable Object-backed persistent rate limiter that survives cold starts and scales to 10K+ concurrent users.

### Current State
- **Location:** `frontend/functions/_middleware.js` lines 20-140
- **Mechanism:** In-memory `Map<limiterName, Map<key, { count, windowStart }>>`
- **Limits:** TTS=15/min, VC=15/min, Auth=5/min, Admin=30/min, API=60/min, Public=30/min, + Global=60/min per user
- **Problem:** Resets on every cold start. ~95% accuracy via sticky routing but not guaranteed.

### Files to Modify

| File | Change |
|------|--------|
| `frontend/wrangler.jsonc` | Add `RATE_LIMITER` DO binding + migration |
| `frontend/cloudflare-env.d.ts` | Regenerate types |
| `frontend/src/server/durable-objects/rate-limiter-do.ts` | **New file** — Sliding window rate limiter DO |
| `frontend/functions/[[path]].ts` | Add `RATE_LIMITER` to `Env` interface + DO export |
| `frontend/app/entry.worker.ts` | Add `RATE_LIMITER` to `Env` interface + DO export |
| `frontend/functions/_middleware.js` | Rewrite rate limiting to use DO stub |

### Exact Code Changes

#### 4.1 `src/server/durable-objects/rate-limiter-do.ts` — New DO class

```typescript
/**
 * RateLimiterDo — Durable Object for per-user sliding window rate limiting.
 *
 * Architecture:
 *   One DO per rate limit namespace (TTS, AUTH, API, GLOBAL, etc.).
 *   Within each DO, all counters are stored in-memory Map and persisted
 *   to DO storage for cold-start recovery.
 *
 *   Window: sliding 60-second window with per-millisecond precision.
 *   Cleanup: stale entries purged every 100 writes (Map size threshold).
 *
 * Benefits over in-memory Map:
 *   ✅ Survives cold starts — state persisted in DO storage
 *   ✅ Global consistency — all requests hit same DO for a namespace
 *   ✅ No sticky routing dependence — 100% accurate
 *   ✅ Free tier: 1M requests/mo — at 60 req/min × 1000 users = 1.8M req/mo
 *      (slightly over free tier at 10K users, ~$1.35/mo overage)
 */

interface RateLimitEntry {
  /** Sliding window start timestamp (ms) */
  windowStart: number;
  /** Request count in current window */
  count: number;
}

interface RateLimitConfig {
  limit: number;
  windowMs: number;
}

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfter: number | null;
  resetAt: number;
}

const NAMESPACE_CONFIGS: Record<string, RateLimitConfig> = {
  TTS:         { limit: 15, windowMs: 60_000 },
  VOICE_CLONE: { limit: 15, windowMs: 60_000 },
  AUTH:        { limit: 5,  windowMs: 60_000 },
  ADMIN:       { limit: 30, windowMs: 60_000 },
  API:         { limit: 60, windowMs: 60_000 },
  PUBLIC:      { limit: 30, windowMs: 60_000 },
  GLOBAL:      { limit: 60, windowMs: 60_000 },
};

export class RateLimiterDo {
  private storage: DurableObjectStorage;
  private buckets: Map<string, RateLimitEntry> = new Map();
  private writeCount = 0;

  constructor(ctx: DurableObjectState) {
    this.storage = ctx.storage;
    // Restore state from storage on wakeup
    ctx.blockConcurrencyWhile(async () => {
      const stored = await this.storage.list<RateLimitEntry>({ prefix: 'bucket:' });
      for (const [key, entry] of stored) {
        this.buckets.set(key.slice(7), entry); // strip 'bucket:' prefix
      }
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'POST' && url.pathname === '/check') {
      const { namespace, key } = await request.json() as { namespace: string; key: string };
      const config = NAMESPACE_CONFIGS[namespace];
      if (!config) {
        return Response.json({ error: `Unknown namespace: ${namespace}` }, { status: 400 });
      }

      const result = this.check(namespace, key, config);
      return Response.json(result);
    }

    if (request.method === 'GET' && url.pathname === '/status') {
      return Response.json({
        namespaces: Object.keys(NAMESPACE_CONFIGS),
        activeKeys: this.buckets.size,
      });
    }

    return new Response('Not Found', { status: 404 });
  }

  private check(namespace: string, key: string, config: RateLimitConfig): RateLimitResult {
    const now = Date.now();
    const bucketKey = `${namespace}:${key}`;
    let entry = this.buckets.get(bucketKey);

    // Clean stale entries periodically
    this.writeCount++;
    if (this.writeCount % 100 === 0) {
      this.cleanStale(now);
    }

    // New window or expired window
    if (!entry || entry.windowStart < now - config.windowMs) {
      entry = { count: 1, windowStart: now };
      this.buckets.set(bucketKey, entry);
      this.persist(bucketKey, entry);
      return {
        allowed: true,
        remaining: config.limit - 1,
        retryAfter: null,
        resetAt: now + config.windowMs,
      };
    }

    // Increment in current window
    entry.count++;
    if (entry.count > config.limit) {
      const retryAfter = Math.ceil((entry.windowStart + config.windowMs - now) / 1000);
      return {
        allowed: false,
        remaining: 0,
        retryAfter,
        resetAt: entry.windowStart + config.windowMs,
      };
    }

    // Persist periodically (every 5 writes to avoid excessive I/O)
    if (this.writeCount % 5 === 0) {
      this.persist(bucketKey, entry);
    }

    return {
      allowed: true,
      remaining: config.limit - entry.count,
      retryAfter: null,
      resetAt: entry.windowStart + config.windowMs,
    };
  }

  private cleanStale(now: number): void {
    const cutoff = now - 120_000; // 2x window max
    for (const [key, entry] of this.buckets) {
      if (entry.windowStart < cutoff) {
        this.buckets.delete(key);
        // Fire-and-forget storage delete (no await in synchronous path)
        this.storage.delete(`bucket:${key}`).catch(() => {});
      }
    }
  }

  private persist(bucketKey: string, entry: RateLimitEntry): void {
    // Fire-and-forget — rate limiters are speed-critical
    this.storage.put(`bucket:${bucketKey}`, entry).catch(() => {});
  }
}
```

#### 4.2 `wrangler.jsonc` — Add RATE_LIMITER binding

Add to `durable_objects.bindings` array:

```jsonc
{
  "binding": "RATE_LIMITER",
  "class_name": "RateLimiterDo"
}
```

Add to `migrations` array:

```jsonc
{
  "tag": "v2-rate-limiter-do",
  "new_classes": ["RateLimiterDo"]
}
```

#### 4.3 `functions/_middleware.js` — Rewrite rate limit check

Replace the `incrementCounter()` function with DO-backed check:

```javascript
// ─── DO-Backed Rate Limiter ──────────────────────────────────────
// Uses Durable Object for persistent, globally-consistent rate limiting.
// Falls back to in-memory Map when DO binding is unavailable (dev).

async function checkRateLimitDO(request, env, path) {
  const info = checkEndpointLimit(path);
  if (!info) return null;

  const userId = getUserId(request, env, info.useAuthKey);

  // Try DO-backed rate limiter
  const doNamespace = env.RATE_LIMITER;
  if (doNamespace) {
    const doId = doNamespace.idFromName(info.limiterName);
    const doStub = doNamespace.get(doId);

    // Layer 1: Endpoint-specific
    const endpointResult = await doStub.fetch('http://do/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        namespace: info.limiterName,
        key: `${info.limiterName}:${userId}`,
      }),
    });
    const epData = await endpointResult.json();
    if (!epData.allowed) {
      return buildRateLimitResponse(info.limiterName, info.config, epData.retryAfter, request);
    }

    // Layer 2: Global per-user cap
    const globalResult = await doStub.fetch('http://do/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        namespace: 'GLOBAL',
        key: `user:${userId}`,
      }),
    });
    const glData = await globalResult.json();
    if (!glData.allowed) {
      return buildRateLimitResponse('GLOBAL', USER_GLOBAL_LIMIT, glData.retryAfter, request);
    }

    return null;
  }

  // Fallback: in-memory Map (same as current)
  return checkRateLimitInMemory(request, path);
}
```

Keep the existing `checkRateLimit()` as `checkRateLimitInMemory()` for fallback. Rename the main exported function call to use `checkRateLimitDO()` first.

#### 4.4 `functions/[[path]].ts` — Add RATE_LIMITER to Env

```typescript
RATE_LIMITER: DurableObjectNamespace;
```

Add import and export:
```typescript
import { RateLimiterDo } from "../src/server/durable-objects/rate-limiter-do";
export { RateLimiterDo };
```

### Commands to Run

```powershell
# 1. Create the DO class
# (manual file creation)

# 2. Regenerate types
cd frontend
npx wrangler types --env-interface CloudflareEnv cloudflare-env.d.ts

# 3. Type check (JS middleware won't be checked, TS files must pass)
npm run typecheck

# 4. Build
npm run build
```

### Verification Steps

1. ✅ TypeScript compiles with `RateLimiterDo` class
2. ✅ Build succeeds with DO migration tag
3. ✅ Dev: rate limiter falls back to in-memory when DO unavailable
4. ✅ Prod: DO-backed rate limiting works with persistent state
5. ✅ Manual: Hit `/api/v2/tts` 16 times in 1 minute → 15th succeeds, 16th returns 429
6. ✅ Manual: Cold restart retains rate limit state (DO survives)
7. ✅ Manual: Global cap (60/min) blocks multi-endpoint hammering

### Risk Level

**Medium** — Rewrites core middleware logic. The in-memory fallback ensures dev environments still work. Production deploy requires DO migration which is handled by wrangler.

### Estimated Time

**3 hours** — 1.5h DO class + 1h middleware rewrite + 30m verification

---

## Item 5: Final QA & Verification

### Objective
Execute a comprehensive verification suite covering TypeScript type checking, linting, production build, runtime smoke tests, API endpoint tests, auth flow, payment flow, R2/KV/Queue operations, accessibility, performance, and bundle analysis.

### Complete Verification Checklist

#### A. Static Analysis (Automated)

| # | Check | Command | Pass/Fail Criteria | Est. Time |
|---|-------|---------|-------------------|-----------|
| 1 | TypeScript type check | `cd frontend && npm run typecheck` | ✅ Zero errors, exit code 0 | 1 min |
| 2 | ESLint | `cd frontend && npm run lint` | ✅ Zero errors, zero warnings (exit code 0) | 30s |
| 3 | Production build | `cd frontend && npm run build` | ✅ Build completes, output in `build/client/` | 2 min |
| 4 | Bundle analysis | `cd frontend && npm run analyze` | ✅ Generates `stats.html` in `build/` | 2 min |
| 5 | Client import validation | `cd frontend && npm run validate:client-imports` | ✅ No server-only imports in client bundle | 10s |

#### B. Unit & Integration Tests (Automated)

| # | Check | Command | Pass/Fail Criteria | Est. Time |
|---|-------|---------|-------------------|-----------|
| 6 | Full test suite | `cd frontend && npm run test:ci` | ✅ All tests pass, exit code 0 | 5 min |
| 7 | TTS API tests | `cd frontend && npx vitest run tests/api.v2.tts.test.ts` | ✅ All TTS test cases pass | 30s |
| 8 | Auth API tests | `cd frontend && npx vitest run tests/api.auth.test.ts` | ✅ All auth test cases pass | 30s |
| 9 | Billing API tests | `cd frontend && npx vitest run tests/api.v2.billing.test.ts` | ✅ All billing test cases pass | 30s |
| 10 | Voice clone tests | `cd frontend && npx vitest run tests/api.v2.voiceClone.test.ts` | ✅ All VC test cases pass | 30s |
| 11 | Admin API tests | `cd frontend && npx vitest run tests/api.v2.admin.test.ts` | ✅ All admin test cases pass | 30s |
| 12 | AI route tests | `cd frontend && npx vitest run tests/ai*.test.ts tests/api.v2.ai.test.ts` | ✅ All AI test cases pass | 30s |
| 13 | Account service tests | `cd frontend && npx vitest run tests/accountService.test.ts` | ✅ All account service tests pass | 30s |
| 14 | Accessibility tests | `cd frontend && npx vitest run tests/a11y.test.ts tests/a11y.test.tsx` | ✅ No WCAG violations detected | 1 min |

#### C. Runtime Smoke Tests (Manual + Browser)

| # | Check | Procedure | Pass/Fail Criteria | Est. Time |
|---|-------|-----------|-------------------|-----------|
| 15 | Dev server starts | `cd frontend && npm run dev` → wait for "ready" message | ✅ Server starts on port 3100, no errors | 30s |
| 16 | Landing page loads | Open `http://localhost:3100` in browser | ✅ Page renders, no console errors, status 200 | 10s |
| 17 | Login page loads | Open `http://localhost:3100/app/login` | ✅ Login form renders, Turnstile widget visible | 10s |
| 18 | SPA routes work | Open `http://localhost:3100/app/voices` | ✅ SPA shell renders, redirects to login (no auth) | 10s |
| 19 | API health check | `Invoke-WebRequest http://localhost:3100/api/v2/health` | ✅ Returns 200 with `{ ok: true }` | 5s |
| 20 | TTS endpoint (GET) | `Invoke-WebRequest http://localhost:3100/api/v2/tts/v2/jobs/test` | ✅ Returns 404 (expected — no auth) or 401 | 5s |
| 21 | CORS preflight | `Invoke-WebRequest -Method OPTIONS http://localhost:3100/api/v2/tts` | ✅ Returns 204 with CORS headers | 5s |
| 22 | Security headers | Check response headers on landing page | ✅ Has `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, `CSP` | 5s |
| 23 | Robots.txt | Open `http://localhost:3100/robots.txt` | ✅ Returns valid robots.txt with sitemap URL | 5s |
| 24 | Sitemap.xml | Open `http://localhost:3100/sitemap.xml` | ✅ Returns valid XML sitemap | 5s |

#### D. Functional Flow Tests (Manual)

| # | Check | Procedure | Pass/Fail Criteria | Est. Time |
|---|-------|-----------|-------------------|-----------|
| 25 | Auth flow (login) | POST to `/api/auth/sign-in/email` with valid credentials | ✅ Returns session token, no error | 30s |
| 26 | Auth flow (logout) | POST to `/api/auth/sign-out` with valid session | ✅ Session invalidated, returns 200 | 10s |
| 27 | Session persistence | Login → wait 30s → refresh page | ✅ Session cookie persists, user still authenticated | 30s |
| 28 | Payment flow (create order) | POST to billing endpoint with valid order | ✅ Order created, returns order_id | 30s |
| 29 | Payment webhook | POST mock Razorpay webhook event to `/api/v2/billing/webhook` | ✅ Webhook processed, subscription updated | 30s |
| 30 | TTS generation | POST to `/api/v2/tts/v2/jobs` with valid text | ✅ Job created, status = "completed", audio returned | 30s |
| 31 | R2 upload | Invoke a flow that writes to AUDIO_BUCKET | ✅ Object appears in R2 (check dashboard or list) | 1 min |
| 32 | KV read/write | Invoke a flow that reads/writes CACHE KV | ✅ Data persists, readable after write | 30s |
| 33 | Queue produce | Submit TTS job that goes through JOB_QUEUE | ✅ Message appears in queue metrics | 1 min |
| 34 | Queue consume | Submit TTS job, wait for consumer to process | ✅ Message consumed, status updated in KV | 2 min |
| 35 | Cron trigger | Simulate via `wrangler pages deployment list` + manual trigger | ✅ Daily maintenance runs without error | 5 min |

#### E. Performance & Quality Gates

| # | Check | Tool/Command | Pass/Fail Criteria | Est. Time |
|---|-------|-------------|-------------------|-----------|
| 36 | Lighthouse performance | `cd frontend && npm run perf:lighthouse` | ✅ Performance score ≥ 80 | 2 min |
| 37 | Lighthouse accessibility | `cd frontend && npm run perf:lighthouse` | ✅ A11y score ≥ 90 | (included) |
| 38 | Lighthouse SEO | `cd frontend && npm run perf:lighthouse` | ✅ SEO score ≥ 90 | (included) |
| 39 | Bundle size check | Check `stats.html` from bundle analysis | ✅ Main vendor chunk < 300KB gzip | 2 min |
| 40 | Bundle code-splitting | Check per-route chunk sizes | ✅ No single route chunk > 100KB gzip | 2 min |

#### F. Data Integrity Checks

| # | Check | Procedure | Pass/Fail Criteria | Est. Time |
|---|-------|-----------|-------------------|-----------|
| 41 | DB migration state | `npx drizzle-kit check` | ✅ No pending migrations, schema in sync | 10s |
| 42 | FK constraints | Query Turso for existing FK violations | ✅ All foreign key references are valid | 30s |
| 43 | Rate limiter persistence | Hit rate limit → cold restart DO → verify limit persists | ✅ Count survives DO restart | 1 min |
| 44 | Analytics data points | Verify Analytics Engine dashboard shows datapoints | ✅ Events visible in Cloudflare dashboard | 2 min |

### Automated Test Script

Create `frontend/scripts/phase4-qa.mjs`:

```javascript
#!/usr/bin/env node
/**
 * Phase 4+ QA Orchestrator
 *
 * Runs all verification checks sequentially and reports results.
 * Exit code: 0 = all passed, 1 = some failed, 2 = critical failures
 */

const { execSync } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CHECKS = [
  // A. Static Analysis
  { name: 'TypeScript type check', cmd: 'npm run typecheck', category: 'A', critical: true },
  { name: 'ESLint', cmd: 'npm run lint', category: 'A', critical: true },
  { name: 'Production build', cmd: 'npm run build', category: 'A', critical: true },
  { name: 'Client import validation', cmd: 'npm run validate:client-imports', category: 'A', critical: true },

  // B. Tests
  { name: 'TTS API tests', cmd: 'npx vitest run tests/api.v2.tts.test.ts --reporter=verbose', category: 'B', critical: true },
  { name: 'Auth API tests', cmd: 'npx vitest run tests/api.auth.test.ts --reporter=verbose', category: 'B', critical: true },
  { name: 'Billing API tests', cmd: 'npx vitest run tests/api.v2.billing.test.ts --reporter=verbose', category: 'B', critical: false },
  { name: 'Voice clone API tests', cmd: 'npx vitest run tests/api.v2.voiceClone.test.ts --reporter=verbose', category: 'B', critical: false },
  { name: 'Account service tests', cmd: 'npx vitest run tests/accountService.test.ts --reporter=verbose', category: 'B', critical: false },
  { name: 'Accessibility tests', cmd: 'npx vitest run tests/a11y.test.ts --reporter=verbose', category: 'B', critical: false },
];

async function run() {
  const results = [];
  let hasCriticalFailure = false;

  console.log('='.repeat(60));
  console.log('  Phase 4+ QA Verification Suite');
  console.log('='.repeat(60));
  console.log();

  for (const check of CHECKS) {
    process.stdout.write(`[${check.category}] ${check.name}... `);
    try {
      execSync(check.cmd, { cwd: ROOT, stdio: 'pipe', timeout: 120_000 });
      console.log('✅ PASS');
      results.push({ ...check, passed: true });
    } catch (err) {
      const output = err.stdout?.toString() || '';
      const isTimeout = err.killed;
      console.log(isTimeout ? '⏰ TIMEOUT' : '❌ FAIL');
      if (output) console.log(output.slice(0, 500));
      results.push({ ...check, passed: false });
      if (check.critical) hasCriticalFailure = true;
    }
  }

  // Summary
  console.log();
  console.log('='.repeat(60));
  console.log('  Results Summary');
  console.log('='.repeat(60));
  const passed = results.filter(r => r.passed).length;
  const failed = results.filter(r => !r.passed).length;
  console.log(`  Passed: ${passed}/${results.length}`);
  console.log(`  Failed: ${failed}/${results.length}`);
  console.log(`  Critical failures: ${hasCriticalFailure ? 'YES 🚫' : 'NO ✅'}`);
  console.log();

  if (failed > 0) {
    console.log('  Failed checks:');
    for (const r of results.filter(r => !r.passed)) {
      console.log(`    ❌ [${r.category}] ${r.name}${r.critical ? ' (CRITICAL)' : ''}`);
    }
    console.log();
  }

  process.exit(hasCriticalFailure ? 2 : failed > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('QA script failed:', err);
  process.exit(2);
});
```

### Commands to Run

```powershell
# Run the full QA suite
cd frontend
node scripts/phase4-qa.mjs

# Run individual checks
npm run typecheck
npm run lint
npm run build
npm run test:ci
npm run analyze

# Dev server smoke test (run in separate terminal)
# Terminal 1:
npm run dev
# Terminal 2:
node scripts/smoke-test.mjs

# Lighthouse audit
npm run perf:lighthouse

# Playwright E2E smoke tests
npm run e2e:smoke
```

### Verification Steps for the QA Itself

1. ✅ QA script exits with code 0 when all checks pass
2. ✅ QA script exits with code 2 when critical checks fail
3. ✅ QA script exits with code 1 when non-critical checks fail
4. ✅ All individual commands can be run separately for debugging
5. ✅ Dev server starts and responds to requests
6. ✅ Lighthouse scores meet thresholds (Perf ≥80, A11y ≥90, SEO ≥90)

### Risk Level

**Low** — QA is non-destructive verification. Zero production impact.

### Estimated Time

**2 hours** — 30m script setup + 1h automated checks + 30m manual verification

---

## Dependency Graph & Execution Order

```mermaid
graph TD
    subgraph "Phase 4+ Execution Order"
        A[Item 3: Logger Migration<br/>~3h | Low risk] --> B[Item 1: Analytics Engine<br/>~45min | Low risk]
        A --> C[Item 4: DO Rate Limiter<br/>~3h | Medium risk]
        B --> D[Item 2: DO TTS Progress<br/>~4h | Medium risk]
        C --> D
        D --> E[Item 5: Final QA<br/>~2h | Low risk]
    end

    style A fill:#90EE90,stroke:#333
    style B fill:#90EE90,stroke:#333
    style C fill:#FFD700,stroke:#333
    style D fill:#FFD700,stroke:#333
    style E fill:#90EE90,stroke:#333
```

### Recommended Execution Sequence

| Step | Item | Depends On | Est. Time | Parallelizable |
|------|------|-----------|-----------|----------------|
| 1 | Item 3: Logger Migration (Batch 1) | None | 1h | ✅ Can parallelize with Item 4 research |
| 2 | Item 1: Analytics Engine | None | 45min | ✅ Can parallelize with Step 1 |
| 3 | Item 3: Logger Migration (Batch 2) | Step 1 | 1h | ❌ Sequential |
| 4 | Item 4: DO Rate Limiter | None | 3h | ✅ Can parallelize with Steps 1-3 |
| 5 | Item 3: Logger Migration (Batch 3) | Step 3 | 1h | ❌ Sequential |
| 6 | Item 2: DO TTS Progress | Step 4 (shares patterns) | 4h | ✅ Can parallelize with Step 5 |
| 7 | Item 5: Final QA | All above | 2h | ❌ Must be last |

**Total wall-clock time (sequential):** ~12.75 hours  
**With parallelization:** ~7 hours (Steps 1+2+4 in parallel, then 3+6 in parallel, then 5, then 7)

### Sub-Agent Parallelization Strategy

To minimize wall-clock time, fan out the independent items:

```
Wave 1 (parallel):
  ├── Sub-agent A: Logger Migration (all 3 batches) — ~3h
  ├── Sub-agent B: Analytics Engine — ~45min
  └── Sub-agent C: DO Rate Limiter — ~3h

Wave 2 (parallel, after Wave 1 B & C complete):
  └── Sub-agent D: DO TTS Progress — ~4h (uses DO patterns from C)

Wave 3 (after all above):
  ├── Sub-agent E: Final QA orchestration — ~2h
  └── Manual: Dev server smoke test, browser verification
```

---

## Rollback Procedures

### Per-Item Rollback

| Item | Rollback Method | Time | Data Loss Risk |
|------|----------------|------|---------------|
| Analytics Engine | Remove `analytics_engine` block from `wrangler.jsonc`, revert code | 5 min | None — Analytics Engine is write-only |
| DO TTS Progress | Remove DO binding + migration from `wrangler.jsonc`, delete DO class, revert client hook | 15 min | None — KV polling fallback still works |
| Logger Migration | Revert individual file edits via git | 5 min per file | None — pure refactor |
| DO Rate Limiter | Remove DO binding + migration from `wrangler.jsonc`, restore in-memory fallback | 15 min | Rate limit state lost — acceptable |
| Any DO migration | `wrangler deploy --delete-class className` to remove DO class | 5 min | All DO storage for that class deleted |

### Full Rollback

```powershell
# 1. Revert all code changes
git reset --hard HEAD
git clean -fd

# 2. Revert wrangler.jsonc (remove DO bindings, analytics engine)
git checkout -- frontend/wrangler.jsonc

# 3. Redeploy previous stable build
cd frontend
npm run build
npx wrangler pages deploy build/client --project-name v-flow-ai

# 4. If DO classes were created, delete them
npx wrangler deploy --delete-class TtsProgressDo
npx wrangler deploy --delete-class RateLimiterDo

# 5. Verify rollback
npm run typecheck
npm run build
```

### Pre-Deployment Safety Checks

Before deploying to production:

1. ✅ Run full QA suite (`node scripts/phase4-qa.mjs`) — exit code 0
2. ✅ Deploy to staging first (`wrangler pages deploy --project-name vflowai-staging`)
3. ✅ Verify staging: smoke test all major flows
4. ✅ Deploy to production with `--commit-draft` flag for gradual rollout
5. ✅ Monitor Cloudflare dashboard for error spikes (first 30 min)
6. ✅ Monitor Analytics Engine for expected data points

---

*End of Phase 4+ Implementation Plan*
