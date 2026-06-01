import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { db } from "../../src/server/db/drizzleClient";
import {
  audioNovelJobs as baseAudioNovelJobs,
  studioGenerations as baseStudioGenerations,
  studioSessions as baseStudioSessions,
  studioCharacterPresets as baseStudioCharacterPresets,
  monthlyTokens,
} from "../../src/server/db/schema";

const audioNovelJobs = baseAudioNovelJobs as any;
const studioGenerations = baseStudioGenerations as any;
const studioSessions = baseStudioSessions as any;
const studioCharacterPresets = baseStudioCharacterPresets as any;
import { deductVfFromBalance } from "../../src/server/services/vf-service";
import {
  getVertexSaJson,
  getVertexProjectId,
  getVertexAccessToken,
  buildVertexAiUrl,
  getRandomTtsRegion,
  callVertexGenerateContent,
  extractVertexAudio,
  extractVertexText,
  type VertexGenerateContentResponse,
} from "../../src/server/services/vertex.server";
import { applyAudibleBrandTone, applyMetadataWatermark } from "../../src/server/services/watermark";
import { readR2Object, writeR2Object } from "../../src/lib/r2";
import { eq, desc, and, sql } from "drizzle-orm";
import { createHash } from "node:crypto";

const DEFAULT_READER_VOICE = 'Kore';
const DEFAULT_READER_LANGUAGE = 'en-US';
const DEFAULT_READER_STYLE = 'modern-audiobook';
const MODERNIZE_CHUNK_CHAR_CAP = 1_800;
const MAX_STUDIO_TEXT_LENGTH = 20_000;
const MAX_STUDIO_LONG_TEXT_LENGTH = 50_000;
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3/files';
const STUDIO_CHUNK_TARGET = 2_400;
const SENTENCE_ENDINGS = /(?<=[.!?।॥\u3002\uff01\uff1f])\s+/;
const VALID_ENGINES: ReadonlySet<string> = new Set(['VECTOR', 'PRIME']);
const STUDIO_BIDI_STREAM_PROMPT = 'Read the following in a clean, natural audiobook style with steady pacing.';

type StudioTtsTransportMode = 'bidi-single-voice' | 'sync-fallback' | 'speaker-isolation';
type StudioTtsTransportReason =
  | 'single-voice'
  | 'multi-speaker-isolation'
  | 'payload-limit'
  | 'bidi-error'
  | 'unsupported';

interface StudioTtsTransportPlan {
  mode: StudioTtsTransportMode;
  reason: StudioTtsTransportReason;
  canUseBidi: boolean;
  chunkCount: number;
  textBytes: number;
  inputChunks: { text: string; charCount: number }[];
}

interface ReaderModernizeRequest {
  text: string;
  targetLanguage: string;
}

interface ReaderStudioSynthesizeRequest {
  mode?: string;
  text: string;
  requestId?: string;
  language?: string;
  voice?: string;
  engine?: string;
  speed?: number;
  pitch?: number;
  speakerConfigs?: { speaker: string; voice: string }[];
}

interface ReaderStudioExportDriveRequest {
  fileName?: string;
  mimeType?: string;
  googleAccessToken: string;
  audioBase64: string;
}

const getEnv = (): Record<string, string | undefined> => process.env;

const normalizeStudioEngine = (value: unknown): 'VECTOR' | 'PRIME' => {
  const token = String(value || 'VECTOR').trim().toUpperCase();
  return token === 'PRIME' ? 'PRIME' : 'VECTOR';
};

const parseStudioEngine = (value: unknown): 'VECTOR' | 'PRIME' | null => {
  const token = String(value || '').trim().toUpperCase();
  if (token === 'VECTOR' || token === 'PRIME') return token;
  return null;
};

const sanitizeText = (value: string): string =>
  String(value || '').replace(/\r/g, '\n').trim();

const sanitizeInput = (value: string): string =>
  String(value || '').replace(/["`${}]/g, '').trim();

const nowIso = (): string => new Date().toISOString();

const isCloudTtsConfigured = (): boolean => {
  return Boolean(getVertexSaJson(getEnv()));
};

const isVertexTextConfigured = (): boolean => {
  return Boolean(getVertexSaJson(getEnv()));
};

const getDefaultTtsModel = (): string => {
  return String(
    process.env.VF_READER_TTS_MODEL ||
    process.env.VF_TTS_TEXTTOSPEECH_MODEL ||
    'gemini-2.5-flash-tts'
  ).trim() || 'gemini-2.5-flash-tts';
};

const getTextByteLength = (value: string): number =>
  new TextEncoder().encode(String(value || '')).length;

const toSpeakerConfigs = (value: unknown): { speaker: string; voice: string }[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map(item => {
      if (!item || typeof item !== 'object') return null;
      const speaker = String((item as Record<string, unknown>).speaker || '').trim();
      const voice = String((item as Record<string, unknown>).voice || '').trim();
      if (!speaker || !voice) return null;
      return { speaker, voice };
    })
    .filter((item): item is { speaker: string; voice: string } => Boolean(item));
};

const buildNativeStudioEngineHealthUrl = (request: Request, engine: string): string => {
  try {
    const url = new URL(request.url);
    url.pathname = '/api/v2/studio/tts/engines/status';
    url.search = `?engine=${encodeURIComponent(engine)}`;
    return url.toString();
  } catch {
    return `/api/v2/studio/tts/engines/status?engine=${encodeURIComponent(engine)}`;
  }
};

const buildNativeStudioEngineRuntimeUrl = (request: Request): string => {
  try {
    const url = new URL(request.url);
    url.pathname = '/api/v2/studio/tts/stream';
    url.search = '';
    return url.toString();
  } catch {
    return '/api/v2/studio/tts/stream';
  }
};

const buildEngineRuntimeLabel = (engine: 'VECTOR' | 'PRIME'): string =>
  engine === 'PRIME' ? 'Prime Runtime' : 'Vector Runtime';

const buildEngineModelPolicy = (engine: 'VECTOR' | 'PRIME'): { primary: string } => ({
  primary: engine === 'PRIME' ? 'gemini-2.5-pro-tts' : 'gemini-2.5-flash-tts',
});

const buildRuntimePolicyMeta = (engine: 'VECTOR' | 'PRIME', storagePolicy: string, model?: string): Record<string, unknown> => {
  const preferredModel = buildEngineModelPolicy(engine);
  return {
    engine,
    runtimeLabel: buildEngineRuntimeLabel(engine),
    model: String(model || preferredModel.primary).trim() || preferredModel.primary,
    storagePolicy,
  };
};

const buildNativeStudioEngineStatus = (request: Request, engine: 'VECTOR' | 'PRIME'): Record<string, unknown> => {
  const configured = isCloudTtsConfigured();
  const runtimeMeta = buildRuntimePolicyMeta(engine, 'ephemeral');
  const detail = configured
    ? 'Native studio TTS is ready. Engine warmup is not required.'
    : 'Cloud TTS service is not configured.';
  const state = configured ? 'online' : 'not_configured';
  return {
    engine,
    runtimeLabel: runtimeMeta.runtimeLabel,
    storagePolicy: runtimeMeta.storagePolicy,
    preferredModel: runtimeMeta.model,
    state,
    detail,
    ready: configured,
    healthUrl: buildNativeStudioEngineHealthUrl(request, engine),
    runtimeUrl: buildNativeStudioEngineRuntimeUrl(request),
  };
};

const buildSentenceAlignedCharWindows = (text: string, maxChars: number): { text: string }[] => {
  const sentences = text.split(SENTENCE_ENDINGS).filter(Boolean);
  const windows: { text: string }[] = [];
  let current = '';
  for (const sentence of sentences) {
    if ((current + ' ' + sentence).trim().length > maxChars && current.trim()) {
      windows.push({ text: current.trim() });
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current.trim()) windows.push({ text: current.trim() });
  return windows.length > 0 ? windows : [{ text: text.slice(0, maxChars) }];
};

const buildBidirectionalTextChunks = (text: string, options: { maxBytesPerChunk: number }): { text: string; charCount: number }[] => {
  const maxBytes = options.maxBytesPerChunk;
  const encoder = new TextEncoder();
  const chars = [...text];
  const chunks: { text: string; charCount: number }[] = [];
  let current = '';
  for (const char of chars) {
    const candidate = current + char;
    if (encoder.encode(candidate).length > maxBytes && current.length > 0) {
      chunks.push({ text: current, charCount: current.length });
      current = char;
    } else {
      current = candidate;
    }
  }
  if (current.length > 0) chunks.push({ text: current, charCount: current.length });
  return chunks;
};

const buildWavHeader = (dataLength: number): Buffer => {
  const header = Buffer.alloc(44);
  const blockAlign = 1 * (16 / 8);
  const byteRate = 24000 * blockAlign;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataLength, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(24000, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataLength, 40);
  return header;
};

const stripWavHeader = (buf: Buffer): Buffer => {
  for (let i = 0; i < Math.min(buf.length - 8, 200); i += 1) {
    if (buf[i] === 0x64 && buf[i + 1] === 0x61 && buf[i + 2] === 0x74 && buf[i + 3] === 0x61) {
      return buf.subarray(i + 8);
    }
  }
  return buf.subarray(44);
};

const concatenateWavBuffers = (buffers: Buffer[]): Buffer => {
  const pcmChunks = buffers.map(stripWavHeader);
  const totalPcmLength = pcmChunks.reduce((acc, chunk) => acc + chunk.length, 0);
  const header = buildWavHeader(totalPcmLength);
  return Buffer.concat([header, ...pcmChunks]);
};

const callGeminiTtsSynthesize = async (
  text: string,
  options: {
    voice: string;
    language: string;
    engine: 'VECTOR' | 'PRIME';
    speed: number;
    pitch: number;
    outputFormat?: string;
    requestId?: string;
    multiSpeaker?: { speaker: string; voice: string }[];
  }
): Promise<{ audioContent: Buffer; contentType: string }> => {
  const env = getEnv();
  const sa1 = String(env.VERTEX_SA_PROJECT_1 || env.VERTEX_SA_SERVICE_ACCOUNT_JSON || env.GOOGLE_APPLICATION_CREDENTIALS_JSON || '').trim();
  const sa2 = String(env.VERTEX_SA_PROJECT_2 || '').trim();
  const sa3 = String(env.VERTEX_SA_PROJECT_3 || '').trim();
  const projects = [sa1, sa2, sa3].filter(Boolean);
  if (projects.length === 0) throw new Error('Vertex AI service account not configured.');

  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const saJson = projects[(attempt - 1) % projects.length]!;
    const model = options.engine === 'PRIME' ? 'gemini-2.5-pro-tts' : 'gemini-2.5-flash-tts';
    const voiceName = options.voice || DEFAULT_READER_VOICE;
    
    try {
      const token = await getVertexAccessToken(saJson);
      const projectId = getVertexProjectId(saJson);
      const region = attempt === 1 ? 'us-central1' : getRandomTtsRegion();
      const url = buildVertexAiUrl(projectId, model, 'generateContent', region);

      const body = {
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          },
        },
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => `${response.status}`);
        throw new Error(`Vertex TTS failed (${response.status}) at ${region} for ${projectId}: ${errBody}`);
      }

      const data = await response.json() as VertexGenerateContentResponse;
      const audio = extractVertexAudio(data);
      if (!audio) throw new Error('Vertex AI TTS returned empty audio content.');
      return { audioContent: Buffer.from(audio.data, 'base64'), contentType: audio.mimeType };
    } catch (err: any) {
      console.warn(`[TTS Attempt ${attempt} Failed]`, err.message || err);
      lastError = err;
    }
  }
  throw lastError || new Error('Vertex TTS failed after maximum attempts.');
};

const callGeminiTtsBidiToWav = async (
  text: string,
  options: {
    voice: string;
    language: string;
    engine: 'VECTOR' | 'PRIME';
    speed: number;
    prompt: string;
    inputChunks: { text: string; charCount: number }[];
    requestId?: string;
  }
): Promise<{ audioContent: Buffer; contentType: string; timeToFirstAudioMs: number; responseChunkCount: number; totalBytes: number }> => {
  const startedAt = Date.now();
  const model = options.engine === 'PRIME' ? 'gemini-2.5-pro-tts' : 'gemini-2.5-flash-tts';
  const voiceName = options.voice || DEFAULT_READER_VOICE;
  
  const concurrency = 3;
  const results: Buffer[] = [];
  
  for (let i = 0; i < options.inputChunks.length; i += concurrency) {
    const batch = options.inputChunks.slice(i, i + concurrency);
    const chunkPromises = batch.map(async (chunk) => {
      const saJson = getVertexSaJson(getEnv());
      if (!saJson) throw new Error('Vertex AI service account not configured.');
      const projectId = getVertexProjectId(saJson);
      const token = await getVertexAccessToken(saJson);
      const url = buildVertexAiUrl(projectId, model, 'generateContent', getRandomTtsRegion());
      const body = {
        contents: [{ role: 'user', parts: [{ text: chunk.text }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          },
        },
      };

      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => `${res.status}`);
        throw new Error(`Vertex TTS chunk failed (${res.status}): ${errBody}`);
      }

      const data = await res.json() as VertexGenerateContentResponse;
      const audio = extractVertexAudio(data);
      return audio ? Buffer.from(audio.data, 'base64') : Buffer.alloc(0);
    });
    const batchResults = await Promise.all(chunkPromises);
    results.push(...batchResults.filter(b => b.length > 0));
  }

  const validChunks = results;
  const combined = Buffer.concat(validChunks);
  const wavHeader = buildWavHeader(combined.length);

  return {
    audioContent: Buffer.concat([wavHeader, combined]),
    contentType: 'audio/wav',
    timeToFirstAudioMs: Date.now() - startedAt,
    responseChunkCount: validChunks.length,
    totalBytes: combined.length,
  };
};

const callGeminiTtsSynthesizeToWav = async (
  text: string,
  options: {
    voice: string;
    language: string;
    engine: 'VECTOR' | 'PRIME';
    speed: number;
    pitch: number;
    requestId?: string;
    multiSpeaker?: { speaker: string; voice: string }[];
  }
): Promise<{ audioContent: Buffer; contentType: string }> => {
  const result = await callGeminiTtsSynthesize(text, { ...options, outputFormat: 'wav' });
  const wavBytes = stripWavHeader(result.audioContent);
  const wavHeader = buildWavHeader(wavBytes.length);
  return { audioContent: Buffer.concat([wavHeader, wavBytes]), contentType: 'audio/wav' };
};

const parseModernizeRequest = (body: ReaderModernizeRequest | null): ReaderModernizeRequest | null => {
  if (!body || typeof body !== 'object') return null;
  const text = sanitizeText(body.text);
  const targetLanguage = sanitizeText(body.targetLanguage);
  if (!text || !targetLanguage) return null;
  return { text, targetLanguage };
};

const normalizeStudioRequest = (body: ReaderStudioSynthesizeRequest | null): ReaderStudioSynthesizeRequest | null => {
  if (!body || typeof body !== 'object') return null;
  const text = sanitizeText(body.text);
  if (!text) return null;
  return {
    mode: 'studio',
    text,
    requestId: String(body.requestId || '').trim() || undefined,
    language: String(body.language || DEFAULT_READER_LANGUAGE).trim() || DEFAULT_READER_LANGUAGE,
    voice: String(body.voice || DEFAULT_READER_VOICE).trim() || DEFAULT_READER_VOICE,
    engine: String(body.engine || 'VECTOR').trim() || 'VECTOR',
    speed: Number.isFinite(Number(body.speed)) ? Number(body.speed) : 1,
    pitch: Number.isFinite(Number(body.pitch)) ? Number(body.pitch) : 0,
    speakerConfigs: toSpeakerConfigs(body.speakerConfigs),
  };
};

const normalizeStudioLongTextRequest = (body: ReaderStudioSynthesizeRequest | null): ReaderStudioSynthesizeRequest | null => {
  const normalized = normalizeStudioRequest(body);
  if (!normalized) return null;
  if (normalized.text.length > MAX_STUDIO_LONG_TEXT_LENGTH) {
    return { ...normalized, text: normalized.text.slice(0, MAX_STUDIO_LONG_TEXT_LENGTH) };
  }
  return normalized;
};

const chunkStudioText = (text: string, hardCap: number = MAX_STUDIO_TEXT_LENGTH): string[] => {
  if (text.length <= STUDIO_CHUNK_TARGET) return [text];
  const sentences = text.split(SENTENCE_ENDINGS).filter(Boolean);
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if (sentence.length > hardCap) {
      if (current.trim()) { chunks.push(current.trim()); current = ''; }
      const words = sentence.split(/\s+/);
      let part = '';
      for (const word of words) {
        if ((part + ' ' + word).trim().length > STUDIO_CHUNK_TARGET && part.trim()) {
          chunks.push(part.trim());
          part = word;
        } else {
          part = part ? `${part} ${word}` : word;
        }
      }
      if (part.trim()) current = part.trim();
      continue;
    }
    if ((current + ' ' + sentence).trim().length > STUDIO_CHUNK_TARGET && current.trim()) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length > 0 ? chunks : [text.slice(0, hardCap)];
};

const planStudioTransport = (request: ReaderStudioSynthesizeRequest): StudioTtsTransportPlan => {
  const speakerConfigs = toSpeakerConfigs(request.speakerConfigs);
  const textBytes = getTextByteLength(request.text);
  if (speakerConfigs.length > 0) {
    return { mode: 'speaker-isolation', reason: 'multi-speaker-isolation', canUseBidi: false, chunkCount: 0, textBytes, inputChunks: [] };
  }
  try {
    const inputChunks = buildBidirectionalTextChunks(request.text, { maxBytesPerChunk: 32_000 });
    if (inputChunks.length <= 0) {
      return { mode: 'sync-fallback', reason: 'unsupported', canUseBidi: false, chunkCount: 0, textBytes, inputChunks: [] };
    }
    return { mode: 'bidi-single-voice', reason: 'single-voice', canUseBidi: true, chunkCount: inputChunks.length, textBytes, inputChunks };
  } catch {
    return { mode: 'sync-fallback', reason: 'payload-limit', canUseBidi: false, chunkCount: 0, textBytes, inputChunks: [] };
  }
};

const buildStudioTransportHeaders = (plan: StudioTtsTransportPlan, extras?: Record<string, string | number | undefined>): Record<string, string> => {
  const transport = plan.mode === 'speaker-isolation' ? 'speaker-isolation' : (plan.canUseBidi ? 'bidi' : 'sync-fallback');
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    'x-vf-tts-transport': transport,
    'x-vf-tts-fallback-reason': plan.reason,
  };
  if (plan.canUseBidi) {
    headers['x-vf-tts-bidi-chunks'] = String(plan.chunkCount);
  }
  Object.entries(extras || {}).forEach(([key, value]) => {
    if (typeof value === 'undefined') return;
    headers[key] = String(value);
  });
  return headers;
};

const logStudioTransportPlan = (phase: string, plan: StudioTtsTransportPlan, engine: string, details?: Record<string, unknown>): void => {
  const transport = plan.mode === 'speaker-isolation' ? 'speaker-isolation' : (plan.canUseBidi ? 'bidi' : 'sync-fallback');
  console.info(`[studio-tts] ${JSON.stringify({ phase, transport, reason: plan.reason, engine, textBytes: plan.textBytes, chunkCount: plan.chunkCount, ...(details || {}) })}`);
};

const translateWithVertex = async (
  text: string,
  targetLanguage: string
): Promise<string> => {
  const saJson = getVertexSaJson(getEnv());
  if (!saJson) throw new Error('Vertex text service is not configured.');
  const data = await callVertexGenerateContent(saJson, 'gemini-2.5-flash-lite', [
    { role: 'user', parts: [{ text: `Translate the following text to ${targetLanguage}. Return only the translation:\n\n${text}` }] },
  ], { temperature: 0.2, maxOutputTokens: 8192 });
  const translated = extractVertexText(data);
  if (!translated) throw new Error('Vertex returned empty translation.');
  return translated;
};

const modernizeReaderText = async (request: ReaderModernizeRequest): Promise<{ translatedText: string; model: string; style: string }> => {
  if (!isVertexTextConfigured()) throw new Error('Vertex text service is not configured.');
  const sourceText = sanitizeText(request.text);
  let targetLanguage = sanitizeText(request.targetLanguage);

  const langMap: Record<string, string> = {
    en: 'English',
    'en-us': 'English (US)',
    'en-gb': 'English (UK)',
    'en-au': 'English (Australia)',
    'en-ca': 'English (Canada)',
    'en-in': 'English (India)',
    hi: 'Hindi',
    'hi-latn': 'Hinglish',
    bn: 'Bengali',
    te: 'Telugu',
    mr: 'Marathi',
    ta: 'Tamil',
    ur: 'Urdu',
    gu: 'Gujarati',
    kn: 'Kannada',
    ml: 'Malayalam',
    pa: 'Punjabi',
    or: 'Odia',
    es: 'Spanish',
    fr: 'French',
    de: 'German',
    it: 'Italian',
    pt: 'Portuguese',
    'pt-br': 'Portuguese (Brazil)',
    ru: 'Russian',
    nl: 'Dutch',
    pl: 'Polish',
    sv: 'Swedish',
    da: 'Danish',
    fi: 'Finnish',
    no: 'Norwegian',
    uk: 'Ukrainian',
    el: 'Greek',
    cs: 'Czech',
    ro: 'Romanian',
    hu: 'Hungarian',
    bg: 'Bulgarian',
    hr: 'Croatian',
    sk: 'Slovak',
    sl: 'Slovenian',
    lt: 'Lithuanian',
    lv: 'Latvian',
    et: 'Estonian',
    is: 'Icelandic',
    ga: 'Irish',
    cy: 'Welsh',
    sq: 'Albanian',
    mk: 'Macedonian',
    sr: 'Serbian',
    bs: 'Bosnian',
    zh: 'Chinese (Simplified)',
    'zh-tw': 'Chinese (Traditional)',
    ja: 'Japanese',
    ko: 'Korean',
    th: 'Thai',
    vi: 'Vietnamese',
    id: 'Indonesian',
    ms: 'Malay',
    fil: 'Filipino',
    lo: 'Lao',
    my: 'Burmese',
    km: 'Khmer',
    ne: 'Nepali',
    si: 'Sinhala',
    ar: 'Arabic',
    he: 'Hebrew',
    fa: 'Persian',
    tr: 'Turkish',
    sw: 'Swahili',
    am: 'Amharic',
    ha: 'Hausa',
    yo: 'Yoruba',
    ig: 'Igbo',
    zu: 'Zulu',
    xh: 'Xhosa',
    af: 'Afrikaans',
    az: 'Azerbaijani',
    kk: 'Kazakh',
    uz: 'Uzbek',
    ka: 'Georgian',
    hy: 'Armenian',
    mn: 'Mongolian',
    ps: 'Pashto',
  };
  
  const targetLower = targetLanguage.toLowerCase();
  const mapped = langMap[targetLower];
  
  let mappedFromValue = '';
  for (const val of Object.values(langMap)) {
    if (val.toLowerCase() === targetLower) {
      mappedFromValue = val;
      break;
    }
  }

  if (!mapped && !mappedFromValue) {
    throw new Error(`Unsupported translation target language: ${targetLanguage}.`);
  }
  
  if (mapped) {
    targetLanguage = mapped;
  } else if (mappedFromValue) {
    targetLanguage = mappedFromValue;
  }

  const windows = buildSentenceAlignedCharWindows(sourceText, MODERNIZE_CHUNK_CHAR_CAP);
  const translatedParts: string[] = [];
  for (const window of windows) {
    const translated = await translateWithVertex(window.text, targetLanguage);
    translatedParts.push(translated.trim());
  }
  return { translatedText: translatedParts.join('\n\n').trim(), model: 'gemini-2.5-flash-lite', style: 'modern-audiobook' };
};

const sanitizeFileName = (value: string, fallback: string): string => {
  const safe = String(value || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return safe || fallback;
};

const uploadStudioAudioToDrive = async (payload: ReaderStudioExportDriveRequest): Promise<{ fileId: string; fileName: string; webViewLink?: string }> => {
  const boundary = `voiceflow_drive_${Math.random().toString(36).slice(2)}`;
  const mimeType = String(payload.mimeType || 'audio/mpeg').trim() || 'audio/mpeg';
  const fileName = sanitizeFileName(payload.fileName || `voiceflow-studio-${Date.now()}.mp3`, 'voiceflow-studio.mp3');
  const audioBytes = Buffer.from(payload.audioBase64, 'base64');
  const bodyParts = [
    `--${boundary}\r\n`,
    'Content-Type: application/json; charset=UTF-8\r\n\r\n',
    JSON.stringify({ name: fileName }),
    '\r\n',
    `--${boundary}\r\n`,
    `Content-Type: ${mimeType}\r\n\r\n`,
    audioBytes,
    '\r\n',
    `--${boundary}--`,
  ];
  const encoder = new TextEncoder();
  let totalLength = 0;
  const encodedParts = bodyParts.map(p => typeof p === 'string' ? encoder.encode(p) : p);
  for (const p of encodedParts) totalLength += p.byteLength;
  const body = new Uint8Array(totalLength);
  let offset = 0;
  for (const p of encodedParts) { body.set(p, offset); offset += p.byteLength; }
  const response = await fetch(`${DRIVE_UPLOAD_BASE}?uploadType=multipart&fields=id,name,webViewLink`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${payload.googleAccessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (!response.ok) {
    const message = await response.text().catch(() => `${response.status} ${response.statusText}`);
    throw new Error(message || 'Drive upload failed.');
  }
  const data = await response.json() as { id?: string; name?: string; webViewLink?: string };
  if (!data.id || !data.name) throw new Error('Drive upload returned an incomplete response.');
  return { fileId: data.id, fileName: data.name, ...(data.webViewLink ? { webViewLink: data.webViewLink } : {}) };
};

const executedSql = new Set<string>();
const pendingSql = new Map<string, Promise<void>>();

async function runMultiStatementSql(dbInstance: any, sqlString: string): Promise<void> {
  const normalized = sqlString.trim();
  if (executedSql.has(normalized)) return;

  if (pendingSql.has(normalized)) {
    return pendingSql.get(normalized)!;
  }

  const promise = (async () => {
    const statements = normalized
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0);
    console.log(`[runMultiStatementSql] Executing ${statements.length} statements...`);
    for (const stmt of statements) {
      await dbInstance.run(sql.raw(stmt));
    }
    executedSql.add(normalized);
    pendingSql.delete(normalized);
  })();

  pendingSql.set(normalized, promise);
  return promise;
}

let audioNovelSchemaEnsured = false;
const ensureAudioNovelSchema = async (dbInstance: any): Promise<void> => {
  if (audioNovelSchemaEnsured) return;
  await runMultiStatementSql(dbInstance, `
    CREATE TABLE IF NOT EXISTS audio_novel_jobs (
      id TEXT PRIMARY KEY NOT NULL,
      uid TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS audio_novel_jobs_uid_idx ON audio_novel_jobs(uid);
  `);
  audioNovelSchemaEnsured = true;
};

const readAudioNovelJob = async (dbInstance: any, jobId: string, uid: string): Promise<Record<string, unknown> | null> => {
  const row = await dbInstance.select({ payloadJson: audioNovelJobs.payloadJson })
    .from(audioNovelJobs)
    .where(and(eq(audioNovelJobs.id, jobId), eq(audioNovelJobs.uid, uid)))
    .get();
  if (!row?.payloadJson) return null;
  try { return JSON.parse(row.payloadJson); } catch { return null; }
};

const writeAudioNovelJob = async (dbInstance: any, jobId: string, uid: string, record: Record<string, unknown>): Promise<void> => {
  await dbInstance.insert(audioNovelJobs).values({
    id: jobId,
    uid,
    payloadJson: JSON.stringify(record),
    createdAt: (record.createdAt as string) || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }).onConflictDoUpdate({
    target: audioNovelJobs.id,
    set: {
      uid,
      payloadJson: JSON.stringify(record),
      updatedAt: new Date().toISOString(),
    },
  }).run();
};

let studioSchemaEnsured = false;
const ensureStudioSchema = async (dbInstance: any): Promise<void> => {
  if (studioSchemaEnsured) return;
  await runMultiStatementSql(dbInstance, `
    CREATE TABLE IF NOT EXISTS studio_generations (
      id TEXT PRIMARY KEY NOT NULL,
      uid TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS studio_generations_uid_idx ON studio_generations (uid);
    CREATE TABLE IF NOT EXISTS studio_sessions (
      id TEXT PRIMARY KEY NOT NULL,
      uid TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS studio_sessions_uid_idx ON studio_sessions (uid);
    CREATE TABLE IF NOT EXISTS studio_character_presets (
      id TEXT PRIMARY KEY NOT NULL,
      uid TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS studio_character_presets_uid_idx ON studio_character_presets (uid);
  `);
  studioSchemaEnsured = true;
};

async function recordTokenUsage(uid: string, charCount: number): Promise<void> {
  if (charCount <= 0) return;
  const monthKey = new Date().toISOString().slice(0, 7);
  await db.insert(monthlyTokens).values({ uid, month: monthKey, used: charCount })
    .onConflictDoUpdate({
      target: [monthlyTokens.uid, monthlyTokens.month],
      set: { used: sql`used + ${charCount}` },
    }).run();
}

export const loader = apiHandler(async (request, user) => {
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const pathname = url.pathname;

  // GET /api/v2/studio/tts/engines/status
  if (pathname === '/api/v2/studio/tts/engines/status') {
    try {
      const requestedEngine = String(url.searchParams.get('engine') || 'all').trim().toUpperCase();
      const engines: Record<string, unknown> = {
        VECTOR: buildNativeStudioEngineStatus(request, 'VECTOR'),
        PRIME: buildNativeStudioEngineStatus(request, 'PRIME'),
      };
      const headers = {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600'
      };
      if (requestedEngine === 'VECTOR' || requestedEngine === 'PRIME') {
        return Response.json({ ok: true, requestedEngine, engines: { [requestedEngine]: engines[requestedEngine] }, fetchedAt: nowIso(), generatedAtMs: Date.now() }, { headers });
      }
      return Response.json({ ok: true, requestedEngine: 'all', engines, fetchedAt: nowIso(), generatedAtMs: Date.now() }, { headers });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Runtime status unavailable.';
      const status = message.toLowerCase().includes('missing authorization') ? 401 : 500;
      return Response.json({ error: message }, { status });
    }
  }

  // GET /api/v2/studio/tts/novel/jobs/:jobId
  const matchNovelJob = pathname.match(/^\/api\/v2\/studio\/tts\/novel\/jobs\/([^\/]+)$/);
  if (matchNovelJob) {
    const jobId = matchNovelJob[1]!;
    try {
      await ensureAudioNovelSchema(db);
      const record = await readAudioNovelJob(db, jobId, user.uid);
      if (!record || record.ownerUid !== user.uid) return Response.json({ error: 'Audio novel job not found.' }, { status: 404 });
      
      const headers = {
        'Cache-Control': 'private, s-maxage=30, stale-while-revalidate=120'
      };
      return Response.json({
        jobId,
        status: record.status || 'queued',
        cacheHit: record.status === 'completed' && (record as Record<string, unknown>).result != null,
        ...((record as Record<string, unknown>).result ? { result: (record as Record<string, unknown>).result } : {}),
        ...((record as Record<string, unknown>).error ? { error: (record as Record<string, unknown>).error } : {}),
      }, { headers });
    } catch (error) {
      return Response.json({ error: 'Audio novel job not found.' }, { status: 404 });
    }
  }

  return Response.json({ error: "Not Found" }, { status: 404 });
}, { rateLimitType: 'general' });

export const action = apiHandler(async (request, user) => {
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const pathname = url.pathname;

  if (request.method !== 'POST') {
    return Response.json({ error: "Method Not Allowed" }, { status: 405 });
  }

  // POST /api/v2/studio/tts/synthesize
  if (pathname === '/api/v2/studio/tts/synthesize') {
    try {
      const body = normalizeStudioRequest(await request.json().catch(() => null));
      if (!body) return Response.json({ error: 'text is required.' }, { status: 400 });

      const engine = normalizeStudioEngine(body.engine);
      const plan = planStudioTransport(body);
      logStudioTransportPlan('plan', plan, engine);

      if (plan.mode === 'speaker-isolation') {
        if (!isCloudTtsConfigured()) return Response.json({ error: 'Cloud TTS service is not configured.' }, { status: 503 });
        const speakerConfigs = toSpeakerConfigs(body.speakerConfigs);
        if (speakerConfigs.length <= 0) return Response.json({ error: 'speakerConfigs are required for speaker isolation synthesis.' }, { status: 400 });
        if (body.text.length > MAX_STUDIO_TEXT_LENGTH) return Response.json({ error: `text exceeds ${MAX_STUDIO_TEXT_LENGTH} character limit.` }, { status: 400 });
        const result = await callGeminiTtsSynthesizeToWav(body.text, {
          voice: body.voice || '', language: body.language || '', engine, speed: body.speed || 1.0, pitch: body.pitch || 0, requestId: body.requestId, multiSpeaker: speakerConfigs,
        });
        const vfResult = await deductVfFromBalance(db, user.uid, body.text.length, engine);
        if (!vfResult.success) {
          return Response.json({ error: 'Insufficient VF balance', vfCost: vfResult.vfCost, remainingVf: vfResult.remainingVf }, { status: 402 });
        }
        await recordTokenUsage(user.uid, body.text.length);
        return new Response(result.audioContent, {
          headers: {
            'Content-Type': 'audio/wav',
            'Content-Length': String(result.audioContent.length),
            ...buildStudioTransportHeaders(plan, { 'x-vf-tts-speaker-count': speakerConfigs.length }),
          },
        });
      }

      if (!plan.canUseBidi) {
        if (!isCloudTtsConfigured()) return Response.json({ error: 'Cloud TTS service is not configured.' }, { status: 503 });
        if (body.text.length > MAX_STUDIO_TEXT_LENGTH) return Response.json({ error: `text exceeds ${MAX_STUDIO_TEXT_LENGTH} character limit.` }, { status: 400 });
        const result = await callGeminiTtsSynthesize(body.text, {
          voice: body.voice || '', language: body.language || '', engine, speed: body.speed || 1.0, pitch: body.pitch || 0, outputFormat: 'mp3', requestId: body.requestId,
        });
        const vfResult = await deductVfFromBalance(db, user.uid, body.text.length, engine);
        if (!vfResult.success) {
          return Response.json({ error: 'Insufficient VF balance', vfCost: vfResult.vfCost, remainingVf: vfResult.remainingVf }, { status: 402 });
        }
        await recordTokenUsage(user.uid, body.text.length);
        return new Response(result.audioContent, {
          headers: {
            'Content-Type': result.contentType,
            'Content-Length': String(result.audioContent.length),
            ...buildStudioTransportHeaders(plan),
          },
        });
      }

      try {
        const result = await callGeminiTtsBidiToWav(body.text, {
          voice: body.voice || '', language: body.language || '', engine, speed: body.speed || 1.0, prompt: STUDIO_BIDI_STREAM_PROMPT, inputChunks: plan.inputChunks, requestId: body.requestId,
        });
        const vfResult = await deductVfFromBalance(db, user.uid, body.text.length, engine);
        if (!vfResult.success) {
          return Response.json({ error: 'Insufficient VF balance', vfCost: vfResult.vfCost, remainingVf: vfResult.remainingVf }, { status: 402 });
        }
        await recordTokenUsage(user.uid, body.text.length);
        return new Response(result.audioContent, {
          headers: {
            'Content-Type': result.contentType,
            'Content-Length': String(result.audioContent.length),
            ...buildStudioTransportHeaders(plan, { 'x-vf-tts-bidi-response-chunks': result.responseChunkCount }),
          },
        });
      } catch (error) {
        const fallbackPlan: StudioTtsTransportPlan = { ...plan, mode: 'sync-fallback', reason: 'bidi-error', canUseBidi: false };
        logStudioTransportPlan('result', fallbackPlan, engine, { fallbackReason: 'bidi-error', error: error instanceof Error ? error.message : String(error) });
        if (!isCloudTtsConfigured()) return Response.json({ error: 'Cloud TTS service is not configured.' }, { status: 503 });
        const result = await callGeminiTtsSynthesize(body.text, {
          voice: body.voice || '', language: body.language || '', engine, speed: body.speed || 1.0, pitch: body.pitch || 0, outputFormat: 'mp3', requestId: body.requestId,
        });
        const vfResult = await deductVfFromBalance(db, user.uid, body.text.length, engine);
        if (!vfResult.success) {
          return Response.json({ error: 'Insufficient VF balance', vfCost: vfResult.vfCost, remainingVf: vfResult.remainingVf }, { status: 402 });
        }
        await recordTokenUsage(user.uid, body.text.length);
        return new Response(result.audioContent, {
          headers: {
            'Content-Type': result.contentType,
            'Content-Length': String(result.audioContent.length),
            ...buildStudioTransportHeaders(fallbackPlan),
          },
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Studio synthesis failed.';
      const status = String(message).toLowerCase().includes('missing authorization') || String(message).toLowerCase().includes('firebase') ? 401 : 500;
      return Response.json({ error: message }, { status });
    }
  }

  // POST /api/v2/studio/tts/stream
  if (pathname === '/api/v2/studio/tts/stream') {
    try {
      if (!isCloudTtsConfigured()) return Response.json({ error: 'Cloud TTS service is not configured.' }, { status: 503 });
      const body = normalizeStudioLongTextRequest(await request.json().catch(() => null));
      if (!body) return Response.json({ error: 'text is required.' }, { status: 400 });

      const engine = parseStudioEngine(body.engine);
      if (!engine || !VALID_ENGINES.has(engine)) return Response.json({ error: 'Invalid engine. Use VECTOR or PRIME.' }, { status: 400 });
      const plan = planStudioTransport(body);
      logStudioTransportPlan('plan', plan, engine);
      const encoder = new TextEncoder();

      const vfResult = await deductVfFromBalance(db, user.uid, body.text.length, engine);
      if (!vfResult.success) {
        return Response.json({ error: 'Insufficient VF balance', vfCost: vfResult.vfCost, remainingVf: vfResult.remainingVf }, { status: 402 });
      }
      await recordTokenUsage(user.uid, body.text.length);

      const stream = new ReadableStream({
        async start(controller) {
          try {
            if (plan.mode === 'speaker-isolation') {
              const speakerConfigs = toSpeakerConfigs(body.speakerConfigs);
              if (speakerConfigs.length <= 0) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'error', message: 'speakerConfigs are required for speaker-isolation stream requests.', ...(body.requestId ? { requestId: body.requestId } : {}) })}\n\n`));
                controller.close();
                return;
              }
              const result = await callGeminiTtsSynthesizeToWav(body.text, {
                voice: body.voice || '', language: body.language || '', engine, speed: body.speed || 1.0, pitch: body.pitch || 0, requestId: body.requestId, multiSpeaker: speakerConfigs,
              });
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'chunk', index: 0, total: 1, audioBase64: result.audioContent.toString('base64'), contentType: 'audio/wav', engine, lineCount: speakerConfigs.length, speakerCount: speakerConfigs.length, ...(body.requestId ? { requestId: body.requestId } : {}) })}\n\n`));
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'done', totalChunks: 1, engine, ...(body.requestId ? { requestId: body.requestId } : {}) })}\n\n`));
            } else if (plan.canUseBidi) {
              let emittedChunkCount = 0;
              try {
                const concurrency = 3;
                const activePromises: Promise<{ index: number, auResult: { audioContent: Buffer; contentType: string }, charCount: number }>[] = [];
                let currentIndex = 0;

                for (let i = 0; i < plan.inputChunks.length; i++) {
                  while (activePromises.length < concurrency && currentIndex < plan.inputChunks.length) {
                    const chunkIndex = currentIndex;
                    const chunk = plan.inputChunks[chunkIndex];
                    if (chunk) {
                      const p = callGeminiTtsSynthesizeToWav(chunk.text, {
                        voice: body.voice || '', language: body.language || '', engine, speed: body.speed || 1.0, pitch: body.pitch || 0, requestId: body.requestId,
                      }).then(auResult => ({ index: chunkIndex, auResult, charCount: chunk.charCount }));
                      activePromises.push(p);
                    }
                    currentIndex++;
                  }

                  const result = await activePromises.shift();
                  if (result) {
                    controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'chunk', index: result.index, total: plan.inputChunks.length, audioBase64: result.auResult.audioContent.toString('base64'), contentType: 'audio/wav', engine, charCount: result.charCount, ...(body.requestId ? { requestId: body.requestId } : {}) })}\n\n`));
                    emittedChunkCount++;
                  }
                }
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'done', totalChunks: emittedChunkCount, engine, ...(body.requestId ? { requestId: body.requestId } : {}) })}\n\n`));
              } catch (error) {
                const message = error instanceof Error ? error.message : 'Bidi stream failed.';
                if (emittedChunkCount <= 0) {
                  const fallbackPlan: StudioTtsTransportPlan = { ...plan, mode: 'sync-fallback', reason: 'bidi-error', canUseBidi: false };
                  const chunks = chunkStudioText(sanitizeInput(body.text));
                  for (let index = 0; index < chunks.length; index += 1) {
                    const chunk = chunks[index];
                    if (!chunk) continue;
                    try {
                      const auResult = await callGeminiTtsSynthesizeToWav(chunk, {
                        voice: body.voice || '', language: body.language || '', engine, speed: body.speed || 1.0, pitch: body.pitch || 0, requestId: body.requestId,
                      });
                      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'chunk', index, total: chunks.length, audioBase64: auResult.audioContent.toString('base64'), contentType: 'audio/wav', engine, charCount: chunk.length, ...(body.requestId ? { requestId: body.requestId } : {}) })}\n\n`));
                    } catch (chunkError) {
                      const chunkMsg = chunkError instanceof Error ? chunkError.message : 'Chunk synthesis failed.';
                      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'error', message: chunkMsg, chunkIndex: index, ...(body.requestId ? { requestId: body.requestId } : {}) })}\n\n`));
                      return;
                    }
                  }
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'done', totalChunks: chunks.length, engine, ...(body.requestId ? { requestId: body.requestId } : {}) })}\n\n`));
                } else {
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'error', message, ...(body.requestId ? { requestId: body.requestId } : {}) })}\n\n`));
                }
              }
            } else {
              const chunks = chunkStudioText(sanitizeInput(body.text));
              for (let index = 0; index < chunks.length; index += 1) {
                const chunk = chunks[index];
                if (!chunk) continue;
                try {
                  const auResult = await callGeminiTtsSynthesizeToWav(chunk, {
                    voice: body.voice || '', language: body.language || '', engine, speed: body.speed || 1.0, pitch: body.pitch || 0, requestId: body.requestId,
                  });
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'chunk', index, total: chunks.length, audioBase64: auResult.audioContent.toString('base64'), contentType: 'audio/wav', engine, charCount: chunk.length, ...(body.requestId ? { requestId: body.requestId } : {}) })}\n\n`));
                } catch (chunkError) {
                  const chunkMsg = chunkError instanceof Error ? chunkError.message : 'Chunk synthesis failed.';
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'error', message: chunkMsg, chunkIndex: index, ...(body.requestId ? { requestId: body.requestId } : {}) })}\n\n`));
                  return;
                }
              }
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'done', totalChunks: chunks.length, engine, ...(body.requestId ? { requestId: body.requestId } : {}) })}\n\n`));
            }
            controller.close();
          } catch (streamError) {
            const message = streamError instanceof Error ? streamError.message : 'Stream failed.';
            try {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'error', message, ...(body.requestId ? { requestId: body.requestId } : {}) })}\n\n`));
              controller.close();
            } catch {}
          }
        },
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream',
          ...buildStudioTransportHeaders(plan),
          'Cache-Control': 'no-cache, no-store',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'TTS stream failed.';
      const status = String(message).toLowerCase().includes('missing authorization') || String(message).toLowerCase().includes('firebase') ? 401 : 500;
      return Response.json({ error: message }, { status });
    }
  }

  // POST /api/v2/studio/tts/engines/activate
  if (pathname === '/api/v2/studio/tts/engines/activate') {
    try {
      const body = await request.json().catch(() => ({}));
      const engine = normalizeStudioEngine(body?.engine);
      const configured = isCloudTtsConfigured();
      return Response.json({
        ok: true,
        engine,
        runtimeLabel: buildEngineRuntimeLabel(engine),
        storagePolicy: 'ephemeral',
        state: configured ? 'online' : 'not_configured',
        detail: configured
          ? 'Native studio TTS is active without a separate runtime warmup.'
          : 'Cloud TTS service is not configured.',
        healthUrl: buildNativeStudioEngineHealthUrl(request, engine),
        gpuMode: false,
        commandOutput: configured ? 'native_studio_noop' : 'native_studio_unconfigured',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Runtime activation failed.';
      const status = message.toLowerCase().includes('missing authorization') ? 401 : 500;
      return Response.json({ error: message }, { status });
    }
  }

  // POST /api/v2/studio/tts/novel/jobs
  if (pathname === '/api/v2/studio/tts/novel/jobs') {
    try {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return Response.json({ error: 'Invalid audio novel request.' }, { status: 400 });
      const payload = body as Record<string, unknown>;
      const bookId = String(payload.bookId || '').trim();
      const text = String(payload.text || '').trim();
      if (!bookId || !text) return Response.json({ error: 'Invalid audio novel request.' }, { status: 400 });

      const sanitizeOptional = (value: unknown): string | undefined => {
        const safe = String(value || '').trim();
        return safe || undefined;
      };

      const normalized = {
        mode: 'novel' as const,
        bookId,
        ...(sanitizeOptional(payload.chapterId) ? { chapterId: sanitizeOptional(payload.chapterId) } : {}),
        text,
        ...(sanitizeOptional(payload.language) ? { language: sanitizeOptional(payload.language) } : {}),
        ...(sanitizeOptional(payload.targetLanguage) ? { targetLanguage: sanitizeOptional(payload.targetLanguage) } : {}),
        ...(sanitizeOptional(payload.voice) ? { voice: sanitizeOptional(payload.voice) } : {}),
        ...(sanitizeOptional(payload.engine) ? { engine: sanitizeOptional(payload.engine) } : {}),
        ...(sanitizeOptional(payload.style) ? { style: sanitizeOptional(payload.style) } : {}),
        ...(Number.isFinite(Number(payload.speed)) ? { speed: Number(payload.speed) } : {}),
        ...(Number.isFinite(Number(payload.pitch)) ? { pitch: Number(payload.pitch) } : {}),
        ...(Array.isArray(payload.speakerConfigs) ? { speakerConfigs: toSpeakerConfigs(payload.speakerConfigs) } : {}),
      };

      const fingerprint = createHash('sha256').update([user.uid, normalized.bookId, (normalized as Record<string, unknown>).chapterId || '', (normalized as Record<string, unknown>).targetLanguage || '', (normalized as Record<string, unknown>).voice || '', normalized.text].join('|')).digest('hex');
      const jobId = `audio-novel_${fingerprint.slice(0, 24)}`;

      await ensureAudioNovelSchema(db);

      const existing = await readAudioNovelJob(db, jobId, user.uid);
      if (existing) {
        return Response.json({
          jobId,
          status: existing.status || 'queued',
          cacheHit: existing.status === 'completed' && (existing as Record<string, unknown>).result != null,
          ...((existing as Record<string, unknown>).result ? { result: (existing as Record<string, unknown>).result } : {}),
          ...((existing as Record<string, unknown>).error ? { error: (existing as Record<string, unknown>).error } : {}),
        });
      }

      const now = new Date().toISOString();
      const newRecord = {
        id: jobId,
        domain: 'audioNovel',
        status: 'queued',
        ownerUid: user.uid,
        payload: normalized,
        createdAt: now,
        updatedAt: now,
      };
      await writeAudioNovelJob(db, jobId, user.uid, newRecord as unknown as Record<string, unknown>);

      queueMicrotask(async () => {
        try {
          const running = { ...newRecord, status: 'running', startedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
          await writeAudioNovelJob(db, jobId, user.uid, running as unknown as Record<string, unknown>);
          const hash = createHash('md5').update(normalized.text).digest('hex');
          const audioKey = `audio/${normalized.bookId}/${(normalized as Record<string, unknown>).chapterId || hash}/${hash}.mp3`;
          const existingAudioObj = await readR2Object(audioKey).catch(() => null);
          const existingAudio = existingAudioObj ? existingAudioObj.body : null;
          if (existingAudio) {
            const completed = { ...running, status: 'completed' as const, result: { generated: true, cacheStatus: 'hit', source: 'r2', storage: 'r2', engine: 'VECTOR' }, completedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
            await writeAudioNovelJob(db, jobId, user.uid, completed as unknown as Record<string, unknown>);
          } else {
            const result = await callGeminiTtsSynthesize(normalized.text, { voice: sanitizeOptional(payload.voice) || DEFAULT_READER_VOICE, language: DEFAULT_READER_LANGUAGE, engine: 'VECTOR', speed: 1, pitch: 0, outputFormat: 'mp3' });
            const vfResult = await deductVfFromBalance(db, user.uid, normalized.text.length, 'VECTOR');
            if (!vfResult.success) {
              throw new Error('Insufficient VF balance');
            }
            await recordTokenUsage(user.uid, normalized.text.length);
            await writeR2Object(audioKey, result.audioContent, 'audio/mpeg');
            const completed = { ...running, status: 'completed' as const, result: { generated: true, cacheStatus: 'generated', source: 'generated', storage: 'r2', engine: 'VECTOR', audioKey, hash }, completedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
            await writeAudioNovelJob(db, jobId, user.uid, completed as unknown as Record<string, unknown>);
          }
        } catch (err) {
          const failed = { ...newRecord, status: 'failed' as const, error: err instanceof Error ? err.message : String(err), updatedAt: new Date().toISOString() };
          await writeAudioNovelJob(db, jobId, user.uid, failed as unknown as Record<string, unknown>);
        }
      });

      return Response.json({ jobId, status: 'queued', cacheHit: false });
    } catch (error) {
      return Response.json({ error: 'Invalid audio novel request.' }, { status: 400 });
    }
  }

  // POST /api/v2/studio/translate/modernize
  if (pathname === '/api/v2/studio/translate/modernize') {
    try {
      const body = parseModernizeRequest(await request.json().catch(() => null));
      if (!body) return Response.json({ error: 'text and targetLanguage are required.' }, { status: 400 });
      const result = await modernizeReaderText(body);
      return Response.json({
        translatedText: result.translatedText,
        model: result.model,
        style: result.style,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Translation failed.';
      return Response.json({ error: message }, { status: 500 });
    }
  }

  // POST /api/v2/studio/tts/export/drive
  if (pathname === '/api/v2/studio/tts/export/drive') {
    try {
      let payload: ReaderStudioExportDriveRequest | null = null;
      const contentType = String(request.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('multipart/form-data')) {
        const formData = await request.formData();
        const file = formData.get('file');
        const googleAccessToken = String(formData.get('googleAccessToken') || '').trim();
        const fileName = String(formData.get('fileName') || '').trim();
        if (!(file instanceof File) || !googleAccessToken) {
          return Response.json({ error: 'file and googleAccessToken are required.' }, { status: 400 });
        }
        const bytes = Buffer.from(await file.arrayBuffer());
        payload = {
          fileName: fileName || file.name,
          mimeType: file.type || 'audio/mpeg',
          googleAccessToken,
          audioBase64: bytes.toString('base64'),
        };
      } else {
        const body = await request.json().catch(() => null) as ReaderStudioExportDriveRequest | null;
        if (!body) return Response.json({ error: 'Invalid request body.' }, { status: 400 });
        payload = {
          fileName: body.fileName,
          mimeType: body.mimeType,
          googleAccessToken: String(body.googleAccessToken || '').trim(),
          audioBase64: String(body.audioBase64 || '').trim(),
        };
      }
      if (!payload) {
        return Response.json({ error: 'Invalid request payload.' }, { status: 400 });
      }
      if (!payload.googleAccessToken || !payload.audioBase64) {
        return Response.json({ error: 'googleAccessToken and audio are required.' }, { status: 400 });
      }
      const result = await uploadStudioAudioToDrive(payload);
      return Response.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Drive export failed.';
      const status = message.toLowerCase().includes('missing firebase bearer token') ? 401 : 500;
      return Response.json({ error: message }, { status });
    }
  }

  // POST /api/v2/studio/tts/download/watermark
  if (pathname === '/api/v2/studio/tts/download/watermark') {
    try {
      const body = await request.json().catch(() => null) as { audioBase64: string; engine?: string; voiceId?: string } | null;
      if (!body || !body.audioBase64) {
        return Response.json({ error: 'audioBase64 is required.' }, { status: 400 });
      }
      const rawBase64 = String(body.audioBase64 || '').trim();
      const engine = String(body.engine || 'VECTOR').trim();
      const voiceId = String(body.voiceId || 'default').trim();
      const audioBuf = Buffer.from(rawBase64, 'base64');
      const requestId = crypto.randomUUID();

      // Apply audible brand tone
      let processed: ArrayBuffer = applyAudibleBrandTone(audioBuf.buffer.slice(audioBuf.byteOffset, audioBuf.byteOffset + audioBuf.byteLength));
      // Apply metadata watermark with forensic fingerprint
      processed = applyMetadataWatermark(processed, {
        uid: user.uid,
        gen: requestId,
        ts: Date.now(),
        engine,
        voice: voiceId,
      });

      const resultBuf = Buffer.from(processed);
      return new Response(resultBuf, {
        headers: {
          'Content-Type': 'audio/wav',
          'Content-Disposition': 'attachment; filename="vflow-audio.wav"',
          'Content-Length': String(resultBuf.length),
          'Cache-Control': 'no-store',
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Watermark processing failed.';
      return Response.json({ error: message }, { status: 500 });
    }
  }

  return Response.json({ error: "Not Found" }, { status: 404 });
}, { rateLimitType: 'tts', enforceTokenLimit: true });
