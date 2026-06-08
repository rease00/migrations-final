import { allocUint8, concatUint8Arrays, toUint8Array } from '../bytes';

interface WavParseResult {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  pcmData: Uint8Array;
}

interface SplitSegmentsResult {
  segments: Uint8Array[];
  usedFallback: boolean;
  silenceCutCount: number;
}

interface SplitSegmentsOptions {
  weights?: number[] | undefined;
  minSilenceMs?: number | undefined;
  silenceThreshold?: number | undefined;
}

const DEFAULT_SAMPLE_RATE = 24_000;
const DEFAULT_CHANNELS = 1;
const DEFAULT_BITS_PER_SAMPLE = 16;
const BYTES_PER_SAMPLE = 2;
const DEFAULT_MIN_SILENCE_MS = 260;
const DEFAULT_SILENCE_THRESHOLD = 700;

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

// Decode a 4-byte ASCII string at the given offset. Replaces
// `buffer.toString('ascii', offset, offset + 4)` on a Buffer.
const readAscii = (view: DataView, offset: number, length: number): string => {
  let s = '';
  for (let i = 0; i < length; i += 1) {
    s += String.fromCharCode(view.getUint8(offset + i));
  }
  return s;
};

const parseFmtChunk = (chunk: Uint8Array): { channels: number; sampleRate: number; bitsPerSample: number } | null => {
  if (chunk.length < 16) return null;
  const view = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  const audioFormat = view.getUint16(0, true);
  const channels = view.getUint16(2, true);
  const sampleRate = view.getUint32(4, true);
  const bitsPerSample = view.getUint16(14, true);
  if (audioFormat !== 1) return null;
  if (channels <= 0 || sampleRate <= 0 || bitsPerSample !== 16) return null;
  return {
    channels,
    sampleRate,
    bitsPerSample,
  };
};

const fallbackStripWavHeader = (buffer: Uint8Array): Uint8Array => {
  for (let offset = 0; offset < Math.min(buffer.length - 8, 256); offset += 1) {
    if (
      buffer[offset] === 0x64
      && buffer[offset + 1] === 0x61
      && buffer[offset + 2] === 0x74
      && buffer[offset + 3] === 0x61
    ) {
      const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      const dataSize = view.getUint32(offset + 4, true);
      const start = offset + 8;
      const safeSize = Math.max(0, Math.min(dataSize, buffer.length - start));
      return buffer.subarray(start, start + safeSize);
    }
  }
  if (buffer.length <= 44) return allocUint8(0);
  return buffer.subarray(44);
};

export const parseLinear16Wav = (buffer: Uint8Array | ArrayBuffer | string): WavParseResult => {
  const safe = toUint8Array(buffer);
  const view = new DataView(safe.buffer, safe.byteOffset, safe.byteLength);
  if (safe.length < 44
    || readAscii(view, 0, 4) !== 'RIFF'
    || readAscii(view, 8, 4) !== 'WAVE') {
    return {
      sampleRate: DEFAULT_SAMPLE_RATE,
      channels: DEFAULT_CHANNELS,
      bitsPerSample: DEFAULT_BITS_PER_SAMPLE,
      pcmData: fallbackStripWavHeader(safe),
    };
  }

  let channels = DEFAULT_CHANNELS;
  let sampleRate = DEFAULT_SAMPLE_RATE;
  let bitsPerSample = DEFAULT_BITS_PER_SAMPLE;
  let dataChunk: Uint8Array | null = null;

  let cursor = 12;
  while (cursor + 8 <= safe.length) {
    const id = readAscii(view, cursor, 4);
    const size = view.getUint32(cursor + 4, true);
    const chunkStart = cursor + 8;
    const chunkEnd = Math.min(safe.length, chunkStart + size);
    const chunk = safe.subarray(chunkStart, chunkEnd);

    if (id === 'fmt ') {
      const parsed = parseFmtChunk(chunk);
      if (parsed) {
        channels = parsed.channels;
        sampleRate = parsed.sampleRate;
        bitsPerSample = parsed.bitsPerSample;
      }
    } else if (id === 'data') {
      dataChunk = chunk;
      break;
    }

    cursor = chunkStart + size + (size % 2);
  }

  const pcmData = dataChunk || fallbackStripWavHeader(safe);
  return {
    sampleRate,
    channels,
    bitsPerSample,
    pcmData,
  };
};

const buildWavHeader = (
  dataLength: number,
  sampleRate: number,
  channels: number,
  bitsPerSample: number,
): Uint8Array => {
  const header = allocUint8(44);
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  const bytesPerFrame = channels * (bitsPerSample / 8);
  const byteRate = sampleRate * bytesPerFrame;

  const writeAscii = (offset: number, value: string): void => {
    for (let i = 0; i < value.length; i += 1) {
      view.setUint8(offset + i, value.charCodeAt(i) & 0xff);
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, bytesPerFrame, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataLength, true);

  return header;
};

export const buildLinear16WavFromPcm = (
  pcmData: Uint8Array | ArrayBuffer | string,
  sampleRate: number,
  channels: number,
  bitsPerSample: number,
): Uint8Array => {
  const safe = toUint8Array(pcmData);
  return concatUint8Arrays([
    buildWavHeader(safe.length, sampleRate, channels, bitsPerSample),
    safe,
  ]);
};

export const buildSilencePcm = (
  durationMs: number,
  sampleRate: number,
  channels: number,
  bitsPerSample: number,
): Uint8Array => {
  const safeDurationMs = Math.max(0, Math.floor(Number(durationMs || 0)));
  if (safeDurationMs <= 0) return allocUint8(0);
  const bytesPerFrame = channels * (bitsPerSample / 8);
  const frames = Math.floor((sampleRate * safeDurationMs) / 1000);
  return allocUint8(Math.max(0, frames * bytesPerFrame));
};

const detectSilenceCutFrames = (
  pcmData: Uint8Array,
  sampleRate: number,
  channels: number,
  minSilenceMs: number,
  silenceThreshold: number,
): number[] => {
  const bytesPerFrame = channels * BYTES_PER_SAMPLE;
  if (bytesPerFrame <= 0) return [];

  const totalFrames = Math.floor(pcmData.length / bytesPerFrame);
  if (totalFrames <= 0) return [];

  const minSilenceFrames = Math.max(1, Math.floor((sampleRate * minSilenceMs) / 1000));
  const threshold = Math.max(0, Math.floor(silenceThreshold));
  const cutFrames: number[] = [];

  const view = new DataView(pcmData.buffer, pcmData.byteOffset, pcmData.byteLength);

  let runStart = -1;
  for (let frameIndex = 0; frameIndex < totalFrames; frameIndex += 1) {
    const sample = view.getInt16(frameIndex * bytesPerFrame, true);
    const isSilent = Math.abs(sample) <= threshold;

    if (isSilent) {
      if (runStart < 0) runStart = frameIndex;
      continue;
    }

    if (runStart >= 0) {
      const runLength = frameIndex - runStart;
      if (runLength >= minSilenceFrames) {
        cutFrames.push(runStart + Math.floor(runLength / 2));
      }
      runStart = -1;
    }
  }

  if (runStart >= 0) {
    const runLength = totalFrames - runStart;
    if (runLength >= minSilenceFrames) {
      cutFrames.push(runStart + Math.floor(runLength / 2));
    }
  }

  return cutFrames;
};

const pickCutFrames = (silenceCuts: number[], expectedSegments: number): number[] => {
  const targetCutCount = Math.max(0, expectedSegments - 1);
  if (targetCutCount <= 0) return [];
  if (silenceCuts.length < targetCutCount) return [];

  const picks: number[] = [];
  for (let index = 1; index <= targetCutCount; index += 1) {
    const relative = (index * silenceCuts.length) / expectedSegments;
    const safeIndex = clamp(Math.floor(relative), 0, silenceCuts.length - 1);
    const candidate = silenceCuts[safeIndex]!;
    if (picks.length === 0 || candidate > picks[picks.length - 1]!) {
      picks.push(candidate);
      continue;
    }

    let forward = safeIndex + 1;
    while (forward < silenceCuts.length && silenceCuts[forward]! <= picks[picks.length - 1]!) {
      forward += 1;
    }
    if (forward < silenceCuts.length) {
      picks.push(silenceCuts[forward]!);
      continue;
    }

    return [];
  }

  return picks;
};

const splitFramesByCuts = (
  pcmData: Uint8Array,
  channels: number,
  cutFrames: number[],
): Uint8Array[] => {
  const bytesPerFrame = channels * BYTES_PER_SAMPLE;
  const totalFrames = Math.floor(pcmData.length / bytesPerFrame);
  const sortedCuts = [...cutFrames].sort((a, b) => a - b).filter((frame) => frame > 0 && frame < totalFrames);

  const segments: Uint8Array[] = [];
  let startFrame = 0;
  for (const cutFrame of sortedCuts) {
    const start = startFrame * bytesPerFrame;
    const end = cutFrame * bytesPerFrame;
    segments.push(pcmData.subarray(start, end));
    startFrame = cutFrame;
  }

  segments.push(pcmData.subarray(startFrame * bytesPerFrame));
  return segments;
};

const splitFramesByWeights = (
  pcmData: Uint8Array,
  channels: number,
  expectedSegments: number,
  weights?: number[] | undefined,
): Uint8Array[] => {
  const bytesPerFrame = channels * BYTES_PER_SAMPLE;
  const totalFrames = Math.floor(pcmData.length / bytesPerFrame);
  const safeExpected = Math.max(1, expectedSegments);

  const safeWeights = Array.from({ length: safeExpected }, (_, index) => {
    const weight = Number(weights?.[index] || 0);
    return Number.isFinite(weight) && weight > 0 ? weight : 1;
  });

  const totalWeight = safeWeights.reduce((sum, value) => sum + value, 0);
  const segments: Uint8Array[] = [];
  let startFrame = 0;
  let consumedWeight = 0;

  for (let index = 0; index < safeExpected; index += 1) {
    const isLast = index === safeExpected - 1;
    consumedWeight += safeWeights[index]!;

    const targetFrame = isLast
      ? totalFrames
      : Math.floor((consumedWeight / totalWeight) * totalFrames);

    const boundedTarget = clamp(targetFrame, startFrame, totalFrames);
    const start = startFrame * bytesPerFrame;
    const end = boundedTarget * bytesPerFrame;
    segments.push(pcmData.subarray(start, end));
    startFrame = boundedTarget;
  }

  return segments;
};

export const splitWavIntoLinePcmSegments = (
  wavBuffer: Uint8Array | ArrayBuffer | string,
  expectedSegments: number,
  options?: SplitSegmentsOptions,
): SplitSegmentsResult & WavParseResult => {
  const parsed = parseLinear16Wav(wavBuffer);
  const safeExpected = Math.max(1, Math.floor(Number(expectedSegments || 1)));

  if (parsed.bitsPerSample !== 16 || parsed.channels <= 0 || parsed.sampleRate <= 0) {
    const fallbackSegments = splitFramesByWeights(
      parsed.pcmData,
      DEFAULT_CHANNELS,
      safeExpected,
      options?.weights,
    );
    return {
      ...parsed,
      channels: DEFAULT_CHANNELS,
      bitsPerSample: DEFAULT_BITS_PER_SAMPLE,
      sampleRate: DEFAULT_SAMPLE_RATE,
      segments: fallbackSegments,
      usedFallback: true,
      silenceCutCount: 0,
    };
  }

  const minSilenceMs = Math.max(40, Math.floor(Number(options?.minSilenceMs || DEFAULT_MIN_SILENCE_MS)));
  const silenceThreshold = Math.max(100, Math.floor(Number(options?.silenceThreshold || DEFAULT_SILENCE_THRESHOLD)));

  const silenceCuts = detectSilenceCutFrames(
    parsed.pcmData,
    parsed.sampleRate,
    parsed.channels,
    minSilenceMs,
    silenceThreshold,
  );
  const pickedCuts = pickCutFrames(silenceCuts, safeExpected);

  if (pickedCuts.length === safeExpected - 1) {
    return {
      ...parsed,
      segments: splitFramesByCuts(parsed.pcmData, parsed.channels, pickedCuts),
      usedFallback: false,
      silenceCutCount: silenceCuts.length,
    };
  }

  return {
    ...parsed,
    segments: splitFramesByWeights(parsed.pcmData, parsed.channels, safeExpected, options?.weights),
    usedFallback: true,
    silenceCutCount: silenceCuts.length,
  };
};
