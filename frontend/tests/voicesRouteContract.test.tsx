import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getWorkspaceTabs, WorkspaceTab } from '../src/features/workspace/model/tabs';

const workspaceRouteEntryScreenMock = vi.hoisted(() => vi.fn(() => <div data-testid="workspace-screen-stub">Workspace Screen</div>));

vi.mock('../src/app/workspace/WorkspaceRouteEntryScreen', () => ({
  WorkspaceRouteEntryScreen: (...args: unknown[]) => workspaceRouteEntryScreenMock(...args),
}));

import { VoicesRouteScreen as VoicesRoutePage } from '../src/app/voices/VoicesRouteScreen';

describe('voices route contract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps the Voices workspace tab anchored to /app/voices', () => {
    const voicesTab = getWorkspaceTabs(false).find((item) => item.id === WorkspaceTab.VOICE_CLONING);

    expect(voicesTab?.label).toBe('Voices');
    expect(voicesTab?.route).toBe('/app/voices');
  });

  it('routes /app/voices through WorkspaceScreen', () => {
    const html = renderToStaticMarkup(<VoicesRoutePage />);

    expect(html).toContain('Workspace Screen');
    expect(workspaceRouteEntryScreenMock).toHaveBeenCalledTimes(1);
  });
});
