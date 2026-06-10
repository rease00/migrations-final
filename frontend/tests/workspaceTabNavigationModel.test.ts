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
  it('keeps the create tabs in the studio, voices, readers order', () => {
    const tabs = getWorkspaceTabs(false);
    expect(tabs.map((item) => item.id)).toEqual([
      WorkspaceTab.STUDIO,
      WorkspaceTab.NOVEL,
      WorkspaceTab.VOICE_CLONING,
      WorkspaceTab.BILLING,
    ]);
    expect(tabs.some((item) => item.id === WorkspaceTab.NOVEL && item.label === 'Novels')).toBe(true);
  });

  it('maps the library tab to the canonical library route', () => {
    const result = buildWorkspaceTabNavigationHref(
      'https://v-flow-ai.local/app/voices?billing=success#top',
      WorkspaceTab.NOVEL
    );

    expect(result.tab).toBe(WorkspaceTab.NOVEL);
    expect(result.href).toBe('/app/novel?billing=success#top');
    expect(result.changed).toBe(true);
  });

  it('hydrates the library tab from pathname', () => {
    expect(resolveWorkspaceTabFromPathname('/app/novel')).toBe(WorkspaceTab.NOVEL);
    expect(resolveWorkspaceTabFromPathname('/app/novel/chapter-1')).toBe(WorkspaceTab.NOVEL);
    expect(resolveWorkspaceTabFromPathname('/app/writing')).toBe(WorkspaceTab.NOVEL);
    expect(resolveWorkspaceTabFromPathname('/app/writing/chapter-1')).toBe(WorkspaceTab.NOVEL);
  });

  it('upgrades legacy novel/writing storage to the library tab', () => {
    localStorage.setItem(STORAGE_KEYS.workspaceActiveTab, 'NOVEL');
    expect(resolveWorkspaceTabFromStorage()).toBe(WorkspaceTab.NOVEL);
  });

  it('upgrades legacy WRITING storage to the library tab', () => {
    localStorage.setItem(STORAGE_KEYS.workspaceActiveTab, 'WRITING');
    expect(resolveWorkspaceTabFromStorage()).toBe(WorkspaceTab.NOVEL);
  });
});
