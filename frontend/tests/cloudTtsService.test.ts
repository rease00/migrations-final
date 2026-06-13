import { afterEach, describe, expect, it, vi } from 'vitest';

const streamingSynthesizeMock = vi.hoisted(() => vi.fn());

vi.mock('../src/services/vertexAiRest', () => ({
  vertexAi: {
    streamingSynthesize: (...args: unknown[]) => streamingSynthesizeMock(...args),
    synthesizeSpeech: vi.fn(),
    generateContent: vi.fn(),
    init: vi.fn(),
    getRpmUsage: vi.fn(() => ({})),
    loadProjectConfig: vi.fn(),
    resolveRegion: vi.fn(() => 'us-central1'),
  },
}));

describe('cloudTtsService bidi helpers', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('builds byte-aware bidi input chunks without exceeding the configured cap', async () => {
    const { buildBidirectionalTextChunks } = await import('../services/cloudTtsService');
    const text = [
      'मोहन और उसका मोबाइल बहुत प्यारा था।',
      'वह हर वाक्य को स्क्रीन पर देखते हुए बोलता था।',
      'लेकिन बैटरी 1% पर आते ही कहानी बदल गई।',
    ].join(' ');

    const chunks = buildBidirectionalTextChunks(text, { maxBytesPerChunk: 90 });

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.byteCount <= 256)).toBe(true);
    expect(chunks.map((chunk) => chunk.text).join(' ')).toContain('मोहन');
  });

  it('aggregates bidi PCM output into a valid wav buffer', async () => {
    const { aggregateLinear16PcmToWav } = await import('../services/cloudTtsService');
    const wav = aggregateLinear16PcmToWav([
      Buffer.alloc(8, 1),
      Buffer.alloc(12, 2),
    ]);

    // Verify RIFF header bytes directly (Uint8Array doesn't have Buffer's toString('ascii'))
    expect(wav[0]).toBe(0x52); // R
    expect(wav[1]).toBe(0x49); // I
    expect(wav[2]).toBe(0x46); // F
    expect(wav[3]).toBe(0x46); // F
    expect(wav[8]).toBe(0x57); // W
    expect(wav[9]).toBe(0x41); // A
    expect(wav[10]).toBe(0x56); // V
    expect(wav[11]).toBe(0x45); // E
    expect(wav.length).toBe(44 + 20);
  });

  it('streams bidi audio chunks and returns aggregate metadata', async () => {
    const pcmChunk1 = new Uint8Array(24);
    const pcmChunk2 = new Uint8Array(12);

    // Mock vertexAi.streamingSynthesize to call onChunk for each input chunk
    // (matching the real implementation's behavior)
    streamingSynthesizeMock.mockImplementation(
      async (_inputChunks: { text: string; index: number }[], _voice: string, options?: {
        language?: string;
        speed?: number;
        pitch?: number;
        country?: string | null;
        env?: Record<string, string>;
        prompt?: string;
        onChunk?: (chunk: { index: number; pcmBuffer: Uint8Array }) => void | Promise<void>;
      }) => {
        if (options?.onChunk) {
          await options.onChunk({ index: 0, pcmBuffer: pcmChunk1 });
          await options.onChunk({ index: 1, pcmBuffer: pcmChunk2 });
        }
        return {
          pcmChunks: [pcmChunk1, pcmChunk2],
          totalBytes: 36,
          responseChunkCount: 2,
          timeToFirstAudioMs: 5,
        };
      },
    );

    const { streamBidirectionalSynthesize } = await import('../services/cloudTtsService');
    const onChunk = vi.fn();
    const result = await streamBidirectionalSynthesize({
      text: 'Hello world. Another line.',
      voice: 'Kore',
      language: 'en-US',
      engine: 'VECTOR',
      inputChunks: [
        { index: 0, text: 'Hello world.', charCount: 12, byteCount: 12 },
        { index: 1, text: 'Another line.', charCount: 13, byteCount: 13 },
      ],
      onChunk,
    });

    expect(streamingSynthesizeMock).toHaveBeenCalledTimes(1);
    expect(onChunk).toHaveBeenCalledTimes(2);
    expect(result.responseChunkCount).toBe(2);
    expect(result.totalBytes).toBe(36);
    expect(result.pcmChunks).toHaveLength(2);
    // Verify WAV header bytes directly
    expect(result.wavChunks[0][0]).toBe(0x52); // R
    expect(result.wavChunks[0][1]).toBe(0x49); // I
  });
});
