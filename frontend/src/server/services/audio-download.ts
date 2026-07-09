import { getTursoClient } from '@/shared/db/client';
import { transcodePcmToMp3 } from './audioTranscode';
import { createLogger } from '../observability/logger';
import { safeJsonParse } from '../../shared/utils/safeJson';

const audioLogger = createLogger('audio-download');

const VALID_AUDIO_FORMATS = new Set(['wav', 'mp3', 'ogg']);
const MAX_AUDIO_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB
const SANITIZE_FILENAME_RE = /[^a-zA-Z0-9._-]/g;

const sanitizeKey = (key: string): string => {
  return key.replace(/\.\.\//g, '').replace(/~/, '');
};

const buildSafeFilename = (key: string, format: string): string => {
  const base = key.split('/').pop() || 'audio';
  const safe = base.replace(SANITIZE_FILENAME_RE, '_');
  return `${safe}.${format}`;
};

export function concatWavs(b1: ArrayBuffer, b2: ArrayBuffer): ArrayBuffer {
  if (b1.byteLength < 44 || b2.byteLength < 44) return b2;
  const data1 = new Uint8Array(b1, 44);
  const data2 = new Uint8Array(b2, 44);
  const outLength = 44 + data1.byteLength + data2.byteLength;
  const out = new Uint8Array(outLength);
  out.set(new Uint8Array(b1, 0, 44), 0);
  out.set(data1, 44);
  out.set(data2, 44 + data1.byteLength);
  
  const view = new DataView(out.buffer);
  view.setUint32(4, outLength - 8, true);
  view.setUint32(40, data1.byteLength + data2.byteLength, true);
  return out.buffer;
}

export async function handleAudioDownload(request: Request, user: any, env: any): Promise<Response> {
  try {
    const url = new URL(request.url);
    const key = sanitizeKey(String(url.searchParams.get('key') || '').trim());
    const format = String(url.searchParams.get('format') || 'wav').trim().toLowerCase();
    if (!key) {
      return Response.json({ error: 'key query parameter is required.' }, { status: 400 });
    }
    if (!VALID_AUDIO_FORMATS.has(format)) {
      return Response.json({ error: `Invalid format "${format}". Use wav, mp3, or ogg.` }, { status: 400 });
    }
    // Ownership check: only allow users to access their own audio
    const uid = String(user?.uid || '').trim();
    if (!uid) {
      return Response.json({ error: 'Authentication required.' }, { status: 401 });
    }
    if (!key.startsWith(`audio/${uid}/`)) {
      audioLogger.warn('access_denied', { key, uid, reason: 'key_prefix_mismatch' });
      return Response.json({ error: 'Access denied.' }, { status: 403 });
    }
    const obj = await env.AUDIO_BUCKET.get(key);
    if (!obj) {
      audioLogger.warn('audio_not_found', { key, uid });
      return Response.json({ error: 'Audio not found.' }, { status: 404 });
    }
    const audioBuf = await obj.arrayBuffer();
    if (audioBuf.byteLength > MAX_AUDIO_SIZE_BYTES) {
      audioLogger.error('audio_too_large', { key, uid, sizeBytes: audioBuf.byteLength });
      return Response.json({ error: 'Audio file too large.' }, { status: 413 });
    }
    const db = getTursoClient();
    const result = await db.execute({
      sql: 'SELECT kyc_status FROM user_profiles WHERE uid = ? LIMIT 1',
      args: [user.uid],
    });
    const row = result.rows[0] as { kyc_status?: string } | undefined;
    const kycVerified = row?.kyc_status === 'verified';

    // Clean audio for all users — SynthID embedded by Gemini automatically.
    // Spoken intro prepend for non-KYC users.
    let resultBuf: ArrayBuffer = audioBuf;
    if (!kycVerified) {
       try {
         const introObj = await env.VF_WATERMARKS?.get('watermarks/branding/default.wav');
         if (introObj) {
           const introBuf = await introObj.arrayBuffer();
           resultBuf = concatWavs(introBuf, resultBuf);
         }
       } catch (err) {
         audioLogger.warn('watermark_prepend_failed', { error: err instanceof Error ? err.message : String(err) });
       }
    }
    let mimeType: string = obj.httpMetadata?.contentType || 'audio/wav';
    if (format === 'mp3') {
      resultBuf = await transcodePcmToMp3(resultBuf);
      mimeType = 'audio/mpeg';
    }
    const filename = buildSafeFilename(key, format);
    const contentDisposition = `attachment; filename="${filename}"`;
    audioLogger.info('audio_downloaded', { key, uid, format, sizeBytes: resultBuf.byteLength });
    return new Response(resultBuf, {
      headers: {
        'Content-Type': mimeType,
        'Content-Disposition': contentDisposition,
        'Content-Length': String(resultBuf.byteLength),
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Audio download failed.';
    audioLogger.error('audio_download_failed', { error: message });
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function handleAudioStream(request: Request, env: any): Promise<Response> {
  try {
    const url = new URL(request.url);
    const key = sanitizeKey(String(url.searchParams.get('key') || '').trim());
    if (!key) {
      return Response.json({ error: 'key query parameter is required.' }, { status: 400 });
    }
    // Require authentication via user session header
    const authHeader = request.headers.get('Authorization') || '';
    if (!authHeader) {
      return Response.json({ error: 'Authentication required.' }, { status: 401 });
    }
    const obj = await env.AUDIO_BUCKET.get(key);
    if (!obj) {
      audioLogger.warn('stream_audio_not_found', { key });
      return Response.json({ error: 'Audio not found.' }, { status: 404 });
    }
    const blob = await obj.blob();
    if (blob.size > MAX_AUDIO_SIZE_BYTES) {
      audioLogger.error('stream_audio_too_large', { key, sizeBytes: blob.size });
      return Response.json({ error: 'Audio file too large.' }, { status: 413 });
    }
    const headers: Record<string, string> = {
      'Content-Type': 'audio/wav',
      'Cache-Control': 'private, max-age=3600',
    };
    headers['Content-Length'] = String(blob.size);
    audioLogger.info('audio_streamed', { key, sizeBytes: blob.size });
    return new Response(blob, { headers });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Audio stream failed.';
    audioLogger.error('audio_stream_failed', { error: message });
    return Response.json({ error: message }, { status: 500 });
  }
}
