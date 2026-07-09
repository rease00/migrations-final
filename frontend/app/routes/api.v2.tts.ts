import { safeJsonParse } from "../../src/shared/utils/safeJson";
import {
  apiHandler,
  buildCorsHeaders,
} from "../../src/server/middleware/apiWrapper";
import { respond, respondError, ErrorCode } from "../../src/server/middleware/response";
import { createLogger } from "../../src/server/observability/logger";
import { recordTokenUsage } from "../../src/server/services/tokenUsage";
import { getTursoClient } from "@/shared/db/client";
import { concatWavs } from "../../src/server/services/audio-download";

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
import { getEdgeDB } from "../../src/server/d1/client";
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
import { checkAndIncrementUserRpm } from "../../src/server/d1/client";
import { SUBSCRIPTION_PLANS, ENGINE_VF_RATES, normalizePlanKey } from "../../src/shared/plans";
import { EFFECTIVE_CHUNK_TARGET_CHARS } from "../../src/shared/tts/ttsConstants";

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

async function getCachedJob(
  uid: string,
  jobId: string,
): Promise<CachedJob | undefined> {
  try {
    const cfEnv = await getCloudflareEnv();
    const d1 = cfEnv?.EDGE_DB ? (cfEnv.EDGE_DB as any) : null;
    if (!d1) {
      ttsLog.warn("d1_binding_unavailable", { context: "getCachedJob" });
      return undefined;
    }

    const row = await d1.prepare(
      `SELECT payload_json, audio_key FROM tts_job_cache WHERE job_id = ? AND expires_at > unixepoch()`
    ).bind(jobId).first() as { payload_json: string; audio_key: string | null } | null;
    if (!row) return undefined;

    const parsed = safeJsonParse<Record<string, any>>(row.payload_json, {});

    // SECURITY: Verify job ownership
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
    if (row.audio_key) {
      result.audioKey = row.audio_key;
      try {
        const r2 = (cfEnv as any)?.AUDIO_BUCKET;
        if (r2 && typeof r2.get === "function") {
          const r2Obj = await r2.get(row.audio_key);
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
    ttsLog.error("cache_d1_read_error", { error: err instanceof Error ? err.message : String(err) });
    return undefined;
  }
}

async function setCachedJob(jobId: string, data: CachedJob): Promise<void> {
  try {
    const cfEnv = await getCloudflareEnv();
    const d1 = cfEnv?.EDGE_DB ? (cfEnv.EDGE_DB as any) : null;
    if (!d1) {
      ttsLog.warn("d1_binding_unavailable", { context: "setCachedJob" });
      return;
    }
    const r2 = (cfEnv as any)?.AUDIO_BUCKET;

    // Store audio in R2 when audioContent is provided and non-empty
    let audioKey: string | null = null;
    if (data.audioContent && data.audioContent.length > 0 && r2 && typeof r2.put === "function") {
      audioKey = `audio/${data.uid}/sync/${jobId}.wav`;
      await r2.put(audioKey, data.audioContent, {
        httpMetadata: { contentType: data.contentType },
        customMetadata: { uid: data.uid, jobId },
      });
    }

    // Store metadata in D1 (not inline audio — D1 handles it via R2 key reference)
    const payloadJson = JSON.stringify({
      uid: data.uid,
      contentType: data.contentType,
      status: data.status,
      error: data.error,
      payload: data.payload,
      requestId: data.requestId,
    });
    const expiresAt = Math.floor(Date.now() / 1000) + 7 * 86400;

    await d1.prepare(
      `INSERT OR REPLACE INTO tts_job_cache (job_id, uid, status, audio_key, payload_json, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, unixepoch(), ?)`
    ).bind(jobId, data.uid, data.status, audioKey, payloadJson, expiresAt).run();
  } catch (err) {
    ttsLog.error("cache_d1_write_error", { error: err instanceof Error ? err.message : String(err) });
  }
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
      let kycVerified = false;
      try {
        const db = getTursoClient();
        const result = await db.execute({
          sql: "SELECT kyc_status FROM user_profiles WHERE uid = ? LIMIT 1",
          args: [uid],
        });
        kycVerified = (result.rows[0] as any)?.kyc_status === 'verified';
      } catch (e) {
        ttsLog.error("kyc_check_failed", { error: String(e) });
      }

      let resultBuf: ArrayBuffer = job.audioContent.buffer.slice(
        job.audioContent.byteOffset, 
        job.audioContent.byteOffset + job.audioContent.byteLength
      );
      
      if (!kycVerified) {
         try {
           const cfEnv = await getCloudflareEnv();
           const introObj = await (cfEnv as any)?.VF_WATERMARKS?.get('watermarks/branding/default.wav');
           if (introObj) {
             const introBuf = await introObj.arrayBuffer();
             resultBuf = concatWavs(introBuf, resultBuf);
           }
         } catch (err) {
           ttsLog.warn('watermark_prepend_failed', { error: err instanceof Error ? err.message : String(err) });
         }
      }

      const finalAudio = new Uint8Array(resultBuf);
      return new Response(finalAudio, {
        headers: {
          "Content-Type": job.contentType,
          "Content-Length": String(finalAudio.length),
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
      let kycVerified = false;
      try {
        const db = getTursoClient();
        const result = await db.execute({
          sql: "SELECT kyc_status FROM user_profiles WHERE uid = ? LIMIT 1",
          args: [uid],
        });
        kycVerified = (result.rows[0] as any)?.kyc_status === 'verified';
      } catch (e) {
        ttsLog.error("kyc_check_failed", { error: String(e) });
      }

      let resultBuf: ArrayBuffer = job.audioContent.buffer.slice(
        job.audioContent.byteOffset, 
        job.audioContent.byteOffset + job.audioContent.byteLength
      );
      
      if (!kycVerified) {
         try {
           const cfEnv = await getCloudflareEnv();
           const introObj = await (cfEnv as any)?.VF_WATERMARKS?.get('watermarks/branding/default.wav');
           if (introObj) {
             const introBuf = await introObj.arrayBuffer();
             resultBuf = concatWavs(introBuf, resultBuf);
           }
         } catch (err) {
           ttsLog.warn('watermark_prepend_failed', { error: err instanceof Error ? err.message : String(err) });
         }
      }

      const finalAudio = new Uint8Array(resultBuf);
      return new Response(finalAudio, {
        headers: {
          "Content-Type": job.contentType,
          "Content-Length": String(finalAudio.length),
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

      // Per-plan max chars enforcement — uses the plan's configured limit.
      // Longer scripts should use the studio queue system which splits text
      // with 500 char headroom and processes per-plan queue limits.
      const planKey = normalizePlanKey(user?.entitlements?.plan || 'free');
      const planConfig = SUBSCRIPTION_PLANS[planKey];
      const planMaxChars = planConfig?.maxCharsPerGen || 8000;
      if (text.length > planMaxChars) {
        return respondError(
          `Text exceeds your plan's limit of ${planMaxChars.toLocaleString()} chars for direct generation. Use queue mode for longer scripts.`,
          413,
          {
            code: "text_too_long",
            maxChars: planMaxChars,
            actualChars: text.length,
            planKey,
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
      // This prevents Starter users from requesting NOVA via the API even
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

        // ── Per-User RPM Enforcement (D1) ─────────────────────────────────
        // Hard 10 RPM limit per user. If consumed, wait for reset and apply next calls.
        if (user) {
          const rpmResult = await checkAndIncrementUserRpm(
            ctx.env as Record<string, unknown>,
            user.uid,
            10,   // 10 requests per minute
            60,   // 60-second window
          );
          if (!rpmResult?.allowed) {
            return respondError(
              "Rate limit exceeded. You can make up to 10 TTS requests per minute.",
              429,
              {
                code: "rate_limit_exceeded",
                limit: 10,
                remaining: 0,
                retryAfter: rpmResult?.retryAfter,
              },
              ErrorCode.RATE_LIMIT,
            );
          }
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

        // ── VF Balance Check (BEFORE synthesis) ──────────────────────────
        // Deduct VF BEFORE calling Vertex AI so we never pay for a
        // synthesis that the user can't afford. This is an atomic
        // read-modify-write inside a BEGIN IMMEDIATE transaction.
        let vfResult: Awaited<ReturnType<typeof deductVfFromBalance>> | null = null;
        if (user) {
          try {
            vfResult = await deductVfFromBalance(
              db,
              user.uid,
              text.length,
              engine,
            );
          } catch (vfErr: any) {
            ttsLog.error("vf_deduction_failed", { error: vfErr.message || String(vfErr) });
            return respondError("VF balance check failed. Please try again.", 502, {
              code: "vf_check_error",
            }, ErrorCode.INTERNAL_ERROR);
          }
          if (!vfResult.success) {
            return respondError("Insufficient VF balance", 402, {
              vfCost: vfResult.vfCost,
              remainingVf: vfResult.remainingVf,
            }, ErrorCode.PAYMENT_REQUIRED);
          }
        }

        for (let attempt = 0; attempt < Math.min(keys.length, 3); attempt++) {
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
          // VF was already deducted before synthesis — see the check above.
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
          engine === 'NOVA' ? 'gemini-3.1-flash-tts' :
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

    // 7. POST /api/v2/tts/v2/stream — SSE streaming TTS endpoint
    // Streams audio chunks via Server-Sent Events as they are synthesized.
    // Client receives progressive audio for live playback.
    if (pathname === "/api/v2/tts/v2/stream") {
      const body = await parseJsonBody(request, TtsJobCreateSchema);
      const text = body.text.trim();
      if (!text) return respondError("text is required.", 400, undefined, ErrorCode.VALIDATION_ERROR);

      const voice = body.voiceId || "Kore";
      const engine = body.engine || "VECTOR";
      const speed = body.voiceSettings?.speed ?? 1.0;
      const pitch = body.voiceSettings?.pitch ?? 0;

      // Plan max chars enforcement
      const planKey = normalizePlanKey(user?.entitlements?.plan || 'free');
      const planConfig = SUBSCRIPTION_PLANS[planKey];
      const planMaxChars = planConfig?.maxCharsPerGen || 8000;
      if (text.length > planMaxChars) {
        return respondError(
          `Text exceeds your plan's limit of ${planMaxChars.toLocaleString()} chars.`,
          413, { code: "text_too_long", maxChars: planMaxChars }, ErrorCode.CONTENT_TOO_LARGE,
        );
      }

      // Engine validation
      if (user?.entitlements) {
        const pk = normalizePlanKey(user.entitlements.plan);
        const pc = SUBSCRIPTION_PLANS[pk];
        if (pc) {
          const allowed = pc.allowedEngines as readonly string[];
          if (!allowed.includes(engine as any)) {
            return respondError(
              `Engine "${engine}" is not available on your plan.`,
              403, { code: "engine_not_in_plan", engine }, ErrorCode.ACCESS_DENIED,
            );
          }
        }
      }

      // RPM check
      if (user) {
        const rpmResult = await checkAndIncrementUserRpm(
          ctx.env as Record<string, unknown>, user.uid, 10, 60,
        );
        if (!rpmResult?.allowed) {
          return respondError("Rate limit exceeded. Max 10 TTS requests/minute.", 429, {
            code: "rate_limit_exceeded", retryAfter: rpmResult?.retryAfter,
          }, ErrorCode.RATE_LIMIT);
        }
      }

      // VF balance check
      if (user) {
        try {
          const vfResult = await deductVfFromBalance(db, user.uid, text.length, engine);
          if (!vfResult.success) {
            return respondError("Insufficient VF balance", 402, {
              vfCost: vfResult.vfCost, remainingVf: vfResult.remainingVf,
            }, ErrorCode.PAYMENT_REQUIRED);
          }
        } catch (vfErr: any) {
          return respondError("VF balance check failed.", 502, { code: "vf_check_error" }, ErrorCode.INTERNAL_ERROR);
        }
      }

      // ── SSE Streaming Response ─────────────────────────────────────────
      const encoder = new TextEncoder();
      const requestId = randomUUID();
      const jobId = randomUUID();
      const cf = (request as any).cf ?? {};
      const keys = createGcpKeyRing(ctx.env as any);
      const userRegion = resolveGcpRegion(cf.region, cf.country, cf.latitude, cf.longitude);

      const stream = new ReadableStream({
        async start(controller) {
          const sendEvent = (event: string, data: unknown) => {
            try {
              controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
            } catch (err) {
              // Ignore enqueue errors if client has disconnected
            }
          };

          try {
            if (!isCloudTtsConfigured()) {
              sendEvent("error", { code: "tts_provider_error", message: "TTS not configured" });
              controller.close();
              return;
            }

            // Check if text is short enough for single-chunk synthesis
            if (text.length <= EFFECTIVE_CHUNK_TARGET_CHARS) {
              // Single chunk — synthesize directly
              let audioContent = new Uint8Array(0);
              let success = false;

              for (let attempt = 0; attempt < Math.min(keys.length, 3); attempt++) {
                const key = selectBestKey(keys, userRegion);
                if (!key) break;
                try {
                  const result = await synthesize({
                    text, voice, language: "en-US", engine, speed, pitch,
                    requestId, outputFormat: "linear16" as any,
                  });
                  audioContent = result.audioContent;
                  recordKeySuccess(key);
                  success = true;
                  break;
                } catch (err: any) {
                  recordKeyFailure(key);
                  if (!isRpmQuotaError(err)) {
                    sendEvent("error", { code: "tts_provider_error", message: err.message });
                    controller.close();
                    return;
                  }
                }
              }

              if (!success) {
                sendEvent("error", { code: "tts_all_keys_exhausted", message: "All keys exhausted" });
                controller.close();
                return;
              }

              sendEvent("chunk", {
                index: 0, totalChunks: 1,
                audioBase64: encodeBase64(audioContent),
                contentType: "audio/pcm",
                textLength: text.length,
              });

              sendEvent("done", { jobId, requestId, totalChunks: 1, totalChars: text.length });
              controller.close();

              // Fire-and-forget: cache job, record usage, content registry
              if (user) {
                const cachedJob: CachedJob = {
                  uid: user.uid, audioContent, contentType: "audio/pcm",
                  status: "completed", payload: body, requestId,
                };
                Promise.all([
                  recordTokenUsage(user.uid, text.length),
                  setCachedJob(jobId, cachedJob),
                ]).catch(() => {});
              }
              return;
            }

            // ── Multi-Chunk: Split text, synthesize in parallel batches ──
            const { buildLongTextChunks } = await import("../../src/shared/audio/textChunker");
            const chunks = buildLongTextChunks({ engine: engine as any, text });
            const totalChunks = chunks.length;
            // NOTE: VF was pre-deducted based on raw text.length. The chunked
            // text may differ by <1% due to whitespace normalization. This is
            // acceptable — no adjustment needed for the difference.

            sendEvent("meta", { jobId, requestId, totalChunks, totalChars: text.length, engine });

            // Process in batches of MAX_PARALLEL_CHUNKS (4)
            const PARALLEL = 4;
            for (let batchStart = 0; batchStart < totalChunks; batchStart += PARALLEL) {
              if (request.signal.aborted) {
                ttsLog.info("stream_aborted", { jobId, requestId });
                break;
              }
              const batch = chunks.slice(batchStart, batchStart + PARALLEL);

              const results = await Promise.allSettled(
                batch.map(async (chunk: { text: string; charCount: number; wordCount: number }, batchIdx: number) => {
                  let lastErr: unknown = null;
                  for (let attempt = 0; attempt < Math.min(keys.length, 3); attempt++) {
                    const key = selectBestKey(keys, userRegion);
                    if (!key) break;
                    try {
                      const result = await synthesize({
                        text: chunk.text, voice, language: "en-US", engine, speed, pitch,
                        requestId: `${requestId}:c${batchStart + batchIdx}`,
                        outputFormat: "linear16" as any,
                      });
                      recordKeySuccess(key);
                      return { index: batchStart + batchIdx, audio: result.audioContent };
                    } catch (err: any) {
                      recordKeyFailure(key);
                      lastErr = err;
                      if (!isRpmQuotaError(err)) break;
                    }
                  }
                  throw lastErr || new Error("All keys exhausted for chunk");
                }),
              );

              for (const r of results) {
                if (r.status === "fulfilled") {
                  sendEvent("chunk", {
                    index: r.value.index,
                    totalChunks,
                    audioBase64: encodeBase64(r.value.audio),
                    contentType: "audio/pcm",
                  });
                } else {
                  sendEvent("chunk_error", {
                    index: batchStart + results.indexOf(r),
                    message: r.status === "rejected" ? String(r.reason) : "unknown",
                  });
                }
              }
            }

            sendEvent("done", { jobId, requestId, totalChunks, totalChars: text.length });

            // Record token usage
            if (user) {
              recordTokenUsage(user.uid, text.length).catch(() => {});
            }
          } catch (err: any) {
            sendEvent("error", { code: "stream_error", message: err.message || String(err) });
          } finally {
            try { controller.close(); } catch (_) {}
          }
        },
        cancel() {
          ttsLog.info("stream_cancelled_by_client", { jobId });
        }
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          "Connection": "keep-alive",
          "X-Accel-Buffering": "no",
          ...buildCorsHeaders(request),
        },
      });
    }

    return respondError("Not Found", 404, undefined, ErrorCode.NOT_FOUND);
  },
  { rateLimitType: "tts", enforceTokenLimit: true },
);
