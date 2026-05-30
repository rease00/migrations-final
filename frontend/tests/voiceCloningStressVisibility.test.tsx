import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useUserMock = vi.hoisted(() => vi.fn());

vi.mock('../src/features/auth/context/UserContext', () => ({
  useUser: () => useUserMock(),
}));

vi.mock('../src/contexts/UserContext', () => ({
  useUser: () => useUserMock(),
  useOptionalUser: () => useUserMock(),
}));

import { VoiceCloningTabContent } from '../src/features/voice-cloning/VoiceCloningTabContent';

describe('Voice cloning stress control visibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useUserMock.mockReturnValue({ user: null });
  });

  it('emits workspace layout marker when requested', () => {
    useUserMock.mockReturnValue({
      user: { isAdmin: false, adminActor: null },
    });

    const html = renderToStaticMarkup(<VoiceCloningTabContent layout="workspace" />);
    expect(html).toContain('data-voice-clone-layout=\"workspace\"');
  });

  it('can hide the workspace rail when the parent workspace does not need a third panel', () => {
    useUserMock.mockReturnValue({
      user: { isAdmin: false, adminActor: null },
    });

    const html = renderToStaticMarkup(<VoiceCloningTabContent layout="workspace" showRail={false} />);
    expect(html).toContain('data-voice-clone-layout=\"workspace\"');
    expect(html).not.toContain('Session status');
  });

  it('shows Seed VC v2 and removes the legacy extraction tab from the primary nav', () => {
    useUserMock.mockReturnValue({
      user: { isAdmin: false, adminActor: null },
    });

    const html = renderToStaticMarkup(<VoiceCloningTabContent />);
    expect(html).toContain('Seed VC v2');
    expect(html).not.toContain('Extract Voice + BG</span>');
  });
});
