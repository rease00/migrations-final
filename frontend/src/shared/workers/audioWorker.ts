/**
 * audioWorker.ts — Web Worker for heavy audio processing.
 * Offloads AudioBuffer concatenation and WAV encoding from the main thread.
 */

self.onmessage = async (e: MessageEvent) => {
  const { type, payload } = e.data;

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
          type: 'concatenate-result', 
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
          type: 'encode-wav-result', 
          payload: { 
            blobData: arrayBuffer 
          } 
        }, [arrayBuffer]);
        break;
      }
    }
  } catch (error) {
    self.postMessage({ type: 'error', payload: { message: (error as Error).message } });
  }
};
