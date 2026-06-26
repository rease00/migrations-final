import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WorkspaceTab, getWorkspaceTabs } from '../src/features/workspace/model/tabs';
import {
  buildWorkspaceTabNavigationHref,
  resolveWorkspaceTabFromPathname,
  resolveWorkspaceTabFromStorage,
} from '../src/app/workspace/mainAppHelpers';
import { STORAGE_KEYS } from '../src/shared/storage/keys';

const storageState = new Map<string, string>();

beforeEach(() => {
  storageState.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storageState.get(key) || null,
    setItem: (key: string, value: string) => {
      storageState.set(key, String(value));
    },
    removeItem: (key: string) => {
      storageState.delete(key);
    },
    clear: () => {
      storageState.clear();
    },
  } as unknown as Storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('workspace tab navigation model', () => {
  it('keeps the create tabs in the studio, voices order', () => {
    const tabs = getWorkspaceTabs(false);
    expect(tabs.map((item) => item.id)).toEqual([
      WorkspaceTab.STUDIO,
      WorkspaceTab.VOICE_CLONING,
    ]);
  });

  it('maps the voices tab to the canonical voices route', () => {
    const result = buildWorkspaceTabNavigationHref(
      'https://v-flow-ai.local/app/studio?billing=success#top',
      WorkspaceTab.VOICE_CLONING
    );

    expect(result.tab).toBe(WorkspaceTab.VOICE_CLONING);
    expect(result.href).toBe('/app/voices?billing=success#top');
    expect(result.changed).toBe(true);
  });

  it('hydrates the voices tab from pathname', () => {
    expect(resolveWorkspaceTabFromPathname('/app/voices')).toBe(WorkspaceTab.VOICE_CLONING);
    expect(resolveWorkspaceTabFromPathname('/app/voice-lab')).toBe(WorkspaceTab.VOICE_CLONING);
  });

  it('upgrades legacy WRITING storage to the studio tab', () => {
    localStorage.setItem(STORAGE_KEYS.workspaceActiveTab, 'WRITING');
    expect(resolveWorkspaceTabFromStorage()).toBe(WorkspaceTab.STUDIO);
  });
});
