/**
 * audioWorkerService.ts — Singleton wrapper for audioWorker.
 * Provides a clean Promise-based API for offloading heavy audio tasks.
 */

let workerInstance: Worker | null = null;
const pendingRequests = new Map<string, { resolve: (val: any) => void, reject: (err: any) => void }>();

function getWorker(): Worker {
  if (!workerInstance) {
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
