import { safeJsonParse } from "../../src/shared/utils/safeJson";
import { apiHandler, buildCorsHeaders } from "../../src/server/middleware/apiWrapper";
import { db } from "../../src/server/db/drizzleClient";
import { monthlyTokens } from "../../src/server/db/schema";
import { sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import { synthesize, isConfigured as isCloudTtsConfigured } from "../../src/services/cloudTtsService";
import { deductVfFromBalance } from "../../src/server/services/vf-service";
import { encodeBase64 } from "../../src/server/bytes";
import { getCloudflareEnv } from "../../src/server/cfEnv";

interface CachedJob {
  uid: string;
  audioContent: Uint8Array;
  contentType: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  error?: string;
  payload?: any;
  requestId?: string;
}

const TTS_CACHE_KV_TTL = 604800; // 7 days

async function getCachedJob(key: string, uid?: string): Promise<CachedJob | undefined> {
  try {
    const cfEnv = await getCloudflareEnv();
    const kv = cfEnv?.CACHE as any;
    if (!kv || typeof kv.get !== 'function') {
      console.error('[TTS Cache] KV binding not available');
      return undefined;
    }

    const raw = await kv.get(`tts-cache:${key}`);
    if (!raw) return undefined;

    const parsed = safeJsonParse<Record<string, any>>(raw, {});

    // SECURITY: Verify job ownership. If the stored uid doesn't match the
    // requesting user, treat the job as not found.
    if (uid && parsed.uid && parsed.uid !== uid) {
      return undefined;
    }

    return {
      uid: parsed.uid || '',
      audioContent: Buffer.from(parsed.audioContentBase64, 'base64'),
      contentType: parsed.contentType,
      status: parsed.status,
      error: parsed.error,
      payload: parsed.payload,
      requestId: parsed.requestId,
    };
  } catch (err) {
    console.error('[TTS Cache] Error reading from KV:', err);
    return undefined;
  }
}

async function setCachedJob(key: string, data: CachedJob): Promise<void> {
  try {
    const cfEnv = await getCloudflareEnv();
    const kv = cfEnv?.CACHE as any;
    if (!kv || typeof kv.put !== 'function') {
      console.error('[TTS Cache] KV binding not available');
      return;
    }

    const value = JSON.stringify({
      uid: data.uid,
      audioContentBase64: encodeBase64(data.audioContent),
      contentType: data.contentType,
      status: data.status,
      error: data.error,
      payload: data.payload,
      requestId: data.requestId,
    });

    await kv.put(`tts-cache:${key}`, value, { expirationTtl: TTS_CACHE_KV_TTL });
  } catch (err) {
    console.error('[TTS Cache] Error writing to KV:', err);
  }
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

// SECURITY: Headers that must NEVER be forwarded to the external backend
// because they would leak user session credentials, dev-auth tokens, or
// connection-targeting metadata.
const SENSITIVE_FORWARD_HEADERS: readonly string[] = [
  'host',
  'authorization',
  'cookie',
  'x-dev-uid',
  'x-dev-email',
  'x-dev-admin',
  'x-dev-role',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-real-ip',
  'cf-connecting-ip',
  'cf-ray',
  'cf-worker',
  'cf-cache-status',
];

async function forwardToBackend(request: Request, targetPathname: string): Promise<Response> {
  const API_BASE = process.env.VITE_API_BASE_URL || 'https://v-flow-ai-api.1wasim9851229685.workers.dev';
  const url = new URL(request.url);
  const targetUrl = `${API_BASE}${targetPathname}${url.search}`;

  // SECURITY: Build a safe header set by copying ONLY non-sensitive headers
  // and stripping all auth/cookie/dev-* metadata. This prevents leaking user
  // session tokens to the external backend.
  const headers = new Headers();
  for (const [name, value] of request.headers.entries()) {
    if (SENSITIVE_FORWARD_HEADERS.includes(name.toLowerCase())) continue;
    headers.set(name, value);
  }
  // Add a service-to-service identity header so the backend can identify
  // internal proxy traffic without needing user credentials.
  const serviceToken = process.env.VF_SERVICE_TOKEN || process.env.INTERNAL_SERVICE_TOKEN;
  if (serviceToken) {
    headers.set('x-vf-service-token', serviceToken);
  }
  headers.set('x-vf-internal-proxy', 'vflow-frontend');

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
    const job = await getCachedJob(jobId, user?.uid);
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
    const job = await getCachedJob(jobId, user?.uid);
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
    const job = await getCachedJob(jobId, user?.uid);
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
        audioBase64: encodeBase64(job.audioContent),
        mediaType: job.contentType,
        headers: {
          'content-type': job.contentType,
        },
      },
    });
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

    // Defensive length cap: 50,000 chars per single TTS request (matches
    // studio long-text cap). The GCP safety filter still runs on the model
    // side, but rejecting over-long input here saves a Vertex round-trip
    // on abuse. Long-form content must be split client-side.
    if (text.length > 50_000) {
      return Response.json({
        error: 'text exceeds 50,000 character limit. Please split into smaller chunks.',
        code: 'text_too_long',
        maxChars: 50_000,
        actualChars: text.length,
      }, { status: 413, headers: { ...buildCorsHeaders(request) } });
    }

    const voice = String(body.voice || 'Kore').trim();
    const language = String(body.language || 'en-US').trim();
    const engine = (body.engine === 'PRIME_V2' || body.engine === 'PRIME' || body.engine === 'VECTOR') ? body.engine : 'VECTOR';
    const speed = Number(body.speed || 1.0);
    const pitch = Number(body.pitch || 0);
    const requestId = String(body.request_id || body.requestId || randomUUID()).trim();

    const jobId = randomUUID();

    try {
      if (!isCloudTtsConfigured()) {
        return Response.json({ error: 'Cloud TTS service is not configured.', code: 'tts_provider_error' }, { status: 503 });
      }

      let audioContent: Uint8Array;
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
        // GCP NATIVE SAFETY FILTER: if synthesize() propagated a VertexPolicyBlockError,
        // surface a 422 with code=policy_blocked so the UI can show
        // "Google flagged this content" instead of a generic 502.
        if (
          vertexErr?.name === 'VertexPolicyBlockError' ||
          vertexErr?.code === 'policy_blocked' ||
          /policy|safety|blocked|finishReason.*SAFETY/i.test(String(vertexErr?.message || ''))
        ) {
          console.warn('[TTS Router] GCP policy block:', vertexErr?.finishReason || vertexErr?.message);
          return Response.json({
            ok: false,
            jobId,
            requestId,
            status: 'failed',
            code: 'policy_blocked',
            finishReason: vertexErr?.finishReason || 'SAFETY',
            warning: "Google's safety filter blocked this content. Please revise and try again.",
            error: vertexErr?.message || 'policy_blocked',
          }, { status: 422, headers: { ...buildCorsHeaders(request) } });
        }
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
        uid: user?.uid || '',
        audioContent,
        contentType,
        status: 'completed',
        payload: body,
        requestId,
      };
      await setCachedJob(jobId, cachedJob);

      return Response.json({
        ok: true,
        jobId,
        requestId,
        status: 'completed',
        result: {
          audioBase64: encodeBase64(audioContent),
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
        uid: user?.uid || '',
        audioContent: Buffer.alloc(0),
        contentType: 'audio/wav',
        status: 'failed',
        error: err.message || String(err),
        payload: body,
        requestId,
      };
      await setCachedJob(jobId, cachedJob);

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
    const job = await getCachedJob(jobId, user?.uid);
    if (!job) {
      return Response.json({ error: 'Job not found.' }, { status: 404 });
    }
    job.status = 'cancelled';
    await setCachedJob(jobId, job);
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

  return Response.json({ error: "Not Found" }, { status: 404 });
}, { rateLimitType: 'tts', enforceTokenLimit: true });
