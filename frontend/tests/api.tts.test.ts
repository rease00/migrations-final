import { describe, it, expect } from 'vitest';
import { z } from 'zod';

describe('TTS API', () => {
  it('validates TTS request schema', () => {
    const schema = z.object({
      text: z.string().min(1).max(5000),
      voiceId: z.string().min(1),
      engine: z.enum(['PRIME', 'VECTOR', 'STANDARD']).optional(),
    });

    // Empty text should throw
    expect(() => schema.parse({ text: '', voiceId: 'test' })).toThrow();

    // Valid minimal request
    expect(() =>
      schema.parse({ text: 'Hello', voiceId: 'en-US-Wavenet-D' })
    ).not.toThrow();

    // Valid request with engine
    const result = schema.parse({
      text: 'Hello world',
      voiceId: 'en-US-Wavenet-D',
      engine: 'PRIME',
    });
    expect(result.text).toBe('Hello world');
    expect(result.engine).toBe('PRIME');
  });

  it('validates TTS job create schema from requestSchemas', async () => {
    const { TtsJobCreateSchema } = await import('../src/server/validation/requestSchemas');

    // Missing text should throw
    expect(() => TtsJobCreateSchema.parse({})).toThrow();

    // Valid minimal job
    const result = TtsJobCreateSchema.parse({
      text: 'Generate speech from this text.',
    });
    expect(result.text).toBe('Generate speech from this text.');
    expect(result.outputFormat).toBe('mp3'); // default
  });

  it('validates TTS job with voice settings', async () => {
    const { TtsJobCreateSchema } = await import('../src/server/validation/requestSchemas');

    const result = TtsJobCreateSchema.parse({
      text: 'Hello with settings.',
      voiceId: 'en-US-Wavenet-D',
      voiceSettings: { speed: 1.2, pitch: 2, stability: 0.8 },
      engine: 'VECTOR',
      outputFormat: 'wav',
    });
    expect(result.voiceSettings?.speed).toBe(1.2);
    expect(result.engine).toBe('VECTOR');
    expect(result.outputFormat).toBe('wav');
  });

  it('rejects TTS job with text exceeding limit', async () => {
    const { TtsJobCreateSchema } = await import('../src/server/validation/requestSchemas');

    expect(() =>
      TtsJobCreateSchema.parse({ text: 'a'.repeat(500_001) })
    ).toThrow();
  });

  it('rejects invalid output formats', async () => {
    const { TtsJobCreateSchema } = await import('../src/server/validation/requestSchemas');

    expect(() =>
      TtsJobCreateSchema.parse({
        text: 'test',
        outputFormat: 'flac',
      })
    ).toThrow();
  });
});
