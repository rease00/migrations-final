import { type LoaderFunctionArgs, type ActionFunctionArgs } from "react-router";
import { z } from "zod";
import {
  VoiceCloneJobSchema,
  VoiceCloneConsentSchema,
  VoiceCloneArtifactQuerySchema,
  VoiceCloneArtifactActionSchema,
  RequestValidationError,
  parseJsonBody,
  parseSearchParams,
} from "../../src/server/validation/requestSchemas";
import { safeJsonParse } from "../../src/shared/utils/safeJson";
import { apiHandler } from "../../src/server/middleware/apiWrapper";
import {
  respond,
  respondError,
  respondCreated,
} from "../../src/server/middleware/response";
import { createLogger } from "../../src/server/observability/logger";
import { createHash } from "node:crypto";
import { writeR2Object, getR2SignedObjectUrl } from "../../src/lib/r2";

const vcLog = createLogger("api.voice-clone");
import { getTursoClient } from "@/shared/db/client";
import { isFeatureEnabled } from "@/shared/config/featureFlags";
import {
  recordConsent,
  hasActiveConsent,
  withdrawConsent,
} from "../../src/server/voiceClone/consentService";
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

const asString = (v: unknown): string => String(v ?? "").trim();
const toIsoNow = (): string => new Date().toISOString();

const buildHashId = (prefix: string, ...parts: string[]): string =>
  `${prefix}_${createHash("sha256").update(parts.join("::")).digest("hex").slice(0, 24)}`;

const toJobStatusResponse = (record: any) => {
  return {
    jobId: record.id,
    requestId: record.requestId || record.payload?.requestId || "",
    kind: "voice_clone",
    status: record.status || "queued",
    createdAtMs: record.createdAt ? Date.parse(record.createdAt) : Date.now(),
    updatedAtMs: record.updatedAt ? Date.parse(record.updatedAt) : Date.now(),
    lastUpdated: record.updatedAt || record.createdAt || "",
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    progress: record.progress || {
      percent: 0,
      stage: "Queued",
      detail: "Job accepted",
    },
    result: record.result,
    error: record.error,
    ai_generated: true,
  };
};

const readJobRecord = async (jobId: string) => {
  const db = getTursoClient();
  const result = await db.execute({
    sql: "SELECT id, owner_uid, payload_json, created_at, updated_at FROM voice_clone_jobs WHERE id = ? LIMIT 1",
    args: [jobId],
  });
  const row = result.rows[0] as
    | {
        id?: string;
        owner_uid?: string;
        payload_json?: string;
        created_at?: string;
        updated_at?: string;
      }
    | undefined;

  if (!row) return null;
  const payload = safeJsonParse(row.payload_json, {});
  return {
    id: row.id,
    ownerUid: row.owner_uid,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...payload,
  };
};

const writeJobRecord = async (record: any) => {
  const id = asString(record.id);
  const uid = asString(record.ownerUid);
  const createdAt = asString(record.createdAt);
  const updatedAt = asString(record.updatedAt);

  const payload = { ...record };

  const db = getTursoClient();
  await db.execute({
    sql: `INSERT INTO voice_clone_jobs (id, owner_uid, payload_json, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET owner_uid = ?, payload_json = ?, updated_at = ?`,
    args: [
      id,
      uid,
      JSON.stringify(payload),
      createdAt,
      updatedAt,
      uid,
      JSON.stringify(payload),
      updatedAt,
    ],
  });
};

const VOICE_CLONING_ENABLED_KEY = "voice_cloning_enabled";

export const loader = apiHandler(
  async (request, user) => {
    if (!user) return respondError("Unauthorized", 401);
    const url = new URL(request.url);
    const path = url.pathname
      .replace(/^\/api\/v2\/voice-clone\/?/, "")
      .split("/")
      .filter(Boolean);

    if (
      path.length === 0 ||
      (path.length === 1 && (path[0] === "provider" || path[0] === "status"))
    ) {
      const db = getTursoClient();
      const enabled = await isFeatureEnabled(db, VOICE_CLONING_ENABLED_KEY);
      return respond({
        configured: true,
        ready: enabled,
        provider: "onetime-runtime",
        activeProvider: "onetime-runtime",
        voiceCloneEnabled: enabled,
      });
    }

    // ── GET /consent/status — check if user has active consent ──
    if (path.length === 2 && path[0] === "consent" && path[1] === "status") {
      const hasConsent = await hasActiveConsent(user.uid);
      return respond({ hasConsent });
    }

    // list all voice clone jobs for the authenticated user
    if (path.length === 1 && path[0] === "jobs") {
      const db = getTursoClient();
      const result = await db.execute({
        sql: "SELECT id, owner_uid, payload_json, created_at, updated_at FROM voice_clone_jobs WHERE owner_uid = ? ORDER BY created_at DESC LIMIT 100",
        args: [user.uid],
      });
      const rows = result.rows as unknown as Array<{
        id: string;
        owner_uid: string;
        payload_json: string;
        created_at: string;
        updated_at: string;
      }>;

      const jobs = rows.map((row) => {
        const payload = safeJsonParse(row.payload_json, {});
        return toJobStatusResponse({
          id: row.id,
          ownerUid: row.owner_uid,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          ...payload,
        });
      });
      return respond({ jobs });
    }

    if (path.length === 2 && path[0] === "jobs") {
      const jobId = path[1]!;
      const record = await readJobRecord(jobId);
      if (!record || record.ownerUid !== user.uid) {
        return respondError("Job not found.", 404);
      }
      return respond(toJobStatusResponse(record));
    }

    // ── GET /artifacts — list voice clone artifacts (voice_clone_jobs as artifacts) ──
    if (path.length === 1 && path[0] === "artifacts") {
      const query = parseSearchParams(url.searchParams, VoiceCloneArtifactQuerySchema);
      const db = getTursoClient();
      let sql = "SELECT id, owner_uid, payload_json, created_at, updated_at FROM voice_clone_jobs WHERE owner_uid = ?";
      const args: unknown[] = [user.uid];
      if (query.status) {
        sql += " AND status = ?";
        args.push(query.status);
      }
      sql += " ORDER BY created_at DESC LIMIT ? OFFSET ?";
      args.push(query.limit, query.offset);
      const result = await db.execute(sql, args as [string, string, string, string, number, number]);
      const rows = result.rows as unknown as Array<{
        id: string; owner_uid: string; payload_json: string;
        created_at: string; updated_at: string;
      }>;
      const artifacts = rows.map((row) => {
        const payload = safeJsonParse(row.payload_json, {});
        return toJobStatusResponse({
          id: row.id, ownerUid: row.owner_uid,
          createdAt: row.created_at, updatedAt: row.updated_at,
          ...payload,
        });
      });
      return respond({ artifacts });
    }

    return respondError("Voice clone route not found.", 404);
  },
  { rateLimitType: "voiceClone", maxBodyBytes: 15 * 1024 * 1024 },
);

export const action = apiHandler(
  async (request, user, _params, ctx) => {
    if (!user) return respondError("Unauthorized", 401);
    const url = new URL(request.url);
    const path = url.pathname
      .replace(/^\/api\/v2\/voice-clone\/?/, "")
      .split("/")
      .filter(Boolean);

    // ── Vertex AI Multi-Region Load Balancer (for downstream VC synthesis) ──
    const cf = (request as any).cf ?? {};
    const keys = createGcpKeyRing(ctx.env as any);
    const userRegion = resolveGcpRegion(
      cf.region,
      cf.country,
      cf.latitude,
      cf.longitude,
    );
    const preferredKey = selectBestKey(keys, userRegion);

    // ── POST /consent/record — record server-side consent audit trail ──
    if (
      request.method === "POST" &&
      path.length === 2 &&
      path[0] === "consent" &&
      path[1] === "record"
    ) {
      const body = await parseJsonBody(request, VoiceCloneConsentSchema);
      const ipAddress =
        request.headers.get("cf-connecting-ip") ||
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        "unknown";
      const userAgent = request.headers.get("user-agent") || "unknown";

      const consentId = await recordConsent(
        user.uid,
        body.audioContentType,
        body.audioSampleHash,
        ipAddress,
        userAgent,
        "api", // method: recorded via consent/record endpoint
      );
      return respond({ consentId, hasConsent: true });
    }

    // ── POST /consent/withdraw — withdraw consent and cascade-delete R2 artifacts ──
    if (
      request.method === "POST" &&
      path.length === 2 &&
      path[0] === "consent" &&
      path[1] === "withdraw"
    ) {
      await withdrawConsent(user.uid, "api");
      return respond({ withdrawn: true });
    }

    if (
      request.method === "DELETE" &&
      path.length === 2 &&
      path[0] === "jobs"
    ) {
      const jobId = path[1]!;
      const record = await readJobRecord(jobId);
      if (!record || record.ownerUid !== user.uid) {
        return respondError("Job not found.", 404);
      }
      const db = getTursoClient();
      await db.execute({
        sql: "DELETE FROM voice_clone_jobs WHERE id = ?",
        args: [jobId],
      });
      return respond({});
    }

    if (request.method === "POST" && path.length === 1 && path[0] === "jobs") {
      // 🔒 Feature flag gate: check if voice cloning is enabled
      const flagDb = getTursoClient();
      const voiceCloneEnabled = await isFeatureEnabled(
        flagDb,
        VOICE_CLONING_ENABLED_KEY,
      );
      if (!voiceCloneEnabled) {
        return respondError(
          "Voice cloning is currently disabled by the administrator.",
          403,
        );
      }

      // 🔒 VC balance check: verify user has credits before accepting job
      try {
        const balanceResult = await flagDb.execute({
          sql: "SELECT payload_json FROM account_entitlements WHERE uid = ? LIMIT 1",
          args: [user.uid],
        });
        const balanceRow = balanceResult.rows[0] as { payload_json?: string } | undefined;
        let vcBalance = 0;
        if (balanceRow?.payload_json) {
          const entitlements = safeJsonParse<Record<string, unknown>>(String(balanceRow.payload_json), {});
          vcBalance =
            Number(entitlements.vcSpendableBalance ?? 0) ||
            Number(entitlements.vcFreeBalance ?? 0) +
              Number(entitlements.vcGrantedBalance ?? 0) +
              Number(entitlements.vcPaidBalance ?? 0);
        }
        if (vcBalance <= 0) {
          return respondError(
            "Insufficient voice clone credits. Please top up from Account Settings.",
            403,
          );
        }
      } catch (e) {
        vcLog.error("balance_check_error", { error: String(e) });
        return respondError(
          "Unable to verify account balance. Please try again later.",
          503,
        );
      }

      // 🔒 Use Zod schema for validation via centralized parseJsonBody
      let rawBody: Record<string, unknown>;
      try {
        rawBody = await request.json();
      } catch {
        return respondError("Invalid JSON body.", 400);
      }
      const parsedResult = VoiceCloneJobSchema.safeParse(rawBody);
      if (!parsedResult.success) {
        return new RequestValidationError(
          "Invalid request body.",
          parsedResult.error.issues,
        ).toResponse();
      }
      const parsedBody = parsedResult.data;

      const requestId = String(parsedBody.requestId || `req_${Date.now()}`);
      const jobId = `vc_${buildHashId("job", user.uid, requestId)}`;
      const now = toIsoNow();

      // 🔒 Validate audio content-type (format restriction: WAV, MP3, OGG only)
      const contentType = String(parsedBody.refAudioContentType || "").trim();
      const ALLOWED_AUDIO_TYPES = new Set([
        "audio/wav",
        "audio/x-wav",
        "audio/wave",
        "audio/mpeg",
        "audio/mp3",
        "audio/ogg",
        "audio/vorbis",
      ]);
      if (contentType && !ALLOWED_AUDIO_TYPES.has(contentType.toLowerCase())) {
        return respondError(
          `Unsupported audio format "${contentType}". Only WAV, MP3, and OGG are accepted.`,
          400,
        );
      }

      const refAudioBase64 = parsedBody.refAudioBase64;
      if (!refAudioBase64) {
        return respondError("referenceAudio is required.", 400);
      }

      let buffer: Buffer;
      try {
        buffer = Buffer.from(refAudioBase64, "base64");
      } catch (e) {
        return respondError(
          "Invalid base64 encoding for reference audio.",
          400,
        );
      }

      // 🔒 Size limit: reject decoded audio > 25MB (prevents OOM/DOS)
      const MAX_AUDIO_SIZE = 25 * 1024 * 1024; // 25MB
      if (buffer.length > MAX_AUDIO_SIZE) {
        return respondError(
          `Audio file too large. Maximum size is ${MAX_AUDIO_SIZE / 1024 / 1024}MB.`,
          413,
          {
            maxSizeMB: MAX_AUDIO_SIZE / 1024 / 1024,
            actualSizeMB: Math.round((buffer.length / 1024 / 1024) * 100) / 100,
          },
        );
      }

      // 🔒 Estimate audio duration and reject if > 60 seconds
      // WAV at 44.1kHz/16bit ≈ 5.3MB/min; MP3 at 128kbps ≈ 960KB/min; OGG ≈ 600KB/min
      let estimatedDurationSec = 0;
      const ct = contentType.toLowerCase();
      if (ct.includes("wav")) {
        estimatedDurationSec = Math.round(
          buffer.length / (44100 * 2), // 44.1kHz * 16bit = 88200 bytes/sec
        );
      } else if (ct.includes("mpeg") || ct.includes("mp3")) {
        estimatedDurationSec = Math.round(
          (buffer.length * 8) / (128 * 1000) / 60, // 128kbps
        );
      } else if (ct.includes("ogg") || ct.includes("vorbis")) {
        estimatedDurationSec = Math.round(
          (buffer.length * 8) / (96 * 1000) / 60, // 96kbps typical
        );
      } else {
        // Fallback: assume ~1MB/min (rough worst-case for compressed audio)
        estimatedDurationSec = Math.round(buffer.length / (1024 * 1024));
      }
      if (estimatedDurationSec > 60) {
        return respondError(
          `Reference audio exceeds maximum duration of 60 seconds (estimated ${estimatedDurationSec}s).`,
          413,
          {
            maxDurationSec: 60,
            estimatedDurationSec,
          },
        );
      }

      const r2Path = `voice-clone/${jobId}/input.wav`;
      try {
        await writeR2Object(r2Path, buffer, "audio/wav");
      } catch (e: any) {
        vcLog.error("r2_write_error", { error: String(e) });
        return respondError(`R2 write failed: ${e.message}`, 500);
      }

      let referenceAudioUrl = "";
      try {
        referenceAudioUrl = await getR2SignedObjectUrl(r2Path);
      } catch (e) {
        vcLog.error("signed_url_failed", { error: String(e) });
      }

      // ── BIPA/GDPR: Record server-side consent audit trail ──
      // The consent record is the legally binding audit trail.
      // The frontend checkbox is just UX; this DB row is what matters.
      const audioHash = createHash("sha256").update(buffer).digest("hex");
      const ipAddress =
        request.headers.get("cf-connecting-ip") ||
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        "unknown";
      const userAgent = request.headers.get("user-agent") || "unknown";
      let consentId: string;
      try {
        consentId = await recordConsent(
          user.uid,
          parsedBody.refAudioContentType || "audio/mpeg",
          audioHash,
          ipAddress,
          userAgent,
          "api", // method: recorded via API
        );
      } catch (e) {
        vcLog.error("consent_record_failed", { error: String(e) });
        return respondError(
          "Consent recording failed. Cannot proceed without audit trail.",
          500,
        );
      }

      const record = {
        id: jobId,
        ownerUid: user.uid,
        requestId,
        status: "queued",
        consentId,
        createdAt: now,
        updatedAt: now,
        progress: {
          percent: 0,
          stage: "Queued",
          detail: "Job accepted and uploaded reference voice.",
        },
        payload: {
          ...parsedBody,
          referenceAudioBase64: undefined,
          sourceAudioBase64: undefined,
          referenceAudioPath: r2Path,
          referenceAudioUrl,
        },
      };

      await writeJobRecord(record);

      // 🔒 Validate sourceAudioBase64/targetAudioBase64 before forwarding to Modal runtime
      // These originate from user input and must be checked to prevent OOM/DOS attacks.
      const sourceAudioBase64 = String(
        rawBody.sourceAudioBase64 ?? rawBody.targetAudioBase64 ?? "",
      );
      if (sourceAudioBase64) {
        // Validate base64 format with regex (allows optional padding = or ==)
        const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
        const cleanBase64 = sourceAudioBase64.replace(/\s/g, "");
        if (!cleanBase64 || !base64Regex.test(cleanBase64)) {
          return respondError(
            "sourceAudioBase64 contains invalid base64 characters.",
            400,
          );
        }
        // Validate decoded size (max 25MB)
        try {
          const decoded = Buffer.from(cleanBase64, "base64");
          if (decoded.length > 25 * 1024 * 1024) {
            return respondError(
              "sourceAudioBase64 exceeds maximum decoded size of 25MB.",
              413,
              {
                maxSizeMB: 25,
                actualSizeMB:
                  Math.round((decoded.length / 1024 / 1024) * 100) / 100,
              },
            );
          }
        } catch {
          return respondError(
            "sourceAudioBase64 is not valid base64-encoded data.",
            400,
          );
        }
        // Log that audio was passed (not stored — just forwarded to runtime)
        vcLog.info("source_audio_provided", { jobId, base64Chars: cleanBase64.length, decodedKb: Math.round((cleanBase64.length * 3) / 4 / 1024) });
      }

      const modalPayload = {
        jobId,
        ownerUid: user.uid,
        requestId,
        referenceAudioPath: r2Path,
        referenceAudioUrl,
        sourceAudioName: String(
          rawBody.sourceAudioName ?? rawBody.targetAudioName ?? "",
        ),
        language: String(rawBody.language ?? "EN"),
        mode: String(rawBody.mode ?? "vc"),
        sourceAudioBase64, // already validated above
      };

      const adminToken = String(
        (ctx.env as Record<string, unknown>).GEMINI_RUNTIME_ADMIN_TOKEN || "",
      );
      const modalStartTime = Date.now();
      fetch("https://runtime.v-flow-ai.com/voice-clone/start", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(modalPayload),
      })
        .then(() => {
          if (preferredKey) recordKeySuccess(preferredKey);
          logVertexAiMetrics({
            keyNumber: preferredKey?.number ?? "none",
            preferredRegion: userRegion,
            actualRegion: preferredKey?.region ?? userRegion,
            latencyMs: Date.now() - modalStartTime,
            success: true,
            rpmQuotaHit: false,
            retryAttempt: 0,
          });
        })
        .catch((err) => {
          if (preferredKey) recordKeyFailure(preferredKey);
          logVertexAiMetrics({
            keyNumber: preferredKey?.number ?? "none",
            preferredRegion: userRegion,
            actualRegion: preferredKey?.region ?? userRegion,
            latencyMs: Date.now() - modalStartTime,
            success: false,
            rpmQuotaHit: isRpmQuotaError(err),
            retryAttempt: 0,
          });
          vcLog.error("modal_start_error", { error: String(err) });
        });

      return respondCreated(toJobStatusResponse(record));
    }

    // ── POST /artifacts/:id/action — archive, restore, or delete a voice clone artifact ──
    if (
      request.method === "POST" &&
      path.length === 3 &&
      path[0] === "artifacts" &&
      path[2] === "action"
    ) {
      const artifactId = path[1]!;
      const record = await readJobRecord(artifactId);
      if (!record || record.ownerUid !== user.uid) {
        return respondError("Artifact not found.", 404);
      }
      const body = await parseJsonBody(request, VoiceCloneArtifactActionSchema);
      const now = toIsoNow();
      if (body.action === "delete") {
        const db = getTursoClient();
        await db.execute({
          sql: "DELETE FROM voice_clone_jobs WHERE id = ?",
          args: [artifactId],
        });
        return respond({ artifactId, action: "deleted" });
      }
      // For archive/restore, update the status in the job's payload_json
      const newStatus = body.action === "archive" ? "archived" : "active";
      const record2 = await readJobRecord(artifactId);
      if (!record2) {
        return respondError("Artifact not found.", 404);
      }
      const updatedPayload = {
        ...record2,
        status: newStatus,
        updatedAt: now,
      };
      await writeJobRecord(updatedPayload);
      return respond({ artifactId, action: body.action, status: newStatus });
    }

    return respondError(
      "Voice clone route not found or method not supported.",
      404,
    );
  },
  { rateLimitType: "voiceClone", maxBodyBytes: 15 * 1024 * 1024 },
);
