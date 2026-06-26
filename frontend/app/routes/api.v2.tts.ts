import { safeJsonParse } from "../../src/shared/utils/safeJson";
import {
  apiHandler,
  buildCorsHeaders,
} from "../../src/server/middleware/apiWrapper";
import { respond, respondError, ErrorCode } from "../../src/server/middleware/response";
import { createLogger } from "../../src/server/observability/logger";
import { getTursoClient } from "@/shared/db/client";

const ttsLog = createLogger("api.tts");
import { execute } from "@/shared/db/queries";
import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import {
  TtsJobCreateSchema,
  parseJsonBody,
} from "../../src/server/validation/requestSchemas";
import {
  synthesize,
  isConfigured as isCloudTtsConfigured,
} from "../../src/services/cloudTtsService";
import { deductVfFromBalance } from "../../src/server/services/vf-service";
import { encodeBase64 } from "../../src/server/bytes";
import { getCloudflareEnv } from "../../src/server/cfEnv";
import { ttsJobCacheKey } from "../../src/shared/cacheKeys";
import {
  createGcpKeyRing,
  resolveGcpRegion,
  selectBestKey,
  recordKeySuccess,
  recordKeyFailure,
  isRpmQuotaError,
  logVertexAiMetrics,
  type GcpKeyState,
} from "../../src/server/vertex/regionRouter";
import { SUBSCRIPTION_PLANS, normalizePlanKey } from "../../src/shared/plans";

interface CachedJob {
  uid: string;
  /** R2 object key — set when audio is stored in R2 instead of inline in KV. */
  audioKey?: string;
  /** Inline audio content — only populated when reading from R2-backed cache. */
  audioContent?: Uint8Array;
  contentType: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  error?: string;
  payload?: any;
  requestId?: string;
}

const TTS_CACHE_KV_TTL = 604800; // 7 days

async function getCachedJob(
  uid: string,
  jobId: string,
): Promise<CachedJob | undefined> {
  try {
    const cfEnv = await getCloudflareEnv();
    const kv = cfEnv?.CACHE as any;
    if (!kv || typeof kv.get !== "function") {
      ttsLog.warn("kv_binding_unavailable", { context: "getCachedJob" });
      return undefined;
    }

    const cacheKey = ttsJobCacheKey(uid || "", jobId);
    const raw = await kv.get(cacheKey);
    if (!raw) return undefined;

    const parsed = safeJsonParse<Record<string, any>>(raw, {});

    // SECURITY: Verify job ownership. If the stored uid doesn't match the
    // requesting user, treat the job as not found.
    if (uid && parsed.uid && parsed.uid !== uid) {
      return undefined;
    }

    const result: CachedJob = {
      uid: parsed.uid || "",
      contentType: parsed.contentType,
      status: parsed.status,
      error: parsed.error,
      payload: parsed.payload,
      requestId: parsed.requestId,
    };

    // If audio is stored in R2, fetch it from there
    if (parsed.audioKey) {
      result.audioKey = parsed.audioKey;
      try {
        const r2 = (cfEnv as any)?.AUDIO_BUCKET;
        if (r2 && typeof r2.get === "function") {
          const r2Obj = await r2.get(parsed.audioKey);
          if (r2Obj) {
            result.audioContent = new Uint8Array(await r2Obj.arrayBuffer());
          }
        }
      } catch (r2Err) {
        ttsLog.error("cache_r2_read_error", { error: r2Err instanceof Error ? r2Err.message : String(r2Err) });
      }
    }

    return result;
  } catch (err) {
    ttsLog.error("cache_kv_read_error", { error: err instanceof Error ? err.message : String(err) });
    return undefined;
  }
}

async function setCachedJob(jobId: string, data: CachedJob): Promise<void> {
  try {
    const cfEnv = await getCloudflareEnv();
    const kv = cfEnv?.CACHE as any;
    if (!kv || typeof kv.put !== "function") {
      ttsLog.warn("kv_binding_unavailable", { context: "setCachedJob" });
      return;
    }
    const r2 = (cfEnv as any)?.AUDIO_BUCKET;

    // Store audio in R2 when audioContent is provided and non-empty
    let audioKey: string | undefined;
    if (data.audioContent && data.audioContent.length > 0 && r2 && typeof r2.put === "function") {
      audioKey = `audio/${data.uid}/sync/${jobId}.wav`;
      await r2.put(audioKey, data.audioContent, {
        httpMetadata: { contentType: data.contentType },
        customMetadata: { uid: data.uid, jobId },
      });
    }

    // KV stores only metadata — NOT inline base64 audio (KV 100KB limit)
    const value = JSON.stringify({
      uid: data.uid,
      audioKey,
      contentType: data.contentType,
      status: data.status,
      error: data.error,
      payload: data.payload,
      requestId: data.requestId,
    });

    const cacheKey = ttsJobCacheKey(data.uid || "", jobId);
    await kv.put(cacheKey, value, {
      expirationTtl: TTS_CACHE_KV_TTL,
    });
  } catch (err) {
    ttsLog.error("cache_kv_write_error", { error: err instanceof Error ? err.message : String(err) });
  }
}

async function recordTokenUsage(uid: string, charCount: number): Promise<void> {
  if (charCount <= 0) return;
  const monthKey = new Date().toISOString().slice(0, 7);
  const db = getTursoClient();
  await execute(
    db,
    `INSERT INTO monthly_tokens (uid, month, used) VALUES (?, ?, ?)
     ON CONFLICT(uid, month) DO UPDATE SET used = used + ?`,
    [uid, monthKey, charCount, charCount],
  );
}

// SECURITY: Headers that must NEVER be forwarded to the external backend
// because they would leak user session credentials, dev-auth tokens, or
// connection-targeting metadata.
const SENSITIVE_FORWARD_HEADERS: readonly string[] = [
  "host",
  "authorization",
  "cookie",
  "x-dev-uid",
  "x-dev-email",
  "x-dev-admin",
  "x-dev-role",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
  "cf-connecting-ip",
  "cf-ray",
  "cf-worker",
  "cf-cache-status",
];

async function forwardToBackend(
  request: Request,
  targetPathname: string,
  env?: Record<string, unknown>,
): Promise<Response> {
  const API_BASE = String(
    env?.VITE_API_BASE_URL ||
      "https://v-flow-ai-api.1wasim9851229685.workers.dev",
  );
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
  const serviceToken = String(
    env?.VF_SERVICE_TOKEN || env?.INTERNAL_SERVICE_TOKEN || "",
  );
  if (serviceToken) {
    headers.set("x-vf-service-token", serviceToken);
  }
  headers.set("x-vf-internal-proxy", "vflow-frontend");

  const response = await fetch(targetUrl, {
    method: request.method,
    headers,
    body:
      request.method !== "GET" && request.method !== "HEAD"
        ? await request.arrayBuffer()
        : null,
  });

  return new Response(response.body, {
    status: response.status,
    headers: response.headers,
  });
}

export const loader = apiHandler(
  async (request, user, _params, ctx) => {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // 0. WebSocket upgrade — GET /api/v2/tts/v2/ws
    // Realtime TTS progress via Durable Object. Forward the upgrade request
    // to the DO which manages WebSocket connections per userId.
    // NOTE: Requires auth — user must be logged in. Works because same-origin
    // WebSocket requests carry the session cookie.
    if (
      pathname === '/api/v2/tts/v2/ws' &&
      request.headers.get('Upgrade') === 'websocket'
    ) {
      const wsUserId = url.searchParams.get('userId');
      const jobId = url.searchParams.get('jobId');

      if (!wsUserId || !jobId) {
        return new Response('Missing userId or jobId', { status: 400 });
      }

      // Verify auth: the API handler already resolved `user`. Reject if
      // unauthenticated or if the requested userId doesn't match the session.
      if (!user) {
        return new Response('Unauthorized', { status: 401 });
      }
      if (user.uid !== wsUserId) {
        return new Response('Forbidden: userId does not match session', { status: 403 });
      }

      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const doNamespace: any = ctx.env.TTS_PROGRESS_DO;
        if (!doNamespace || typeof doNamespace.idFromString !== 'function') {
          return new Response('TTS progress service not available', { status: 503 });
        }

        // Deterministic DO ID based on userId — all jobs for this user
        // share the same DO instance for connection reuse.
        const doId = doNamespace.idFromString(wsUserId);
        const stub = doNamespace.get(doId);

        // Forward the entire request to the DO — it handles the WebSocket
        // upgrade and returns the 101 Switching Protocols response.
        return stub.fetch(request);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return new Response(`WebSocket upgrade failed: ${message}`, { status: 500 });
      }
    }

    // 1. GET /api/v2/tts/v2/jobs/:jobId/result/audio
    const matchResultAudio = pathname.match(
      /^\/api\/v2\/tts\/v2\/jobs\/([^\/]+)\/result\/audio$/,
    );
    if (matchResultAudio) {
      const jobId = matchResultAudio[1]!;
      const uid = user?.uid || "";
      const job = await getCachedJob(uid, jobId);
      if (!job || job.status !== "completed" || !job.audioContent) {
        return new Response("Audio not found or job not completed.", {
          status: 404,
          headers: { "Content-Type": "text/plain" },
        });
      }
      return new Response(new Uint8Array(job.audioContent), {
        headers: {
          "Content-Type": job.contentType,
          "Content-Length": String(job.audioContent.length),
        },
      });
    }

    // 2. GET /api/v2/tts/v2/jobs/:jobId/chunks/:chunkIndex/audio
    const matchChunkAudio = pathname.match(
      /^\/api\/v2\/tts\/v2\/jobs\/([^\/]+)\/chunks\/([^\/]+)\/audio$/,
    );
    if (matchChunkAudio) {
      const jobId = matchChunkAudio[1]!;
      const uid = user?.uid || "";
      const job = await getCachedJob(uid, jobId);
      if (!job || job.status !== "completed" || !job.audioContent) {
        return new Response("Chunk not found or job not completed.", {
          status: 404,
          headers: { "Content-Type": "text/plain" },
        });
      }
      return new Response(new Uint8Array(job.audioContent), {
        headers: {
          "Content-Type": job.contentType,
          "Content-Length": String(job.audioContent.length),
        },
      });
    }

    // 3. GET /api/v2/tts/v2/jobs/:jobId
    const matchJobStatus = pathname.match(
      /^\/api\/v2\/tts\/v2\/jobs\/([^\/]+)$/,
    );
    if (matchJobStatus) {
      const jobId = matchJobStatus[1]!;
      const uid = user?.uid || "";
      const job = await getCachedJob(uid, jobId);
      if (!job) {
        return respondError("Job not found.", 404, undefined, ErrorCode.NOT_FOUND);
      }

      if (job.status === "failed") {
        return respondError(job.error || "Job failed", 422, {
          jobId,
          status: "failed",
        }, ErrorCode.TTS_PROVIDER_ERROR);
      }

      return respond({
        jobId,
        requestId: job.requestId,
        status: job.status,
        ai_generated: true,
        content_id: job.payload?.contentId || '',
        model: job.payload?.modelVersion || '',
        disclosure: 'This audio is AI-generated synthetic speech produced by V-Flow AI',
        result: {
          audioBase64: job.audioContent ? encodeBase64(job.audioContent) : "",
          mediaType: job.contentType,
          headers: {
            "content-type": job.contentType,
          },
        },
      });
    }

    return respondError("Not Found", 404, undefined, ErrorCode.NOT_FOUND);
  },
  { rateLimitType: "tts", enforceTokenLimit: true },
);

export const action = apiHandler(
  async (request, user, _params, ctx) => {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = request.method;

    if (method !== "POST") {
      return respondError("Method Not Allowed", 405, undefined, ErrorCode.VALIDATION_ERROR);
    }

    const db = getTursoClient();

    // 1. POST /api/v2/tts/v2/sessions
    if (pathname === "/api/v2/tts/v2/sessions") {
      const sessionKey = "mock-session-" + randomUUID();
      return respond({
        sessionKey,
        expiresAtMs: Date.now() + 3600_000,
        ttlSeconds: 3600,
        ai_generated: true,
        content_id: randomUUID(),
        model: 'gemini-2.5-flash-tts',
        disclosure: 'This audio is AI-generated synthetic speech produced by V-Flow AI',
      });
    }

    // 2. POST /api/v2/tts/v2/sessions/:sessionKey/cancel
    const matchSessionCancel = pathname.match(
      /^\/api\/v2\/tts\/v2\/sessions\/([^\/]+)\/cancel$/,
    );
    if (matchSessionCancel) {
      const sessionKey = matchSessionCancel[1];
      return respond({
        sessionKey,
        cancelledCount: 1,
      });
    }

    // 3. POST /api/v2/tts/v2/jobs
    if (pathname === "/api/v2/tts/v2/jobs") {
      const body = await parseJsonBody(request, TtsJobCreateSchema);
      const text = body.text.trim();
      if (!text) return respondError("text is required.", 400, undefined, ErrorCode.VALIDATION_ERROR);

      // Defensive length cap: 50,000 chars per single TTS request (matches
      // studio long-text cap). The GCP safety filter still runs on the model
      // side, but rejecting over-long input here saves a Vertex round-trip
      // on abuse. Long-form content must be split client-side.
      if (text.length > 50_000) {
        return respondError(
          "text exceeds 50,000 character limit. Please split into smaller chunks.",
          413,
          {
            code: "text_too_long",
            maxChars: 50_000,
            actualChars: text.length,
          },
          ErrorCode.CONTENT_TOO_LARGE,
        );
      }

      const voice = body.voiceId || "Kore";
      const language = "en-US";
      const engine = body.engine || "VECTOR";
      const speed = body.voiceSettings?.speed ?? 1.0;
      const pitch = body.voiceSettings?.pitch ?? 0;
      const requestId = randomUUID();

      // ── Plan Engine Validation ───────────────────────────────────────────
      // Verify the requested engine is allowed on the user's subscription plan.
      // This prevents Starter users from requesting PRIME_V2 via the API even
      // if the client-side check is bypassed.
      if (user?.entitlements) {
        const planKey = normalizePlanKey(user.entitlements.plan);
        const planConfig = SUBSCRIPTION_PLANS[planKey];
        if (planConfig) {
          const allowed = planConfig.allowedEngines as readonly string[];
          if (!allowed.includes(engine as any)) {
            return respondError(
              `Engine "${engine}" is not available on your current plan. Upgrade to access ${engine}.`,
              403,
              { code: "engine_not_in_plan", engine, allowedEngines: [...allowed] },
              ErrorCode.ACCESS_DENIED,
            );
          }
        }
      }

      const jobId = randomUUID();

      try {
        if (!isCloudTtsConfigured()) {
          return respondError("Cloud TTS service is not configured.", 503, {
            code: "tts_provider_error",
          }, ErrorCode.TTS_PROVIDER_ERROR);
        }

        // ── Vertex AI Multi-Region Load Balancer ─────────────────────────
        const cf = (request as any).cf ?? {};
        const keys = createGcpKeyRing(ctx.env as any);
        const userRegion = resolveGcpRegion(
          cf.region,
          cf.country,
          cf.latitude,
          cf.longitude,
        );
        let audioContent: Uint8Array = new Uint8Array(0);
        let contentType: string = '';
        let synthesizeSuccess = false;

        for (let attempt = 0; attempt < keys.length; attempt++) {
          const key = selectBestKey(keys, userRegion);
          if (!key) break;
          const attemptStart = Date.now();
          try {
            const result = await synthesize({
              text,
              voice,
              language,
              engine,
              speed,
              pitch,
              requestId,
              outputFormat: "wav",
            });
            audioContent = result.audioContent;
            contentType = result.contentType;
            recordKeySuccess(key);
            logVertexAiMetrics({
              keyNumber: key.number,
              preferredRegion: userRegion,
              actualRegion: key.region,
              latencyMs: Date.now() - attemptStart,
              success: true,
              rpmQuotaHit: false,
              retryAttempt: attempt,
            });
            synthesizeSuccess = true;
            break;
          } catch (vertexErr: any) {
            recordKeyFailure(key);
            // GCP NATIVE SAFETY FILTER: policy blocks are non-retriable
            if (
              vertexErr?.name === "VertexPolicyBlockError" ||
              vertexErr?.code === "policy_blocked" ||
              /policy|safety|blocked|finishReason.*SAFETY/i.test(
                String(vertexErr?.message || ""),
              )
            ) {
              logVertexAiMetrics({
                keyNumber: key.number,
                preferredRegion: userRegion,
                actualRegion: key.region,
                latencyMs: Date.now() - attemptStart,
                success: false,
                rpmQuotaHit: false,
                retryAttempt: attempt,
              });
              ttsLog.warn("gcp_policy_block", { finishReason: vertexErr?.finishReason, message: vertexErr?.message });
              return respondError(vertexErr?.message || "policy_blocked", 422, {
                jobId,
                requestId,
                status: "failed",
                code: "policy_blocked",
                finishReason: vertexErr?.finishReason || "SAFETY",
                warning:
                  "Google's safety filter blocked this content. Please revise and try again.",
              }, ErrorCode.TTS_PROVIDER_ERROR);
            }
            logVertexAiMetrics({
              keyNumber: key.number,
              preferredRegion: userRegion,
              actualRegion: key.region,
              latencyMs: Date.now() - attemptStart,
              success: false,
              rpmQuotaHit: isRpmQuotaError(vertexErr),
              retryAttempt: attempt,
            });
            // Only retry on RPM/quota errors — throw everything else
            if (!isRpmQuotaError(vertexErr)) {
              // Track Vertex failover via Analytics Engine
              try {
                const analytics = (ctx.env as any)?.ANALYTICS;
                if (analytics?.writeDataPoint) {
                  analytics.writeDataPoint({
                    blobs: [key.region, vertexErr?.message || String(vertexErr)],
                    doubles: [],
                    indexes: ['vertex_failover'],
                  });
                }
              } catch (_) {}
              ttsLog.error("vertex_tts_non_retriable", { error: vertexErr.message || String(vertexErr) });
              return respondError(
                "TTS generation failed. Upstream provider returned an error.",
                502,
                { code: "tts_provider_error" },
                ErrorCode.TTS_PROVIDER_ERROR,
              );
            }
            // Track Vertex failover on RPM quota (region/project switch)
            try {
              const analytics = (ctx.env as any)?.ANALYTICS;
              if (analytics?.writeDataPoint) {
                analytics.writeDataPoint({
                  blobs: [key.region, 'rpm_quota'],
                  doubles: [],
                  indexes: ['vertex_failover'],
                });
              }
            } catch (_) {}
            ttsLog.warn("vertex_tts_rpm_quota", { attempt, error: vertexErr.message });
          }
        }

        if (!synthesizeSuccess) {
          return respondError(
            "TTS generation failed. All keys exhausted.",
            502,
            { code: "tts_all_keys_exhausted" },
            ErrorCode.TTS_PROVIDER_ERROR,
          );
        }

        if (user) {
          const vfResult = await deductVfFromBalance(
            db,
            user.uid,
            text.length,
            engine,
          );
          if (!vfResult.success) {
            return respondError("Insufficient VF balance", 402, {
              vfCost: vfResult.vfCost,
              remainingVf: vfResult.remainingVf,
            }, ErrorCode.PAYMENT_REQUIRED);
          }
          // Parallelize independent post-TTS operations
          const cachedJob: CachedJob = {
            uid: user.uid,
            audioContent,
            contentType,
            status: "completed",
            payload: body,
            requestId,
          };
          await Promise.all([
            recordTokenUsage(user.uid, text.length),
            setCachedJob(jobId, cachedJob),
          ]);
        } else {
          // Cache the job even when user is not authenticated
          const cachedJob: CachedJob = {
            uid: "",
            audioContent,
            contentType,
            status: "completed",
            payload: body,
            requestId,
          };
          await setCachedJob(jobId, cachedJob);
        }

        const contentId = randomUUID();
        const modelVersion =
          engine === 'VECTOR' ? 'gemini-2.5-flash-tts' :
          engine === 'PRIME_V2' ? 'gemini-3.1-flash-tts' :
          engine === 'PRIME' ? 'gemini-2.5-pro-tts' :
          'gemini-2.5-flash-tts';

        // Record in synthetic content registry (EU AI Act Art. 50 traceability)
        try {
          const crypto = await import('node:crypto');
          const textHash = crypto.createHash('sha256').update(text).digest('hex');
          await execute(
            db,
            `INSERT INTO content_registry (id, uid, engine, model_version, input_text_hash, voice_id, audio_r2_key, source, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'tts', ?)
             ON CONFLICT(id) DO NOTHING`,
            [contentId, user?.uid || '', engine, modelVersion, textHash, voice, `audio/${user?.uid || 'anon'}/sync/${jobId}.wav`, Date.now()],
          );
        } catch (_) {
          // Non-blocking — registry insert must never fail the TTS response
        }

        return respond({
          jobId,
          requestId,
          status: "completed",
          ai_generated: true,
          content_id: contentId,
          model: modelVersion,
          disclosure: 'This audio is AI-generated synthetic speech produced by V-Flow AI',
          result: {
            audioBase64: encodeBase64(audioContent),
            mediaType: contentType,
            headers: {
              "content-type": contentType,
              "x-vf-post-tts-conversion": "none",
            },
          },
        });
      } catch (err: any) {
        ttsLog.error("synthesis_job_failed", { error: err instanceof Error ? err.message : String(err) });
        const cachedJob: CachedJob = {
          uid: user?.uid || "",
          audioContent: Buffer.alloc(0),
          contentType: "audio/wav",
          status: "failed",
          error: err.message || String(err),
          payload: body,
          requestId,
        };
        await setCachedJob(jobId, cachedJob);

        return respondError(err.message || String(err), 422, {
          jobId,
          requestId,
          status: "failed",
        }, ErrorCode.TTS_PROVIDER_ERROR);
      }
    }

    // 4. POST /api/v2/tts/v2/jobs/:jobId/cancel
    const matchJobCancel = pathname.match(
      /^\/api\/v2\/tts\/v2\/jobs\/([^\/]+)\/cancel$/,
    );
    if (matchJobCancel) {
      const jobId = matchJobCancel[1]!;
      const uid = user?.uid || "";
      const job = await getCachedJob(uid, jobId);
      if (!job) {
        return respondError("Job not found.", 404, undefined, ErrorCode.NOT_FOUND);
      }
      job.status = "cancelled";
      await setCachedJob(jobId, job);
      return respond({
        jobId,
        status: "cancelled",
        ai_generated: true,
        content_id: randomUUID(),
        model: 'gemini-2.5-flash-tts',
        disclosure: 'This audio is AI-generated synthetic speech produced by V-Flow AI',
      });
    }

    // 5. POST /api/v2/tts/studio/synthesize (proxy)
    if (pathname === "/api/v2/tts/studio/synthesize") {
      return forwardToBackend(
        request,
        "/api/v2/studio/tts/synthesize",
        ctx.env as Record<string, unknown>,
      );
    }

    // 6. POST /api/v2/tts/studio/export/drive (proxy)
    if (pathname === "/api/v2/tts/studio/export/drive") {
      return forwardToBackend(
        request,
        "/api/v2/studio/tts/export/drive",
        ctx.env as Record<string, unknown>,
      );
    }

    return respondError("Not Found", 404, undefined, ErrorCode.NOT_FOUND);
  },
  { rateLimitType: "tts", enforceTokenLimit: true },
);
