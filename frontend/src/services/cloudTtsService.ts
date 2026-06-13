/**
 * Cloud TTS Service
 *
 * Rewired to use Vertex AI REST API instead of the gRPC-based
 * @google-cloud/text-to-speech SDK. All TTS calls now go through
 * `vertexAiRest.ts` which supports 3 GCP projects, per-region RPM
 * monitoring, and automatic failover.
 *
 * All public types and function signatures are preserved so existing
 * callers work without changes.
 *
 * All binary buffers are typed as `Uint8Array` so the same code runs on
 * Cloudflare Workers without the `nodejs_compat` flag. The public result
 * types still expose the value as `Uint8Array` (which `Buffer` extends in
 * Node.js / `nodejs_compat`); existing callers that keep using Buffer-typed
 * variables will work because the underlying data is a Uint8Array view.
 */

import { vertexAi } from './vertexAiRest';
import { allocUint8, concatUint8Arrays, toUint8Array } from '../server/bytes';
import { normalizeTtsLanguageCode } from './synthesisContractService';

export type TtsEngine = 'VECTOR' | 'PRIME' | 'PRIME_V2';
export type CloudTtsOutputFormat = 'wav' | 'mp3' | 'ogg';

export interface CloudTtsSynthesizeParams {
  text: string;
  requestId?: string | undefined;
  voice?: string | undefined;
  engine: TtsEngine;
  language?: string | undefined;
  speed?: number | undefined;
  pitch?: number | undefined;
  multiSpeaker?: Array<{ speaker: string; voice: string }> | undefined;
  outputFormat?: CloudTtsOutputFormat | undefined;
}

export interface CloudTtsSynthesizeResult {
  audioContent: Uint8Array;
  contentType: string;
  model: string;
  projectId: string;
  provider: 'gemini-tts';
}

export interface CloudTtsBidiInputChunk {
  index: number;
  text: string;
  charCount: number;
  byteCount: number;
}

export interface CloudTtsBidiChunk {
  index: number;
  pcmBuffer: Uint8Array;
  wavBuffer: Uint8Array;
}

export interface CloudTtsBidiStreamParams {
  text: string;
  requestId?: string | undefined;
  voice?: string | undefined;
  engine: TtsEngine;
  language?: string | undefined;
  speed?: number | undefined;
  prompt?: string | undefined;
  inputChunks?: CloudTtsBidiInputChunk[] | undefined;
  onChunk?: ((chunk: CloudTtsBidiChunk) => void | Promise<void>) | undefined;
}

export interface CloudTtsBidiStreamResult {
  pcmChunks: Uint8Array[];
  wavChunks: Uint8Array[];
  inputChunks: CloudTtsBidiInputChunk[];
  responseChunkCount: number;
  totalBytes: number;
  timeToFirstAudioMs: number;
  model: string;
  projectId: string;
  provider: 'gemini-tts';
}

export interface CloudTtsBidiSynthesizeResult extends CloudTtsBidiStreamResult {
  audioContent: Uint8Array;
  contentType: string;
}

const MAX_TEXT_LENGTH = 50000;
const DEFAULT_LANGUAGE = 'en-US';
const DEFAULT_GEMINI_VOICE = 'Kore';
const DEFAULT_BIDI_PROMPT = 'Read the following in a clean, natural audiobook style with steady pacing.';
const PCM_SAMPLE_RATE_HZ = 24_000;
const PCM_BYTES_PER_SAMPLE = 2;
const PCM_CHANNEL_COUNT = 1;
const MULTI_SPEAKER_SYNC_REQUEST_CAP = 10;
// Keep bidi payloads comfortably below the documented Gemini TTS request byte limits.
const CLOUD_TTS_BIDI_TEXT_BYTE_CAP = 3_500;
const CLOUD_TTS_BIDI_CLIENT_POOL_SIZE = 10;

const GEMINI_VOICE_NAMES = new Set([
  'Achernar', 'Achird', 'Algenib', 'Algieba', 'Alnilam', 'Aoede', 'Autonoe',
  'Callirrhoe', 'Charon', 'Despina', 'Enceladus', 'Erinome', 'Fenrir', 'Gacrux',
  'Iapetus', 'Kore', 'Laomedeia', 'Leda', 'Orus', 'Puck', 'Pulcherrima',
  'Rasalgethi', 'Sadachbia', 'Sadaltager', 'Schedar', 'Sulafat', 'Umbriel',
  'Vindemiatrix', 'Zephyr', 'Zubenelgenubi',
]);

const SENTENCE_PATTERN = /[^.!?\n\u0964\u0965]+[.!?\u0964\u0965]?/g;
const PHRASE_PATTERN = /[^,;:\n]+[,;:]?/g;

const textEncoder = new TextEncoder();

const sanitizeText = (text: string): string => (
  String(text || '')
    .replace(/["`${}]/g, '')
    .trim()
    .slice(0, MAX_TEXT_LENGTH)
);

const sanitizeBidiText = (text: string): string => (
  String(text || '')
    .replace(/\r/g, '\n')
    .replace(/["`${}]/g, '')
    .trim()
);

const clamp = (value: number, min: number, max: number): number => (
  Math.min(max, Math.max(min, value))
);

const getByteLength = (value: string): number => textEncoder.encode(String(value || '')).length;

const resolveAudioEncoding = (format?: CloudTtsOutputFormat): {
  audioEncoding: 'LINEAR16' | 'MP3' | 'OGG_OPUS';
  contentType: string;
} => {
  const normalized = String(format || 'wav').trim().toLowerCase();
  if (normalized === 'mp3') {
    return { audioEncoding: 'MP3', contentType: 'audio/mpeg' };
  }
  if (normalized === 'ogg') {
    return { audioEncoding: 'OGG_OPUS', contentType: 'audio/ogg' };
  }
  return { audioEncoding: 'LINEAR16', contentType: 'audio/wav' };
};

const normalizeTtsEngine = (rawValue: string): TtsEngine => {
  const token = String(rawValue || '').trim().toLowerCase();
  if (token === 'prime_v2' || token === 'primev2') {
    return 'PRIME_V2';
  }
  if (token === 'prime') {
    return 'PRIME';
  }
  return 'VECTOR';
};

const normalizeGeminiVoice = (voiceName?: string): string => {
  const raw = String(voiceName || '').trim();
  if (!raw) return DEFAULT_GEMINI_VOICE;
  const normalized = raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
  return GEMINI_VOICE_NAMES.has(normalized) ? normalized : DEFAULT_GEMINI_VOICE;
};

const buildLinear16WavHeader = (dataLength: number): Uint8Array => {
  const header = allocUint8(44);
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  const blockAlign = PCM_CHANNEL_COUNT * PCM_BYTES_PER_SAMPLE;
  const byteRate = PCM_SAMPLE_RATE_HZ * blockAlign;
  writeAsciiInto(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeAsciiInto(view, 8, 'WAVE');
  writeAsciiInto(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, PCM_CHANNEL_COUNT, true);
  view.setUint32(24, PCM_SAMPLE_RATE_HZ, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAsciiInto(view, 36, 'data');
  view.setUint32(40, dataLength, true);
  return header;
};

const writeAsciiInto = (view: DataView, offset: number, text: string): void => {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
};

export const buildLinear16WavBuffer = (pcmBuffer: Uint8Array): Uint8Array => {
  const safe = toUint8Array(pcmBuffer);
  return concatUint8Arrays([buildLinear16WavHeader(safe.byteLength), safe]);
};

export const aggregateLinear16PcmToWav = (pcmChunks: Uint8Array[]): Uint8Array => {
  const safeChunks = pcmChunks
    .map((chunk) => toUint8Array(chunk))
    .filter((chunk) => chunk.byteLength > 0);
  const pcm = concatUint8Arrays(safeChunks);
  return buildLinear16WavBuffer(pcm);
};

const splitWithPattern = (text: string, pattern: RegExp): string[] => {
  const matches = String(text || '').match(pattern);
  if (!matches || matches.length === 0) {
    const trimmed = String(text || '').trim();
    return trimmed ? [trimmed] : [];
  }
  return matches.map((item) => item.trim()).filter(Boolean);
};

const splitWordByByteLimit = (word: string, maxBytes: number): string[] => {
  const safeWord = String(word || '').trim();
  if (!safeWord) return [];
  if (getByteLength(safeWord) <= maxBytes) return [safeWord];

  const units = Array.from(safeWord);
  const output: string[] = [];
  let current = '';

  for (const unit of units) {
    const candidate = `${current}${unit}`;
    if (current && getByteLength(candidate) > maxBytes) {
      output.push(current);
      current = unit;
      continue;
    }
    current = candidate;
  }

  if (current) output.push(current);
  return output;
};

const splitOversizedByWords = (text: string, maxBytes: number): string[] => {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const output: string[] = [];
  let current = '';

  for (const word of words) {
    const safeWord = word.trim();
    if (!safeWord) continue;

    if (getByteLength(safeWord) > maxBytes) {
      if (current) {
        output.push(current);
        current = '';
      }
      output.push(...splitWordByByteLimit(safeWord, maxBytes));
      continue;
    }

    const candidate = current ? `${current} ${safeWord}` : safeWord;
    if (current && getByteLength(candidate) > maxBytes) {
      output.push(current);
      current = safeWord;
      continue;
    }
    current = candidate;
  }

  if (current) output.push(current);
  return output;
};

export const buildBidirectionalTextChunks = (
  text: string,
  options?: {
    maxBytesPerChunk?: number | undefined;
  }
): CloudTtsBidiInputChunk[] => {
  const maxBytesPerChunk = Math.max(256, Math.floor(Number(options?.maxBytesPerChunk || CLOUD_TTS_BIDI_TEXT_BYTE_CAP)));
  const normalized = sanitizeBidiText(text);
  if (!normalized) return [];

  const sentenceUnits = splitWithPattern(normalized, SENTENCE_PATTERN);
  const granularUnits: string[] = [];

  for (const sentence of sentenceUnits) {
    if (getByteLength(sentence) <= maxBytesPerChunk) {
      granularUnits.push(sentence);
      continue;
    }

    const phraseUnits = splitWithPattern(sentence, PHRASE_PATTERN);
    for (const phrase of phraseUnits) {
      if (getByteLength(phrase) <= maxBytesPerChunk) {
        granularUnits.push(phrase);
      } else {
        granularUnits.push(...splitOversizedByWords(phrase, maxBytesPerChunk));
      }
    }
  }

  const chunks: CloudTtsBidiInputChunk[] = [];
  let current = '';

  const flushCurrent = () => {
    const safe = current.trim();
    if (!safe) return;
    chunks.push({
      index: chunks.length,
      text: safe,
      charCount: safe.length,
      byteCount: getByteLength(safe),
    });
    current = '';
  };

  for (const unit of granularUnits) {
    const safeUnit = unit.trim();
    if (!safeUnit) continue;
    const candidate = current ? `${current} ${safeUnit}` : safeUnit;
    if (current && getByteLength(candidate) > maxBytesPerChunk) {
      flushCurrent();
      current = safeUnit;
      continue;
    }
    current = candidate;
  }

  flushCurrent();
  return chunks;
};

const synthesizeGeminiRest = async (
  params: CloudTtsSynthesizeParams,
): Promise<Uint8Array> => {
  const text = sanitizeText(params.text);
  if (!text) {
    throw new Error('Text is empty after sanitization.');
  }

  const result = await vertexAi.synthesizeSpeech({
    text,
    voice: normalizeGeminiVoice(params.voice),
    language: normalizeTtsLanguageCode(params.language || DEFAULT_LANGUAGE),
    speed: clamp(Number(params.speed ?? 1), 0.7, 1.3),
    pitch: params.pitch,
    outputFormat: params.outputFormat,
    multiSpeaker: Array.isArray(params.multiSpeaker) && params.multiSpeaker.length > 0
      ? params.multiSpeaker.slice(0, MULTI_SPEAKER_SYNC_REQUEST_CAP)
      : undefined,
  });

  return toUint8Array(result.audioContent);
};

export const streamBidirectionalSynthesize = async (
  params: CloudTtsBidiStreamParams,
): Promise<CloudTtsBidiStreamResult> => {
  if (Array.isArray((params as CloudTtsSynthesizeParams).multiSpeaker) && (params as CloudTtsSynthesizeParams).multiSpeaker!.length > 0) {
    throw new Error('Bidirectional Cloud TTS does not support multi-speaker Studio requests.');
  }

  const inputChunks = Array.isArray(params.inputChunks) && params.inputChunks.length > 0
    ? params.inputChunks
    : buildBidirectionalTextChunks(params.text);
  if (inputChunks.length <= 0) {
    throw new Error('Bidirectional Cloud TTS requires at least one non-empty input chunk.');
  }

  const languageCode = normalizeTtsLanguageCode(params.language || DEFAULT_LANGUAGE);
  const prompt = String(params.prompt || DEFAULT_BIDI_PROMPT).trim() || DEFAULT_BIDI_PROMPT;

  const pcmChunks: Uint8Array[] = [];
  const wavChunks: Uint8Array[] = [];
  let totalBytes = 0;

  const restInputChunks = inputChunks.map((c) => ({
    text: c.text,
    index: c.index,
  }));

  const voice = normalizeGeminiVoice(params.voice);
  const restResult = await vertexAi.streamingSynthesize(restInputChunks, voice, {
    language: languageCode,
    speed: clamp(Number(params.speed ?? 1), 0.7, 1.3),
    prompt,
    onChunk: (restChunk) => {
      const pcmBuffer = restChunk.pcmBuffer;
      const wavBuffer = buildLinear16WavBuffer(pcmBuffer);
      const chunk: CloudTtsBidiChunk = {
        index: restChunk.index,
        pcmBuffer,
        wavBuffer,
      };
      totalBytes += pcmBuffer.byteLength;
      pcmChunks.push(pcmBuffer);
      wavChunks.push(wavBuffer);
      if (params.onChunk) {
        return params.onChunk(chunk);
      }
    },
  });

  if (restResult.totalBytes <= 0) {
    throw new Error('Bidirectional Cloud TTS returned no audio.');
  }

  return {
    pcmChunks,
    wavChunks,
    inputChunks,
    responseChunkCount: restResult.responseChunkCount,
    totalBytes: restResult.totalBytes,
    timeToFirstAudioMs: restResult.timeToFirstAudioMs,
    model: 'gemini-2.5-flash-tts',
    projectId: 'vertex-ai-rest',
    provider: 'gemini-tts',
  };
};

export const synthesizeBidirectionalToWav = async (
  params: CloudTtsBidiStreamParams,
): Promise<CloudTtsBidiSynthesizeResult> => {
  const streamed = await streamBidirectionalSynthesize(params);
  return {
    ...streamed,
    audioContent: aggregateLinear16PcmToWav(streamed.pcmChunks),
    contentType: 'audio/wav',
  };
};

export const synthesize = async (
  params: CloudTtsSynthesizeParams,
): Promise<CloudTtsSynthesizeResult> => {
  const encoding = resolveAudioEncoding(params.outputFormat);
  const audioContent = await synthesizeGeminiRest(params);
  return {
    audioContent,
    contentType: encoding.contentType,
    model: 'gemini-2.5-flash-tts',
    projectId: 'vertex-ai-rest',
    provider: 'gemini-tts',
  };
};

export const isConfigured = async (): Promise<boolean> => true;

export {
  CLOUD_TTS_BIDI_TEXT_BYTE_CAP,
  DEFAULT_BIDI_PROMPT,
  MAX_TEXT_LENGTH,
  normalizeTtsEngine,
};
