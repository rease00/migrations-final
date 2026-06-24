import { MultiProjectTtsRouter, type VertexProjectConfig } from '../services/tts-router'
import { cleanupExpiredObjects } from '../services/r2-lifecycle'
import { applyMetadataWatermark, type WatermarkPayload } from '../services/watermark'
import { decodeBase64 } from '../bytes'
import { getTursoClient } from '@/shared/db/client'
import type { Client } from '@libsql/client/web'
import { TTS_STORAGE_DURATION_DAYS, retryWithBackoff } from '../../lib/r2-native'
import { studioAudioKey, novelAudioKey } from '@/shared/r2Keys'
import { ttsJobCacheKey } from '@/shared/cacheKeys'
import { createLogger } from '../observability/logger'
import { createAnalytics } from '../observability/analytics'
import {
  assertVertexNotBlocked,
  buildTtsSafetySettings,
  extractVertexAudio,
  VertexPolicyBlockError,
} from '../services/vertex.server'

/** Map engine string to tts-router tier enum. */
function engineToTier(engine?: string): 'STANDARD' | 'PREMIUM' | 'PREMIUM_V2' {
  const e = String(engine || '').trim().toUpperCase();
  if (e === 'PRIME_V2') return 'PREMIUM_V2';
  if (e === 'PRIME') return 'PREMIUM';
  return 'STANDARD';
}

/** Fetch with a configurable timeout (default 30s) to prevent hung connections */
async function fetchWithTimeout(url: string, opts: RequestInit & { timeoutMs?: number } = {}): Promise<Response> {
  const { timeoutMs = 30_000, ...rest } = opts;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...rest, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

interface JobPayload {
  type: 'tts:batch' | 'novel:import' | 'billing:webhook' | 'studio:cleanup' | 'watermark:apply'
  uid: string
  payload: Record<string, unknown>
  createdAt: string
  retryCount?: number
}

async function logFailedJob(db: Client, job: JobPayload, error: string): Promise<void> {
  const id = `tts-consumer_${job.uid}_${Date.now()}`
  const now = Date.now()
  await db.execute({
    sql: `INSERT INTO domain_jobs (id, uid, type, status, payload_json, error_message, created_at, updated_at)
          VALUES (?, ?, ?, 'failed', ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET status = 'failed', error_message = ?, updated_at = ?`,
    args: [id, job.uid, job.type, JSON.stringify(job), error, now, now, error, now],
  }).catch(() => {})
}

// =========================================================================
// USER-FACING JOB CACHE — written to Cloudflare KV so the UI polling
// endpoint can return job status + audio metadata. KV is purpose-built
// for this use case with sub-ms reads and automatic TTL expiry.
// =========================================================================
const TTS_CACHE_KV_TTL = 604800 // 7 days

interface UserJobCacheState {
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'
  audioKey?: string
  contentType?: string
  audioBase64?: string
  warning?: string | null
  code?: string
  error?: string
  payload?: Record<string, unknown>
  createdAt?: string
}

/**
 * Push a progress update to the TTS Progress Durable Object for real-time
 * WebSocket delivery. This is a non-blocking, best-effort operation — the
 * DO is optional and Turso/KV remain the source of truth.
 *
 * Uses a minimal `any` type for the DO namespace because the full
 * DurableObjectNamespace type from `cloudflare:workers` doesn't cover
 * the dynamic property access pattern used here (`env.TTS_PROGRESS_DO`).
 */
async function pushProgressToDo(
  env: any,
  uid: string,
  jobId: string,
  state: UserJobCacheState,
): Promise<void> {
  try {
    const doNamespace: any = env?.TTS_PROGRESS_DO;
    if (!doNamespace || typeof doNamespace.idFromName !== 'function') return;

    const doId = doNamespace.idFromName(uid);
    const stub = doNamespace.get(doId);
    await stub.fetch(new Request('http://do/progress', {
      method: 'POST',
      body: JSON.stringify({
        jobId,
        status: state.status,
        progress: state.status === 'completed' ? 100 : state.status === 'running' ? 50 : state.status === 'failed' ? 0 : 0,
        data: {
          warning: state.warning,
          code: state.code,
          error: state.error,
          audioKey: state.audioKey,
        },
      }),
    }));
  } catch {
    // Non-blocking — DO is a real-time optimization, not the source of truth.
    // If DO is unavailable, fall back to polling via KV.
  }
}

async function writeUserJobCache(
  env: any,
  uid: string,
  jobId: string,
  state: UserJobCacheState,
): Promise<void> {
  try {
    const kv = env.CACHE as KVNamespace | undefined
    if (!kv) {
      createLogger('tts-consumer').warn('kv_binding_unavailable', { feature: 'userJobCache' })
      return
    }
    const value = JSON.stringify({ ...state, uid })
    const cacheKey = ttsJobCacheKey(uid, jobId)
    await kv.put(cacheKey, value, { expirationTtl: TTS_CACHE_KV_TTL })
  } catch (err) {
    // Never let a cache write failure propagate. The audio is already in
    // R2; the worst case is the UI keeps polling for ~5min until the row
    // expires. Logged for observability.
    createLogger('tts-consumer').error('user_job_cache_write_failed', { error: (err as Error).message })
  }

  // ── Non-blocking DO progress push ─────────────────────────────────
  // After writing to KV, also push the update to the Durable Object for
  // real-time WebSocket delivery. This is best-effort — failures are
  // silently caught.
  await pushProgressToDo(env, uid, jobId, state).catch(() => {});
}

async function handleTtsBatch(job: JobPayload, router: MultiProjectTtsRouter, env: any): Promise<void> {
  const text = String(job.payload.text || '')
  const voice = String(job.payload.voice || 'Kore')
  const preferredRegion = String(job.payload.preferredRegion || '').trim() || undefined
  if (!text) throw new Error('tts:batch requires text in payload')
  const engine = String(job.payload.engine || '').trim() || undefined;
  const route = await router.getOptimalRoute(engineToTier(engine), preferredRegion)
  const token = await router.getAccessToken(route.saJson, `vertex:token:${route.projectIdx}`)
  const genId = String(job.payload.genId || `gen_${Date.now()}`)
  const jobId = String(job.payload.jobId || job.payload.genId || genId)
  const body = {
    contents: [{ role: 'user', parts: [{ text }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
      },
    },
    // GCP NATIVE SAFETY FILTER — Vertex / Gemini evaluates these categories
    // BEFORE generating audio. A blocked request returns finishReason=SAFETY
    // with empty content, so we never get billed for a rejected generation.
    // Threshold can be relaxed via env VF_GCP_SAFETY_THRESHOLD.
    safetySettings: buildTtsSafetySettings(env as Record<string, string | undefined>),
  }
  const res = await fetchWithTimeout(route.endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    timeoutMs: 60_000,
  })
  if (res.status === 429) {
    await router.onRoute429(route)
    throw new Error(`TTS rate limited on project ${route.projectIdx} region ${route.region}`)
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => `${res.status}`)
    throw new Error(`TTS batch failed (${res.status}): ${errText}`)
  }
  const data = await res.json()
  // Surface GCP native policy block (or soft warning) to the user-facing
  // job cache BEFORE we try to extract audio. Throws VertexPolicyBlockError
  // on a hard block; returns a warning string when audio was produced but
  // a category was flagged at MEDIUM/HIGH probability.
  const warning = assertVertexNotBlocked(data as any)
  const audio = extractVertexAudio(data as any)
  if (!audio) throw new Error('TTS returned empty audio')
  const audioBuf = decodeBase64(audio.data)
  const now = Date.now()
  const expiresAt = new Date(now + TTS_STORAGE_DURATION_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const wmPayload: WatermarkPayload = {
    uid: job.uid,
    gen: genId,
    ts: now,
    engine: 'PRIME',
    voice,
    aiGenerated: true,
    regulatoryDisclosure: 'This audio was created by V-Flow AI synthetic voice technology',
    modelVersion: engine === 'VECTOR' ? 'gemini-2.5-flash-tts' : engine === 'PRIME_V2' ? 'gemini-3.1-flash-tts' : 'gemini-2.5-pro-tts',
    contentId: crypto.randomUUID(),
  }
  const watermarked = await applyMetadataWatermark(audioBuf.buffer.slice(0, audioBuf.byteLength) as ArrayBuffer, wmPayload)
  const r2Key = studioAudioKey(job.uid, genId)
  await retryWithBackoff(
    () => env.AUDIO_BUCKET.put(r2Key, watermarked, {
      httpMetadata: { contentType: 'audio/wav' },
      customMetadata: { uid: job.uid, genId, engine: 'PRIME', voice, createdAt: new Date().toISOString(), expiresAt },
    }),
    `handleTtsBatch:put:${r2Key}`,
  )
  // Persist the user-facing job state (PENDING -> COMPLETED) so the UI
  // polling endpoint can return the audio + any safety warning.
  await writeUserJobCache(env, job.uid, jobId, {
    status: 'completed',
    audioKey: r2Key,
    contentType: 'audio/wav',
    warning,
    payload: job.payload,
    createdAt: job.createdAt,
  })
}

async function handleNovelImport(job: JobPayload, router: MultiProjectTtsRouter, env: any): Promise<void> {
  const bookId = String(job.payload.bookId || '')
  const chapterId = String(job.payload.chapterId || '')
  const text = String(job.payload.text || '')
  if (!bookId || !chapterId || !text) throw new Error('novel:import requires bookId, chapterId, text')
  const route = await router.getOptimalRoute('STANDARD')
  const token = await router.getAccessToken(route.saJson, `vertex:token:${route.projectIdx}`)
  const body = {
    contents: [{ role: 'user', parts: [{ text }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: String(job.payload.voice || 'Kore') } },
      },
    },
    // GCP NATIVE SAFETY FILTER — same threshold as the studio path. Novel
    // imports can be very long, so a single banned phrase in chapter 30
    // would otherwise burn the whole book's Vertex quota. Safety runs at
    // the model level on the FULL input.
    safetySettings: buildTtsSafetySettings(env as Record<string, string | undefined>),
  }
  const res = await fetchWithTimeout(route.endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    timeoutMs: 60_000,
  })
  if (!res.ok) {
    const errText = await res.text().catch(() => `${res.status}`)
    throw new Error(`Novel TTS failed (${res.status}): ${errText}`)
  }
  const data = await res.json()
  // Apply the same safety verdict / soft-warning handling as the studio path.
  assertVertexNotBlocked(data as any)
  const audio = extractVertexAudio(data as any)
  if (!audio) throw new Error('Novel TTS returned empty audio')
  const audioBuf = decodeBase64(audio.data)
  const audioKey = novelAudioKey(job.uid, bookId, chapterId)
  const expiresAt = new Date(Date.now() + TTS_STORAGE_DURATION_DAYS * 24 * 60 * 60 * 1000).toISOString()
  await retryWithBackoff(
    () => env.AUDIO_BUCKET.put(audioKey, audioBuf, {
      httpMetadata: { contentType: 'audio/wav' },
      customMetadata: { uid: job.uid, bookId, chapterId, createdAt: new Date().toISOString(), expiresAt },
    }),
    `handleNovelImport:put:${audioKey}`,
  )
}

async function handleBillingWebhook(job: JobPayload, env: any): Promise<void> {
  const eventType = String(job.payload.eventType || '')
  const eventData = job.payload.eventData as Record<string, unknown> | undefined
  if (!eventType) throw new Error('billing:webhook requires eventType')
  const db = getTursoClient()
  const id = `webhook_retry_${job.uid}_${Date.now()}`
  const payload = JSON.stringify({ type: eventType, data: eventData })
  const now = Date.now()
  await db.execute({
    sql: 'INSERT INTO billing_webhook_events (id, type, payload_json, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload_json = ?',
    args: [id, eventType, payload, now, payload],
  })
}

export async function handleTtsQueue(batch: any, env: any): Promise<void> {
  const delays = [5_000, 25_000]
  const projects: VertexProjectConfig[] = []
  const envMap = env as unknown as Record<string, string | undefined>
  const sa1 = String(envMap.VERTEX_SA_PROJECT_1 || envMap.VERTEX_SA_SERVICE_ACCOUNT_JSON || envMap.GOOGLE_APPLICATION_CREDENTIALS_JSON || '').trim()
  const sa2 = String(envMap.VERTEX_SA_PROJECT_2 || '').trim()
  const sa3 = String(envMap.VERTEX_SA_PROJECT_3 || '').trim()

  for (let i = 0; i < 3; i++) {
    const saJson = [sa1, sa2, sa3][i]
    if (!saJson) continue
    let parsed: { project_id?: string } = {}
    try { parsed = JSON.parse(saJson) } catch {}
    if (parsed.project_id) {
      projects.push({
        projectId: parsed.project_id,
        saJson,
        cacheKey: `vertex:token:${i}`,
      })
    }
  }
  const router = projects.length > 0 ? new MultiProjectTtsRouter(env.CACHE, projects) : null

  for (const message of batch.messages) {
    const job = message.body as JobPayload
    const retryCount = job.retryCount ?? 0
    try {
      switch (job.type) {
        case 'tts:batch': {
          if (!router) throw new Error('Vertex AI TTS not configured')
          await handleTtsBatch(job, router, env)
          break
        }
        case 'novel:import': {
          if (!router) throw new Error('Vertex AI TTS not configured')
          await handleNovelImport(job, router, env)
          break
        }
        case 'billing:webhook': {
          await handleBillingWebhook(job, env)
          break
        }
        case 'studio:cleanup': {
          await cleanupExpiredObjects(env)
          break
        }
        case 'watermark:apply': {
          const genId = String(job.payload.genId || '')
          const voice = String(job.payload.voice || 'Kore')
          const engine = String(job.payload.engine || '').trim() || undefined
          const audioKey = studioAudioKey(job.uid, genId)
          const obj = await retryWithBackoff(
            () => env.AUDIO_BUCKET.get(audioKey),
            `watermark:apply:get:${audioKey}`,
          ) as any
          if (!obj) throw new Error(`Audio not found for watermark: ${audioKey}`)
          // Skip if already watermarked (tts:batch now applies watermark inline)
          if (obj.customMetadata?.watermarkedAt) {
            break
          }
          const audioBuf = await obj.arrayBuffer()
          const wmPayload: WatermarkPayload = {
            uid: job.uid,
            gen: genId,
            ts: Date.now(),
            engine: 'PRIME',
            voice,
            aiGenerated: true,
            regulatoryDisclosure: 'This audio was created by V-Flow AI synthetic voice technology',
            modelVersion: engine === 'VECTOR' ? 'gemini-2.5-flash-tts' : engine === 'PRIME_V2' ? 'gemini-3.1-flash-tts' : 'gemini-2.5-pro-tts',
            contentId: crypto.randomUUID(),
          }
          const watermarked = await applyMetadataWatermark(audioBuf, wmPayload)
          await retryWithBackoff(
            () => env.AUDIO_BUCKET.put(audioKey, watermarked, {
              httpMetadata: obj.httpMetadata,
              customMetadata: { ...obj.customMetadata, watermarkedAt: new Date().toISOString() },
            }),
            `watermark:apply:put:${audioKey}`,
          )
          break
        }
        default: {
          break
        }
      }
      message.ack()
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error)
      // GCP NATIVE SAFETY BLOCK: don't retry — Vertex will refuse the same
      // content every time. Write FAILED with code=policy_blocked so the UI
      // can surface "Google flagged this content" and ack the message.
      if (error instanceof VertexPolicyBlockError) {
        const jobId = String((job.payload as any)?.jobId || (job.payload as any)?.genId || '')
        if (jobId) {
          await writeUserJobCache(env, job.uid, jobId, {
            status: 'failed',
            code: 'policy_blocked',
            error: error.message,
            warning: "Google's safety filter blocked this content. Please revise and try again.",
            payload: job.payload,
            createdAt: job.createdAt,
          })
        }
        const db = getTursoClient()
        await logFailedJob(db, job, `[policy_blocked] ${errMsg}`)
        message.ack()
        continue
      }
      if (retryCount < 2) {
        const delayMs = delays[retryCount] ?? 5_000
        message.retry({ delaySeconds: delayMs > 0 ? Math.ceil(delayMs / 1000) : 1 })
      } else {
        const jobId = String((job.payload as any)?.jobId || (job.payload as any)?.genId || '')
        if (jobId) {
          await writeUserJobCache(env, job.uid, jobId, {
            status: 'failed',
            code: 'tts_provider_error',
            error: errMsg,
            payload: job.payload,
            createdAt: job.createdAt,
          })
        }
        const db = getTursoClient()
        await logFailedJob(db, job, errMsg)
        message.ack()
      }
    }
  }
}
