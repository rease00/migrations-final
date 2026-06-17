/**
 * audioWorkerService.ts — Singleton wrapper for audioWorker.
 * Provides a clean Promise-based API for offloading heavy audio tasks.
 */

let workerInstance: Worker | null = null;
const pendingRequests = new Map<string, { resolve: (val: any) => void, reject: (err: any) => void }>();

/**
 * Returns true if the runtime supports Web Workers (and thus this service can function).
 * Graceful degradation for very old / restricted browsers.
 */
export function supportsWorker(): boolean {
  return typeof Worker !== 'undefined' && typeof window !== 'undefined';
}

function getWorker(): Worker {
  if (!workerInstance) {
    if (!supportsWorker()) {
      throw new Error('Web Workers are not supported in this browser.');
    }
    workerInstance = new Worker(new URL('../shared/workers/audioWorker.ts', import.meta.url), { type: 'module' });
    workerInstance.onmessage = (e) => {
      const { type, payload, requestId } = e.data;
      const handlers = pendingRequests.get(requestId);
      if (!handlers) return;

      if (type === 'error') {
        handlers.reject(new Error(payload.message));
      } else {
        handlers.resolve(payload);
      }
      pendingRequests.delete(requestId);
    };
    workerInstance.onerror = (err) => {
      const errorMsg = err.message || 'Audio worker crashed';
      pendingRequests.forEach((pending) => pending.reject(new Error(errorMsg)));
      pendingRequests.clear();
    };
  }
  return workerInstance;
}

export async function concatenateAudioBuffersInWorker(
  ctx: AudioContext,
  buffers: AudioBuffer[]
): Promise<AudioBuffer> {
  if (buffers.length === 0) return ctx.createBuffer(1, 1, 24000);
  if (buffers.length === 1) return buffers[0]!;

  const worker = getWorker();
  const requestId = Math.random().toString(36).substring(2);
  
  const totalLength = buffers.reduce((acc, b) => acc + b.length, 0);
  const first = buffers[0]!;
  
  // Extract channel data to transfer to worker
  const channelData = buffers.map(buf => {
    const channels = [];
    for (let i = 0; i < buf.numberOfChannels; i++) {
      channels.push(buf.getChannelData(i));
    }
    return { channels, length: buf.length };
  });

  return new Promise((resolve, reject) => {
    pendingRequests.set(requestId, {
      resolve: (payload) => {
        const { channels } = payload;
        const result = ctx.createBuffer(first.numberOfChannels, totalLength, first.sampleRate);
        channels.forEach((chanBuffer: ArrayBuffer, i: number) => {
          result.getChannelData(i).set(new Float32Array(chanBuffer));
        });
        resolve(result);
      },
      reject
    });

    worker.postMessage({
      type: 'concatenate',
      requestId,
      payload: {
        channelData,
        numberOfChannels: first.numberOfChannels,
        sampleRate: first.sampleRate,
        totalLength
      }
    });
  });
}

export async function audioBufferToWavInWorker(buffer: AudioBuffer): Promise<Blob> {
  const worker = getWorker();
  const requestId = Math.random().toString(36).substring(2);

  const channelData: ArrayBuffer[] = [];
  for (let i = 0; i < buffer.numberOfChannels; i++) {
    channelData.push(buffer.getChannelData(i).buffer.slice(0));
  }

  return new Promise((resolve, reject) => {
    pendingRequests.set(requestId, {
      resolve: (payload) => {
        resolve(new Blob([payload.blobData], { type: 'audio/wav' }));
      },
      reject
    });

    worker.postMessage({
      type: 'encode-wav',
      requestId,
      payload: {
        channelData,
        numberOfChannels: buffer.numberOfChannels,
        sampleRate: buffer.sampleRate,
        length: buffer.length
      }
    }, channelData);
  });
}

// ─── Shared AudioContext for decodeAudioData ────────────────────────────────

let _decodeCtx: AudioContext | null = null;

async function decodeAudioBuffer(data: ArrayBuffer): Promise<AudioBuffer> {
  // Offload the expensive decodeAudioData() to the worker (10-50ms blocking avoided)
  const decoded = await decodeAudio(data);
  if (!_decodeCtx) _decodeCtx = new AudioContext();
  const buffer = _decodeCtx.createBuffer(decoded.channels.length, decoded.channels[0]!.length, decoded.sampleRate);
  for (let i = 0; i < decoded.channels.length; i++) {
    buffer.copyToChannel(decoded.channels[i]!, i);
  }
  return buffer;
}

// ─── Format conversion ───────────────────────────────────────────────────────

/**
 * Convert audio to a different format / sample rate.
 * Only WAV is produced natively; MP3/OGG are returned as WAV for server-side handling.
 */
export async function convertFormat(
  audioData: ArrayBuffer,
  targetFormat: 'wav' | 'mp3' | 'ogg',
  sampleRate?: number,
): Promise<ArrayBuffer> {
  const buffer = await decodeAudioBuffer(audioData);
  const worker = getWorker();
  const requestId = Math.random().toString(36).substring(2);

  const channelData: ArrayBuffer[] = [];
  for (let i = 0; i < buffer.numberOfChannels; i++) {
    channelData.push(buffer.getChannelData(i).buffer.slice(0));
  }

  return new Promise((resolve, reject) => {
    pendingRequests.set(requestId, {
      resolve: (payload) => { resolve(payload.blobData); },
      reject,
    });

    worker.postMessage({
      type: 'convertFormat',
      requestId,
      payload: {
        channelData,
        numberOfChannels: buffer.numberOfChannels,
        sampleRate: buffer.sampleRate,
        length: buffer.length,
        targetFormat,
        targetSampleRate: sampleRate ?? buffer.sampleRate,
      },
    }, channelData);
  });
}

// ─── Audio normalisation ─────────────────────────────────────────────────────

/**
 * Normalise audio to a target RMS loudness level (default 0.3).
 */
export async function normalizeAudio(
  audioData: ArrayBuffer,
  targetRms?: number,
): Promise<ArrayBuffer> {
  const buffer = await decodeAudioBuffer(audioData);
  const worker = getWorker();
  const requestId = Math.random().toString(36).substring(2);

  const channelData: ArrayBuffer[] = [];
  for (let i = 0; i < buffer.numberOfChannels; i++) {
    channelData.push(buffer.getChannelData(i).buffer.slice(0));
  }

  return new Promise((resolve, reject) => {
    pendingRequests.set(requestId, {
      resolve: (payload) => { resolve(payload.blobData); },
      reject,
    });

    worker.postMessage({
      type: 'normalizeAudio',
      requestId,
      payload: {
        channelData,
        numberOfChannels: buffer.numberOfChannels,
        sampleRate: buffer.sampleRate,
        length: buffer.length,
        targetRms,
      },
    }, channelData);
  });
}

// ─── Audio chunking ──────────────────────────────────────────────────────────

/**
 * Split audio into chunks at silence boundaries, each as a WAV ArrayBuffer.
 */
export async function chunkAudio(
  audioData: ArrayBuffer,
  maxChunkDurationMs?: number,
): Promise<ArrayBuffer[]> {
  const buffer = await decodeAudioBuffer(audioData);
  const worker = getWorker();
  const requestId = Math.random().toString(36).substring(2);

  const channelData: ArrayBuffer[] = [];
  for (let i = 0; i < buffer.numberOfChannels; i++) {
    channelData.push(buffer.getChannelData(i).buffer.slice(0));
  }

  return new Promise((resolve, reject) => {
    pendingRequests.set(requestId, {
      resolve: (payload) => { resolve(payload.chunks); },
      reject,
    });

    worker.postMessage({
      type: 'chunkAudio',
      requestId,
      payload: {
        channelData,
        numberOfChannels: buffer.numberOfChannels,
        sampleRate: buffer.sampleRate,
        length: buffer.length,
        maxChunkDurationMs,
      },
    }, channelData);
  });
}

// ─── Worker-based audio decode ─────────────────────────────────────────────

/**
 * Decode an ArrayBuffer (e.g. from fetch) into channel data off the main thread.
 * The worker calls decodeAudioData() internally (10-50ms blocking avoided).
 *
 * Returns reconstructed Float32Array channels, sampleRate, and duration.
 */
export async function decodeAudio(
  arrayBuffer: ArrayBuffer,
): Promise<{ channels: Float32Array[]; sampleRate: number; duration: number }> {
  const worker = getWorker();
  const requestId = Math.random().toString(36).substring(2);

  return new Promise((resolve, reject) => {
    pendingRequests.set(requestId, {
      resolve: (payload) => {
        // Reconstruct Float32Array views from the transferred ArrayBuffers
        const channels = (payload.channelBuffers as ArrayBuffer[]).map(buf => new Float32Array(buf));
        resolve({ channels, sampleRate: payload.sampleRate, duration: payload.duration });
      },
      reject,
    });

    worker.postMessage(
      { type: 'decodeAudio', requestId, payload: { audioData: arrayBuffer } },
      [arrayBuffer], // transfer ownership — zero copy
    );
  });
}

// ─── Worker-based base64 encode ────────────────────────────────────────────

/**
 * Convert an ArrayBuffer to a base64 string in the worker — avoids
 * main-thread string concatenation with large buffers.
 */
export async function encodeBase64(buffer: ArrayBuffer): Promise<string> {
  const worker = getWorker();
  const requestId = Math.random().toString(36).substring(2);

  return new Promise((resolve, reject) => {
    pendingRequests.set(requestId, {
      resolve: (payload) => { resolve(payload.base64 as string); },
      reject,
    });

    worker.postMessage(
      { type: 'encodeBase64', requestId, payload: { buffer } },
      [buffer], // transfer — zero copy
    );
  });
}

// ─── Worker-based base64 decode ────────────────────────────────────────────

/**
 * Decode a base64 string to an ArrayBuffer in the worker — avoids
 * main-thread string processing.
 */
export async function decodeBase64(base64: string): Promise<ArrayBuffer> {
  const worker = getWorker();
  const requestId = Math.random().toString(36).substring(2);

  return new Promise((resolve, reject) => {
    pendingRequests.set(requestId, {
      resolve: (payload) => { resolve(payload.buffer as ArrayBuffer); },
      reject,
    });

    worker.postMessage({ type: 'decodeBase64', requestId, payload: { base64 } });
  });
}
