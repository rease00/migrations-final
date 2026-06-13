import { type LoaderFunctionArgs, type ActionFunctionArgs } from "react-router";
import { parseJsonBody, VoiceCloneJobSchema, RequestValidationError } from "../../src/server/validation/requestSchemas";
import { safeJsonParse } from "../../src/shared/utils/safeJson";
import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { db } from "../../src/server/db/drizzleClient";
import { voiceCloneJobs } from "../../src/server/db/schema";
import { eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import { writeR2Object, getR2SignedObjectUrl } from "../../src/lib/r2";

const asString = (v: unknown): string => String(v ?? "").trim();
const toIsoNow = (): string => new Date().toISOString();

const buildHashId = (prefix: string, ...parts: string[]): string =>
  `${prefix}_${createHash("sha256").update(parts.join("::")).digest("hex").slice(0, 24)}`;

const toJobStatusResponse = (record: any) => {
  return {
    ok: true,
    jobId: record.id,
    requestId: record.requestId || record.payload?.requestId || '',
    kind: 'voice_clone',
    status: record.status || 'queued',
    createdAtMs: record.createdAt ? Date.parse(record.createdAt) : Date.now(),
    updatedAtMs: record.updatedAt ? Date.parse(record.updatedAt) : Date.now(),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    progress: record.progress || { percent: 0, stage: 'Queued', detail: 'Job accepted' },
    result: record.result,
    error: record.error,
  };
};

const readJobRecord = async (jobId: string) => {
  const row = await db.select({
    id: voiceCloneJobs.id,
    uid: voiceCloneJobs.ownerUid,
    payloadJson: voiceCloneJobs.payloadJson,
    createdAt: voiceCloneJobs.createdAt,
    updatedAt: voiceCloneJobs.updatedAt,
  }).from(voiceCloneJobs).where(eq(voiceCloneJobs.id, jobId)).get();
  
  if (!row) return null;
  const payload = safeJsonParse(row.payloadJson, {});
  return {
    id: row.id,
    ownerUid: row.uid,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...payload,
  };
};

const writeJobRecord = async (record: any) => {
  const id = asString(record.id);
  const uid = asString(record.ownerUid);
  const createdAt = asString(record.createdAt);
  const updatedAt = asString(record.updatedAt);
  
  const payload = { ...record };
  
  await db.insert(voiceCloneJobs).values({
    id,
    ownerUid: uid,
    payloadJson: JSON.stringify(payload),
    createdAt,
    updatedAt,
  }).onConflictDoUpdate({
    target: voiceCloneJobs.id,
    set: {
      ownerUid: uid,
      payloadJson: JSON.stringify(payload),
      updatedAt,
    },
  }).run();
};

export const loader = apiHandler(async (request, user) => {
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/v2\/voice-clone\/?/, "").split("/").filter(Boolean);

  if (path.length === 0 || (path.length === 1 && (path[0] === "provider" || path[0] === "status"))) {
    return Response.json({ ok: true, configured: true, ready: true, provider: "onetime-runtime", activeProvider: "onetime-runtime" });
  }

  // list all voice clone jobs for the authenticated user
  if (path.length === 1 && path[0] === "jobs") {
    const rows = await db.select({
      id: voiceCloneJobs.id,
      uid: voiceCloneJobs.ownerUid,
      payloadJson: voiceCloneJobs.payloadJson,
      createdAt: voiceCloneJobs.createdAt,
      updatedAt: voiceCloneJobs.updatedAt,
    }).from(voiceCloneJobs).where(eq(voiceCloneJobs.ownerUid, user.uid)).all();

    const jobs = rows.map(row => {
      const payload = safeJsonParse(row.payloadJson, {});
      return toJobStatusResponse({
        id: row.id,
        ownerUid: row.uid,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        ...payload,
      });
    });
    return Response.json({ ok: true, jobs });
  }

  if (path.length === 2 && path[0] === "jobs") {
    const jobId = path[1]!;
    const record = await readJobRecord(jobId);
    if (!record || record.ownerUid !== user.uid) {
      return Response.json({ error: "Job not found." }, { status: 404 });
    }
    return Response.json(toJobStatusResponse(record));
  }

  return Response.json({ error: "Voice clone route not found." }, { status: 404 });
}, { rateLimitType: "vc" });

export const action = apiHandler(async (request, user) => {
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/v2\/voice-clone\/?/, "").split("/").filter(Boolean);

  if (request.method === "DELETE" && path.length === 2 && path[0] === "jobs") {
    const jobId = path[1]!;
    const record = await readJobRecord(jobId);
    if (!record || record.ownerUid !== user.uid) {
      return Response.json({ error: "Job not found." }, { status: 404 });
    }
    await db.delete(voiceCloneJobs).where(eq(voiceCloneJobs.id, jobId)).run();
    return Response.json({ ok: true });
  }

  if (request.method === "POST" && path.length === 1 && path[0] === "jobs") {
    const body = (await request.json().catch(() => ({}))) as Record<string, any>;
    const requestId = asString(body.requestId) || `req_${Date.now()}`;
    const jobId = `vc_${buildHashId("job", user.uid, requestId)}`;
    const now = toIsoNow();

    const refAudioBase64 = body.referenceAudioBase64 || body.referenceAudio;
    if (!refAudioBase64) {
      return Response.json({ error: "referenceAudio is required." }, { status: 400 });
    }

    let buffer: Buffer;
    try {
      buffer = Buffer.from(refAudioBase64, 'base64');
    } catch (e) {
      return Response.json({ error: "Invalid base64 encoding for reference audio." }, { status: 400 });
    }

    const r2Path = `voice-clone/${jobId}/input.wav`;
    try {
      await writeR2Object(r2Path, buffer, "audio/wav");
    } catch (e: any) {
      console.error("R2 write error:", e);
      return Response.json({ error: `R2 write failed: ${e.message}` }, { status: 500 });
    }

    let referenceAudioUrl = "";
    try {
      referenceAudioUrl = await getR2SignedObjectUrl(r2Path);
    } catch (e) {
      console.error("Failed to generate signed URL:", e);
    }

    const record = {
      id: jobId,
      ownerUid: user.uid,
      requestId,
      status: "queued",
      createdAt: now,
      updatedAt: now,
      progress: {
        percent: 0,
        stage: "Queued",
        detail: "Job accepted and uploaded reference voice.",
      },
      payload: {
        ...body,
        referenceAudioBase64: undefined,
        sourceAudioBase64: undefined,
        referenceAudioPath: r2Path,
        referenceAudioUrl,
      }
    };

    await writeJobRecord(record);

    const modalPayload = {
      jobId,
      ownerUid: user.uid,
      requestId,
      referenceAudioPath: r2Path,
      referenceAudioUrl,
      sourceAudioName: body.sourceAudioName || body.targetAudioName,
      language: body.language || "EN",
      mode: body.mode || "vc",
      sourceAudioBase64: body.sourceAudioBase64 || body.targetAudioBase64,
    };

    const adminToken = process.env.GEMINI_RUNTIME_ADMIN_TOKEN || "";
    fetch("https://runtime.v-flow-ai.com/voice-clone/start", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(modalPayload),
    }).catch((err) => {
      console.error("Error invoking Modal voice-clone/start:", err);
    });

    return Response.json(toJobStatusResponse(record), { status: 202 });
  }

  return Response.json({ error: "Voice clone route not found or method not supported." }, { status: 404 });
}, { rateLimitType: "vc" });
