/**
 * audioWorker.ts — Web Worker for heavy audio processing.
 * Offloads AudioBuffer concatenation, WAV encoding, format conversion,
 * audio normalization, and audio chunking from the main thread.
 */

// ─── WAV encoding helpers ────────────────────────────────────────────────────

function encodeWavRaw(
  channels: Float32Array[],
  numberOfChannels: number,
  sampleRate: number,
  length: number,
): ArrayBuffer {
  const bitDepth = 16;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numberOfChannels * bytesPerSample;
  const dataLength = length * blockAlign;
  const bufferLength = 44 + dataLength;

  const arrayBuffer = new ArrayBuffer(bufferLength);
  const view = new DataView(arrayBuffer);

  const writeString = (v: DataView, o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };

  let o = 0;
  writeString(view, o, 'RIFF'); o += 4;
  view.setUint32(o, 36 + dataLength, true); o += 4;
  writeString(view, o, 'WAVE'); o += 4;
  writeString(view, o, 'fmt '); o += 4;
  view.setUint32(o, 16, true); o += 4;
  view.setUint16(o, 1, true); o += 2;
  view.setUint16(o, numberOfChannels, true); o += 2;
  view.setUint32(o, sampleRate, true); o += 4;
  view.setUint32(o, sampleRate * blockAlign, true); o += 4;
  view.setUint16(o, blockAlign, true); o += 2;
  view.setUint16(o, bitDepth, true); o += 2;
  writeString(view, o, 'data'); o += 4;
  view.setUint32(o, dataLength, true); o += 4;

  for (let i = 0; i < length; i++) {
    for (let channel = 0; channel < numberOfChannels; channel++) {
      const ch = channels[channel];
      const sample = ch ? (ch[i] ?? 0) : 0;
      const clamped = Math.max(-1, Math.min(1, sample));
      const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7FFF;
      view.setInt16(o, int16, true);
      o += 2;
    }
  }
  return arrayBuffer;
}

async function encodeWavFromOfflineCtx(
  buffer: AudioBuffer,
): Promise<ArrayBuffer> {
  const channels: Float32Array[] = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }
  return encodeWavRaw(channels, buffer.numberOfChannels, buffer.sampleRate, buffer.length);
}

// ─── Message handler ─────────────────────────────────────────────────────────

self.onmessage = async (e: MessageEvent) => {
  const { type, payload, requestId } = e.data;

  try {
    switch (type) {
      case 'concatenate': {
        const { channelData, numberOfChannels, sampleRate, totalLength } = payload;
        
        // channelData is ArrayBuffer[] where each contains the samples for one buffer's channels
        // For simplicity in the worker, we receive flattened Float32Arrays of all channels for each buffer
        
        const resultChannels: Float32Array[] = [];
        for (let c = 0; c < numberOfChannels; c++) {
          resultChannels.push(new Float32Array(totalLength));
        }

        let offset = 0;
        for (const bufferData of channelData) {
          const { channels, length } = bufferData; // channels: Float32Array[]
          for (let c = 0; c < numberOfChannels; c++) {
            const dest = resultChannels[c];
            if (dest) {
              if (c < channels.length) {
                const src = channels[c];
                if (src) dest.set(src, offset);
              } else {
                const src = channels[0];
                if (src) dest.set(src, offset);
              }
            }
          }
          offset += length;
        }

        (self as any).postMessage({ 
          type: 'result', 
          requestId,
          payload: { 
            channels: resultChannels.map(c => c.buffer) 
          } 
        }, resultChannels.map(c => c.buffer));
        break;
      }

      case 'encode-wav': {
        const { channelData, numberOfChannels, sampleRate, length } = payload;
        const bitDepth = 16;
        const bytesPerSample = bitDepth / 8;
        const blockAlign = numberOfChannels * bytesPerSample;
        const dataLength = length * blockAlign;
        const bufferLength = 44 + dataLength;
        
        const arrayBuffer = new ArrayBuffer(bufferLength);
        const view = new DataView(arrayBuffer);
        
        const writeString = (view: DataView, offset: number, string: string) => {
          for (let i = 0; i < string.length; i++) {
            view.setUint8(offset + i, string.charCodeAt(i));
          }
        };
        
        let offset = 0;
        writeString(view, offset, 'RIFF'); offset += 4;
        view.setUint32(offset, 36 + dataLength, true); offset += 4;
        writeString(view, offset, 'WAVE'); offset += 4;
        writeString(view, offset, 'fmt '); offset += 4;
        view.setUint32(offset, 16, true); offset += 4;
        view.setUint16(offset, 1, true); offset += 2; // PCM
        view.setUint16(offset, numberOfChannels, true); offset += 2;
        view.setUint32(offset, sampleRate, true); offset += 4;
        view.setUint32(offset, sampleRate * blockAlign, true); offset += 4;
        view.setUint16(offset, blockAlign, true); offset += 2;
        view.setUint16(offset, bitDepth, true); offset += 2;
        writeString(view, offset, 'data'); offset += 4;
        view.setUint32(offset, dataLength, true); offset += 4;
        
        const channels = channelData.map((c: ArrayBuffer) => new Float32Array(c));

        for (let i = 0; i < length; i++) {
          for (let channel = 0; channel < numberOfChannels; channel++) {
            const ch = channels[channel];
            const sample = ch ? (ch[i] ?? 0) : 0;
            const clamped = Math.max(-1, Math.min(1, sample));
            const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7FFF;
            view.setInt16(offset, int16, true);
            offset += 2;
          }
        }
        
        (self as any).postMessage({ 
          type: 'result', 
          requestId,
          payload: { 
            blobData: arrayBuffer 
          } 
        }, [arrayBuffer]);
        break;
      }

      // ─── Format conversion (resample + WAV encode) ─────────────────────

      case 'convertFormat': {
        const { channelData, numberOfChannels, sampleRate, length, targetFormat, targetSampleRate } = payload;
        const ch = channelData.map((c: ArrayBuffer) => new Float32Array(c));
        let wavData: ArrayBuffer;

        if (targetSampleRate && targetSampleRate !== sampleRate) {
          // Resample via OfflineAudioContext
          const totalSamples = Math.ceil(length * targetSampleRate / sampleRate);
          const offlineCtx = new OfflineAudioContext(numberOfChannels, totalSamples, targetSampleRate);
          const audioBuffer = offlineCtx.createBuffer(numberOfChannels, length, sampleRate);
          for (let c = 0; c < numberOfChannels; c++) {
            audioBuffer.copyToChannel(ch[c]!, c);
          }
          const source = offlineCtx.createBufferSource();
          source.buffer = audioBuffer;
          source.connect(offlineCtx.destination);
          source.start();
          const rendered = await offlineCtx.startRendering();
          wavData = await encodeWavFromOfflineCtx(rendered);
        } else {
          wavData = encodeWavRaw(ch, numberOfChannels, sampleRate, length);
        }

        (self as any).postMessage(
          { type: 'result', requestId, payload: { blobData: wavData, targetFormat } },
          [wavData],
        );
        break;
      }

      // ─── Audio normalization (RMS-based gain) ──────────────────────────

      case 'normalizeAudio': {
        const { channelData, numberOfChannels, sampleRate, length, targetRms } = payload;
        const targetRmsLevel = targetRms ?? 0.3;
        const c = channelData.map((c: ArrayBuffer) => new Float32Array(c));

        // Calculate RMS across all channels
        let sumSquares = 0;
        let totalSamples = 0;
        for (let ch = 0; ch < numberOfChannels; ch++) {
          const channel = c[ch]!;
          for (let i = 0; i < channel.length; i++) {
            const s = channel[i]!;
            sumSquares += s * s;
          }
          totalSamples += channel.length;
        }
        const rms = Math.sqrt(sumSquares / totalSamples);

        if (rms > 0.0001) {
          const gain = targetRmsLevel / rms;
          for (let ch = 0; ch < numberOfChannels; ch++) {
            const channel = c[ch]!;
            for (let i = 0; i < channel.length; i++) {
              channel[i] = Math.max(-1, Math.min(1, channel[i]! * gain));
            }
          }
        }

        // Encode normalized audio to WAV
        const normalizedWav = encodeWavRaw(c, numberOfChannels, sampleRate, length);
        (self as any).postMessage(
          { type: 'result', requestId, payload: { blobData: normalizedWav } },
          [normalizedWav],
        );
        break;
      }

      // ─── Audio chunking at silence boundaries ──────────────────────────

      case 'chunkAudio': {
        const { channelData, numberOfChannels, sampleRate, length, maxChunkDurationMs } = payload;
        const maxChunkSamples = Math.floor((maxChunkDurationMs ?? 30000) * sampleRate / 1000);
        const chs = channelData.map((c: ArrayBuffer) => new Float32Array(c));
        const detectChannel = numberOfChannels > 0 ? chs[0]! : new Float32Array(length);

        const SILENCE_THRESHOLD = 0.01;
        const MIN_SILENCE_GAP = Math.floor(0.1 * sampleRate);   // 100 ms
        const WINDOW_SIZE = Math.floor(0.05 * sampleRate);       // 50 ms

        // Build RMS envelope
        const isSilent: boolean[] = [];
        for (let i = 0; i < length; i += WINDOW_SIZE) {
          const end = Math.min(i + WINDOW_SIZE, length);
          let sum = 0;
          let count = 0;
          for (let j = i; j < end; j++) {
            sum += Math.abs(detectChannel[j]!);
            count++;
          }
          isSilent.push(sum / count < SILENCE_THRESHOLD);
        }

        const extractChunk = (start: number, end: number): ArrayBuffer => {
          const chunkChannels = chs.map((ch: Float32Array) => new Float32Array(ch.subarray(start, end)));
          return encodeWavRaw(chunkChannels, numberOfChannels, sampleRate, end - start);
        };

        const wavChunks: ArrayBuffer[] = [];
        let chunkStart = 0;
        let inSilence = false;
        let silenceStart = 0;

        for (let i = 0; i < isSilent.length; i++) {
          const windowSampleStart = i * WINDOW_SIZE;

          if (isSilent[i]) {
            if (!inSilence) {
              inSilence = true;
              silenceStart = windowSampleStart;
            }
          } else {
            if (inSilence && windowSampleStart - silenceStart >= MIN_SILENCE_GAP) {
              const currentLen = windowSampleStart - chunkStart;
              if (currentLen >= maxChunkSamples) {
                wavChunks.push(extractChunk(chunkStart, silenceStart));
                chunkStart = windowSampleStart;
              }
            }
            inSilence = false;
          }

          const windowEnd = (i + 1) * WINDOW_SIZE;
          if (windowEnd - chunkStart >= maxChunkSamples) {
            const splitAt = inSilence
              ? Math.max(silenceStart, chunkStart + Math.floor(maxChunkSamples * 0.8))
              : windowEnd;
            const sliceLen = splitAt - chunkStart;
            if (sliceLen > 0) {
              wavChunks.push(extractChunk(chunkStart, splitAt));
            }
            chunkStart = inSilence ? windowEnd : splitAt;
            inSilence = false;
          }
        }

        // Final chunk
        const remaining = length - chunkStart;
        if (remaining > 0) {
          wavChunks.push(extractChunk(chunkStart, length));
        }

        (self as any).postMessage(
          { type: 'result', requestId, payload: { chunks: wavChunks } },
          wavChunks,
        );
        break;
      }

      // ─── Audio decode (offloaded from main thread) ─────────────────────

      case 'decodeAudio': {
        const { audioData } = payload;
        try {
          const ctx = new AudioContext({ sampleRate: 24000 });
          const audioBuffer = await ctx.decodeAudioData(audioData);
          const channels: Float32Array[] = [];
          for (let i = 0; i < audioBuffer.numberOfChannels; i++) {
            channels.push(audioBuffer.getChannelData(i));
          }
          // Send channel buffers as transferable ArrayBuffers (zero copy)
          const channelBuffers: ArrayBuffer[] = channels.map(c => c.buffer);
          (self as any).postMessage(
            { type: 'result', requestId, payload: { channelBuffers, sampleRate: audioBuffer.sampleRate, duration: audioBuffer.duration } },
            channelBuffers,
          );
          ctx.close();
        } catch (err) {
          self.postMessage({ type: 'error', requestId, payload: { message: (err as Error).message } });
        }
        break;
      }

      // ─── Base64 encode (offloaded from main thread) ────────────────────

      case 'encodeBase64': {
        const { buffer } = payload;
        try {
          const bytes = new Uint8Array(buffer);
          let result = '';
          const CHUNK = 8192;
          for (let i = 0; i < bytes.length; i += CHUNK) {
            result += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
          }
          const base64 = btoa(result);
          self.postMessage({ type: 'result', requestId, payload: { base64 } });
        } catch (err) {
          self.postMessage({ type: 'error', requestId, payload: { message: (err as Error).message } });
        }
        break;
      }

      // ─── Base64 decode (offloaded from main thread) ────────────────────

      case 'decodeBase64': {
        const { base64 } = payload;
        try {
          const binaryStr = atob(base64);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
          const transferBuf: ArrayBuffer = bytes.buffer;
          (self as any).postMessage(
            { type: 'result', requestId, payload: { buffer: transferBuf } },
            [transferBuf],
          );
        } catch (err) {
          self.postMessage({ type: 'error', requestId, payload: { message: (err as Error).message } });
        }
        break;
      }
    }
  } catch (error) {
    self.postMessage({ type: 'error', payload: { message: (error as Error).message }, requestId });
  }
};
