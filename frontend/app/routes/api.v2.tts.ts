import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { db } from "../../src/server/db/drizzleClient";
import { monthlyTokens } from "../../src/server/db/schema";
import { sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import { synthesize, isConfigured as isCloudTtsConfigured } from "../../src/services/cloudTtsService";
import { deductVfFromBalance } from "../../src/server/services/vf-service";

interface CachedJob {
  audioContent: Buffer;
  contentType: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  error?: string;
  payload?: any;
  requestId?: string;
}

const jobsCache = new Map<string, { data: CachedJob; expires: number }>();
const JOBS_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

function getCachedJob(key: string): CachedJob | undefined {
  const entry = jobsCache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expires) {
    jobsCache.delete(key);
    return undefined;
  }
  return entry.data;
}

function setCachedJob(key: string, data: CachedJob): void {
  jobsCache.set(key, { data, expires: Date.now() + JOBS_CACHE_TTL });
}


async function recordTokenUsage(uid: string, charCount: number): Promise<void> {
  if (charCount <= 0) return;
  const monthKey = new Date().toISOString().slice(0, 7);
  await db.insert(monthlyTokens).values({ uid, month: monthKey, used: charCount })
    .onConflictDoUpdate({
      target: [monthlyTokens.uid, monthlyTokens.month],
      set: { used: sql`used + ${charCount}` },
    }).run();
}

async function forwardToBackend(request: Request, targetPathname: string): Promise<Response> {
  const API_BASE = process.env.VITE_API_BASE_URL || 'https://v-flow-ai-api.1wasim9851229685.workers.dev';
  const url = new URL(request.url);
  const targetUrl = `${API_BASE}${targetPathname}${url.search}`;

  const headers = new Headers(request.headers);
  headers.delete("host");

  const response = await fetch(targetUrl, {
    method: request.method,
    headers,
    body: request.method !== "GET" && request.method !== "HEAD" ? await request.arrayBuffer() : null,
  });

  return new Response(response.body, {
    status: response.status,
    headers: response.headers,
  });
}

export const loader = apiHandler(async (request, user) => {
  const url = new URL(request.url);
  const pathname = url.pathname;

  // 1. GET /api/v2/tts/v2/jobs/:jobId/result/audio
  const matchResultAudio = pathname.match(/^\/api\/v2\/tts\/v2\/jobs\/([^\/]+)\/result\/audio$/);
  if (matchResultAudio) {
    const jobId = matchResultAudio[1]!;
    const job = getCachedJob(jobId);
    if (!job || job.status !== 'completed') {
      return new Response('Audio not found or job not completed.', { status: 404, headers: { 'Content-Type': 'text/plain' } });
    }
    return new Response(new Uint8Array(job.audioContent), {
      headers: {
        'Content-Type': job.contentType,
        'Content-Length': String(job.audioContent.length),
      },
    });
  }

  // 2. GET /api/v2/tts/v2/jobs/:jobId/chunks/:chunkIndex/audio
  const matchChunkAudio = pathname.match(/^\/api\/v2\/tts\/v2\/jobs\/([^\/]+)\/chunks\/([^\/]+)\/audio$/);
  if (matchChunkAudio) {
    const jobId = matchChunkAudio[1]!;
    const job = getCachedJob(jobId);
    if (!job || job.status !== 'completed') {
      return new Response('Chunk not found or job not completed.', { status: 404, headers: { 'Content-Type': 'text/plain' } });
    }
    return new Response(new Uint8Array(job.audioContent), {
      headers: {
        'Content-Type': job.contentType,
        'Content-Length': String(job.audioContent.length),
      },
    });
  }

  // 3. GET /api/v2/tts/v2/jobs/:jobId
  const matchJobStatus = pathname.match(/^\/api\/v2\/tts\/v2\/jobs\/([^\/]+)$/);
  if (matchJobStatus) {
    const jobId = matchJobStatus[1]!;
    const job = getCachedJob(jobId);
    if (!job) {
      return Response.json({ error: 'Job not found.' }, { status: 404 });
    }

    if (job.status === 'failed') {
      return Response.json({
        ok: false,
        jobId,
        status: 'failed',
        error: job.error,
      });
    }

    return Response.json({
      ok: true,
      jobId,
      requestId: job.requestId,
      status: job.status,
      result: {
        audioBase64: job.audioContent.toString('base64'),
        mediaType: job.contentType,
        headers: {
          'content-type': job.contentType,
        },
      },
    });
  }

  // 4. GET /api/v2/tts/novel/jobs/:jobId
  const matchNovelJobStatus = pathname.match(/^\/api\/v2\/tts\/novel\/jobs\/([^\/]+)$/);
  if (matchNovelJobStatus) {
    const jobId = matchNovelJobStatus[1]!;
    return forwardToBackend(request, `/api/v2/studio/tts/novel/jobs/${jobId}`);
  }

  return Response.json({ error: "Not Found" }, { status: 404 });
}, { rateLimitType: 'tts', enforceTokenLimit: true });

export const action = apiHandler(async (request, user) => {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method;

  if (method !== 'POST') {
    return Response.json({ error: "Method Not Allowed" }, { status: 405 });
  }

  // 1. POST /api/v2/tts/v2/sessions
  if (pathname === '/api/v2/tts/v2/sessions') {
    const sessionKey = 'mock-session-' + randomUUID();
    return Response.json({
      ok: true,
      sessionKey,
      expiresAtMs: Date.now() + 3600_000,
      ttlSeconds: 3600,
    });
  }

  // 2. POST /api/v2/tts/v2/sessions/:sessionKey/cancel
  const matchSessionCancel = pathname.match(/^\/api\/v2\/tts\/v2\/sessions\/([^\/]+)\/cancel$/);
  if (matchSessionCancel) {
    const sessionKey = matchSessionCancel[1];
    return Response.json({
      ok: true,
      sessionKey,
      cancelledCount: 1,
    });
  }

  // 3. POST /api/v2/tts/v2/jobs
  if (pathname === '/api/v2/tts/v2/jobs') {
    const body = await request.json().catch(() => null);
    if (!body) return Response.json({ error: 'Payload is required.' }, { status: 400 });

    const text = String(body.text || '').trim();
    if (!text) return Response.json({ error: 'text is required.' }, { status: 400 });

    const voice = String(body.voice || 'Kore').trim();
    const language = String(body.language || 'en-US').trim();
    const engine = (body.engine === 'PRIME' || body.engine === 'VECTOR') ? body.engine : 'VECTOR';
    const speed = Number(body.speed || 1.0);
    const pitch = Number(body.pitch || 0);
    const requestId = String(body.request_id || body.requestId || randomUUID()).trim();

    const jobId = randomUUID();

    try {
      if (!isCloudTtsConfigured()) {
        return Response.json({ error: 'Cloud TTS service is not configured.', code: 'tts_provider_error' }, { status: 503 });
      }

      let audioContent: Buffer;
      let contentType: string;

      try {
        const result = await synthesize({
          text,
          voice,
          language,
          engine,
          speed,
          pitch,
          requestId,
          outputFormat: 'wav',
        });
        audioContent = result.audioContent;
        contentType = result.contentType;
      } catch (vertexErr: any) {
        console.error('[TTS Router] Vertex TTS failed:', vertexErr.message || vertexErr);
        return Response.json({ error: 'TTS generation failed. Upstream provider returned an error.', code: 'tts_provider_error' }, { status: 502 });
      }

      if (user) {
        const vfResult = await deductVfFromBalance(db, user.uid, text.length, engine);
        if (!vfResult.success) {
          return Response.json({ error: 'Insufficient VF balance', vfCost: vfResult.vfCost, remainingVf: vfResult.remainingVf }, { status: 402 });
        }
        await recordTokenUsage(user.uid, text.length);
      }

      // Cache the job
      const cachedJob: CachedJob = {
        audioContent,
        contentType,
        status: 'completed',
        payload: body,
        requestId,
      };
      setCachedJob(jobId, cachedJob);

      return Response.json({
        ok: true,
        jobId,
        requestId,
        status: 'completed',
        result: {
          audioBase64: audioContent.toString('base64'),
          mediaType: contentType,
          headers: {
            'content-type': contentType,
            'x-vf-post-tts-conversion': 'none',
          },
        },
      });
    } catch (err: any) {
      console.error('[TTS Router] Synthesis job failed:', err);
      const cachedJob: CachedJob = {
        audioContent: Buffer.alloc(0),
        contentType: 'audio/wav',
        status: 'failed',
        error: err.message || String(err),
        payload: body,
        requestId,
      };
      setCachedJob(jobId, cachedJob);

      return Response.json({
        ok: false,
        jobId,
        requestId,
        status: 'failed',
        error: err.message || String(err),
      });
    }
  }

  // 4. POST /api/v2/tts/v2/jobs/:jobId/cancel
  const matchJobCancel = pathname.match(/^\/api\/v2\/tts\/v2\/jobs\/([^\/]+)\/cancel$/);
  if (matchJobCancel) {
    const jobId = matchJobCancel[1]!;
    const job = getCachedJob(jobId);
    if (job) {
      job.status = 'cancelled';
    }
    return Response.json({
      ok: true,
      jobId,
      status: 'cancelled',
    });
  }

  // 5. POST /api/v2/tts/studio/synthesize (proxy)
  if (pathname === '/api/v2/tts/studio/synthesize') {
    return forwardToBackend(request, '/api/v2/studio/tts/synthesize');
  }

  // 6. POST /api/v2/tts/studio/export/drive (proxy)
  if (pathname === '/api/v2/tts/studio/export/drive') {
    return forwardToBackend(request, '/api/v2/studio/tts/export/drive');
  }

  // 7. POST /api/v2/tts/novel/jobs (proxy)
  if (pathname === '/api/v2/tts/novel/jobs') {
    return forwardToBackend(request, '/api/v2/studio/tts/novel/jobs');
  }

  return Response.json({ error: "Not Found" }, { status: 404 });
}, { rateLimitType: 'tts', enforceTokenLimit: true });
