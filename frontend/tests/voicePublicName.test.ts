import { describe, expect, it } from 'vitest';

import { resolvePublicVoiceLabel } from '../src/shared/voices/voicePublicName';

describe('resolvePublicVoiceLabel', () => {
  it('restores the previously used public label for technical voice tokens', () => {
    expect(resolvePublicVoiceLabel('Fenrir', 'Fenrir', 'Arjun')).toBe('Arjun');
    expect(resolvePublicVoiceLabel('Kore', 'Kore', 'Meera')).toBe('Meera');
  });

  it('keeps existing public labels intact', () => {
    expect(resolvePublicVoiceLabel('Arjun', 'Fenrir', 'v1')).toBe('Arjun');
    expect(resolvePublicVoiceLabel('Meera', 'Kore', 'v2')).toBe('Meera');
  });
});
