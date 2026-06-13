import { describe, it, expect } from 'vitest';

describe('Studio API Schemas', () => {
  it('validates create studio session schema', async () => {
    const { createStudioSessionSchema } = await import(
      '../src/server/validation/studioSchemas'
    );

    // Missing required fields
    expect(() => createStudioSessionSchema.parse({})).toThrow();
    expect(() => createStudioSessionSchema.parse({ name: 'Test' })).toThrow();

    // Valid session
    const result = createStudioSessionSchema.parse({
      name: 'My Novel',
      type: 'audio-novel',
    });
    expect(result.name).toBe('My Novel');
    expect(result.type).toBe('audio-novel');
  });

  it('validates update studio session schema', async () => {
    const { updateStudioSessionSchema } = await import(
      '../src/server/validation/studioSchemas'
    );

    // Empty object is valid (all optional)
    expect(() => updateStudioSessionSchema.parse({})).not.toThrow();

    // Valid partial update
    const result = updateStudioSessionSchema.parse({
      name: 'Updated Title',
      status: 'paused',
    });
    expect(result.name).toBe('Updated Title');
    expect(result.status).toBe('paused');
  });

  it('validates studio generation schema', async () => {
    const { studioGenerationSchema } = await import(
      '../src/server/validation/studioSchemas'
    );

    // Missing required fields
    expect(() => studioGenerationSchema.parse({})).toThrow();
    expect(() =>
      studioGenerationSchema.parse({ sessionId: 's1', text: 'Hello' })
    ).toThrow(); // missing voiceId

    // Valid generation
    const result = studioGenerationSchema.parse({
      sessionId: 'session-123',
      text: 'Generate audio for this line.',
      voiceId: 'en-US-Wavenet-D',
    });
    expect(result.sessionId).toBe('session-123');
    expect(result.engine).toBe('PRIME'); // default
    expect(result.speed).toBe(1); // default
  });

  it('validates studio synthesize schema', async () => {
    const { studioSynthesizeSchema } = await import(
      '../src/server/validation/studioSchemas'
    );

    // Missing text should throw
    expect(() => studioSynthesizeSchema.parse({})).toThrow();

    // Valid minimal synthesize
    const result = studioSynthesizeSchema.parse({
      text: 'Synthesize this.',
    });
    expect(result.text).toBe('Synthesize this.');
    expect(result.language).toBe('en-US');
    expect(result.voice).toBe('Kore');
  });

  it('validates studio modernize schema', async () => {
    const { studioModernizeSchema } = await import(
      '../src/server/validation/studioSchemas'
    );

    // Missing text should throw
    expect(() => studioModernizeSchema.parse({})).toThrow();

    // Valid modernize request
    const result = studioModernizeSchema.parse({
      text: 'Some old style text to modernize.',
      targetLanguage: 'en-GB',
    });
    expect(result.text).toBeTruthy();
    expect(result.targetLanguage).toBe('en-GB');
  });

  it('validates studio export drive schema', async () => {
    const { studioExportDriveSchema } = await import(
      '../src/server/validation/studioSchemas'
    );

    // Missing required fields
    expect(() => studioExportDriveSchema.parse({})).toThrow();
    expect(() =>
      studioExportDriveSchema.parse({
        fileName: 'test.mp3',
      })
    ).toThrow();

    // Valid export request
    const result = studioExportDriveSchema.parse({
      googleAccessToken: 'ya29.a0AfH6SMB...',
      audioBase64: '//uQxAAAAA...',
    });
    expect(result.googleAccessToken).toBeTruthy();
    expect(result.audioBase64).toBeTruthy();
  });

  it('validates character preset schema', async () => {
    const { createCharacterPresetSchema } = await import(
      '../src/server/validation/studioSchemas'
    );

    // Missing name should throw
    expect(() => createCharacterPresetSchema.parse({})).toThrow();
    expect(() =>
      createCharacterPresetSchema.parse({ name: 'Hero' })
    ).toThrow(); // missing voiceId

    // Valid character preset
    const result = createCharacterPresetSchema.parse({
      name: 'Hero',
      voiceId: 'en-US-Wavenet-D',
      engine: 'VECTOR',
    });
    expect(result.name).toBe('Hero');
    expect(result.engine).toBe('VECTOR');
  });

  it('rejects invalid studio engines', async () => {
    const { studioGenerationSchema } = await import(
      '../src/server/validation/studioSchemas'
    );

    expect(() =>
      studioGenerationSchema.parse({
        sessionId: 's1',
        text: 'test',
        voiceId: 'v1',
        engine: 'INVALID',
      })
    ).toThrow();
  });

  it('rejects speed out of range', async () => {
    const { studioGenerationSchema } = await import(
      '../src/server/validation/studioSchemas'
    );

    expect(() =>
      studioGenerationSchema.parse({
        sessionId: 's1',
        text: 'test',
        voiceId: 'v1',
        speed: 5,
      })
    ).toThrow();

    expect(() =>
      studioGenerationSchema.parse({
        sessionId: 's1',
        text: 'test',
        voiceId: 'v1',
        speed: 0.1,
      })
    ).toThrow();
  });
});
