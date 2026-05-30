import { MultiProjectTtsRouter, type VertexProjectConfig } from '../services/tts-router'
import { cleanupExpiredObjects } from '../services/r2-lifecycle'
import { applyMetadataWatermark, type WatermarkPayload } from '../services/watermark'
import { domainJobs, billingWebhookEvents } from '../db/schema'
import { sql } from 'drizzle-orm'
import { getDrizzleDb, type DrizzleDb } from '../db/drizzleClient'

interface JobPayload {
  type: 'tts:batch' | 'novel:import' | 'billing:webhook' | 'studio:cleanup' | 'watermark:apply'
  uid: string
  payload: Record<string, unknown>
  createdAt: string
  retryCount?: number
}

async function logFailedJob(db: DrizzleDb, job: JobPayload, error: string): Promise<void> {
  const id = `tts-consumer_${job.uid}_${Date.now()}`
  const now = new Date()
  await db.insert(domainJobs).values({
    id,
    userId: job.uid,
    type: job.type,
    status: 'failed',
    input: JSON.stringify(job),
    errorMessage: error,
    createdAt: new Date(job.createdAt),
    completedAt: now,
  }).onConflictDoUpdate({
    target: domainJobs.id as any,
    set: { status: 'failed', errorMessage: error, completedAt: now },
  }).run().catch(() => {})
}

async function handleTtsBatch(job: JobPayload, router: MultiProjectTtsRouter, env: any): Promise<void> {
  const text = String(job.payload.text || '')
  const voice = String(job.payload.voice || 'Kore')
  if (!text) throw new Error('tts:batch requires text in payload')
  const route = await router.getOptimalRoute('STANDARD')
  const token = await router.getAccessToken(route.saJson, `vertex:token:${route.projectIdx}`)
  const genId = String(job.payload.genId || `gen_${Date.now()}`)
  const body = {
    contents: [{ role: 'user', parts: [{ text }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
      },
    },
  }
  const res = await fetch(route.endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (res.status === 429) {
    await router.onRoute429(route)
    throw new Error(`TTS rate limited on project ${route.projectIdx} region ${route.region}`)
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => `${res.status}`)
    throw new Error(`TTS batch failed (${res.status}): ${errText}`)
  }
  const data = await res.json() as { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data: string; mimeType: string } }> } }> }
  const audioPart = data.candidates?.[0]?.content?.parts?.[0]?.inlineData
  if (!audioPart?.data) throw new Error('TTS returned empty audio')
  const audioBuf = Buffer.from(audioPart.data, 'base64')
  const now = Date.now()
  const expiresAt = new Date(now + 24 * 60 * 60 * 1000).toISOString()
  const wmPayload: WatermarkPayload = {
    uid: job.uid,
    gen: genId,
    ts: now,
    engine: 'PRIME',
    voice,
  }
  const watermarked = applyMetadataWatermark(audioBuf.buffer.slice(0, audioBuf.byteLength) as ArrayBuffer, wmPayload)
  const r2Key = `audio/${job.uid}/studio/${genId}.wav`
  await env.AUDIO_BUCKET.put(r2Key, watermarked, {
    httpMetadata: { contentType: 'audio/wav' },
    customMetadata: { uid: job.uid, genId, engine: 'PRIME', voice, createdAt: new Date().toISOString(), expiresAt },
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
  }
  const res = await fetch(route.endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const errText = await res.text().catch(() => `${res.status}`)
    throw new Error(`Novel TTS failed (${res.status}): ${errText}`)
  }
  const data = await res.json() as { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data: string; mimeType: string } }> } }> }
  const audioPart = data.candidates?.[0]?.content?.parts?.[0]?.inlineData
  if (!audioPart?.data) throw new Error('Novel TTS returned empty audio')
  const audioBuf = Buffer.from(audioPart.data, 'base64')
  const audioKey = `audio/${job.uid}/novel/draft/${bookId}/${chapterId}.wav`
  await env.AUDIO_BUCKET.put(audioKey, audioBuf, {
    httpMetadata: { contentType: 'audio/wav' },
    customMetadata: { uid: job.uid, bookId, chapterId, createdAt: new Date().toISOString() },
  })
}

async function handleBillingWebhook(job: JobPayload, env: any): Promise<void> {
  const eventType = String(job.payload.eventType || '')
  const eventData = job.payload.eventData as Record<string, unknown> | undefined
  if (!eventType) throw new Error('billing:webhook requires eventType')
  const db = getDrizzleDb()
  const now = new Date().toISOString()
  await db.insert(billingWebhookEvents).values({
    id: `webhook_retry_${job.uid}_${Date.now()}`,
    payloadJson: JSON.stringify({ type: eventType, data: eventData }),
    createdAt: now,
  }).onConflictDoUpdate({
    target: billingWebhookEvents.id as any,
    set: { payloadJson: JSON.stringify({ type: eventType, data: eventData }) },
  }).run()
}

export async function handleTtsQueue(batch: any, env: any): Promise<void> {
  const delays = [5_000, 25_000, 0]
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
          const audioKey = `audio/${job.uid}/studio/${genId}.wav`
          const obj = await env.AUDIO_BUCKET.get(audioKey)
          if (!obj) throw new Error(`Audio not found for watermark: ${audioKey}`)
          const audioBuf = await obj.arrayBuffer()
          const wmPayload: WatermarkPayload = {
            uid: job.uid,
            gen: genId,
            ts: Date.now(),
            engine: 'PRIME',
            voice,
          }
          const watermarked = applyMetadataWatermark(audioBuf, wmPayload)
          await env.AUDIO_BUCKET.put(audioKey, watermarked, {
            httpMetadata: obj.httpMetadata,
            customMetadata: { ...obj.customMetadata, watermarkedAt: new Date().toISOString() },
          })
          break
        }
        default: {
          break
        }
      }
      message.ack()
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error)
      if (retryCount < 2) {
        const delayMs = delays[retryCount] ?? 5_000
        message.retry({ delaySeconds: delayMs > 0 ? Math.ceil(delayMs / 1000) : 1 })
      } else {
        const db = getDrizzleDb()
        await logFailedJob(db, job, errMsg)
        message.ack()
      }
    }
  }
}
