import { eq } from 'drizzle-orm'
import { db } from '../db/drizzleClient'
import { userProfiles } from '../db/schema'
import { applyAudibleBrandTone, transcodePcmToMp3 } from './watermark'

export async function handleAudioDownload(request: Request, user: any, env: any): Promise<Response> {
  const url = new URL(request.url)
  const key = String(url.searchParams.get('key') || '').trim()
  const format = String(url.searchParams.get('format') || 'wav').trim().toLowerCase()
  if (!key) {
    return Response.json({ error: 'key query parameter is required.' }, { status: 400 })
  }
  const obj = await env.AUDIO_BUCKET.get(key)
  if (!obj) {
    return Response.json({ error: 'Audio not found.' }, { status: 404 })
  }
  const audioBuf = await obj.arrayBuffer()
  const row = await db.select({ kycStatus: userProfiles.kycStatus })
    .from(userProfiles).where(eq(userProfiles.uid, user.uid)).get()
  const kycVerified = row?.kycStatus === 'verified'
  let resultBuf: ArrayBuffer
  let mimeType: string
  if (!kycVerified) {
    resultBuf = applyAudibleBrandTone(audioBuf)
    mimeType = 'audio/wav'
  } else {
    resultBuf = audioBuf
    mimeType = obj.httpMetadata?.contentType || 'audio/wav'
  }
  if (format === 'mp3') {
    resultBuf = await transcodePcmToMp3(resultBuf)
    mimeType = 'audio/mpeg'
  }
  const contentDisposition = format === 'mp3' ? 'attachment; filename="audio.mp3"' : 'attachment; filename="audio.wav"'
  return new Response(resultBuf, {
    headers: {
      'Content-Type': mimeType,
      'Content-Disposition': contentDisposition,
      'Content-Length': String(resultBuf.byteLength),
      'Cache-Control': 'no-store',
    },
  })
}

export async function handleAudioStream(request: Request, env: any): Promise<Response> {
  const url = new URL(request.url)
  const key = String(url.searchParams.get('key') || '').trim()
  if (!key) {
    return Response.json({ error: 'key query parameter is required.' }, { status: 400 })
  }
  const obj = await env.AUDIO_BUCKET.get(key)
  if (!obj) {
    return Response.json({ error: 'Audio not found.' }, { status: 404 })
  }
  const headers: Record<string, string> = {
    'Content-Type': 'audio/wav',
    'Cache-Control': 'public, max-age=31536000, immutable',
  }
  const blob = await obj.blob()
  headers['Content-Length'] = String(blob.size)
  return new Response(blob, { headers })
}
