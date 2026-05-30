import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useUserMock = vi.hoisted(() => vi.fn());
const workspaceMainAppMock = vi.hoisted(() => vi.fn(() => <div data-testid="workspace-main-app-stub">Workspace Main App</div>));

vi.mock('react-router', async (importOriginal) => {
  const original = await importOriginal<typeof import('react-router')>();
  return {
    ...original,
    useLocation: () => ({ pathname: '/app/studio' }),
    useNavigate: () => vi.fn(),
  };
});

vi.mock('react-router-dom', async (importOriginal) => {
  const original = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...original,
    useLocation: () => ({ pathname: '/app/studio' }),
    useNavigate: () => vi.fn(),
  };
});

vi.mock('../src/features/auth/context/UserContext', () => ({
  useUser: () => useUserMock(),
}));

vi.mock('../src/contexts/UserContext', () => ({
  useUser: () => useUserMock(),
  useOptionalUser: () => useUserMock(),
}));

vi.mock('../src/app/workspace/WorkspaceMainApp', () => ({
  WorkspaceMainApp: (...args: unknown[]) => workspaceMainAppMock(...args),
}));

import { WorkspaceRouteEntryScreen } from '../src/app/workspace/WorkspaceRouteEntryScreen';

describe('WorkspaceRouteEntryScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useUserMock.mockReturnValue({ authReady: false, isAuthenticated: false, sessionCookieReady: false });
  });

  it('shows the lightweight handoff shell for cold signed-out sessions', () => {
    const html = renderToStaticMarkup(
      <WorkspaceRouteEntryScreen
        eyebrow="Studio workspace"
        loadingLabel="Opening Studio"
        loadingDescription="Checking your session before loading the full production workspace."
        signInTitle="Sign in to open Studio"
        signInDescription="Drafts, engine controls, and generation history stay inside your secure workspace session."
      />
    );

    expect(html).toContain('Opening Studio');
    expect(html).not.toContain('Workspace Main App');
    expect(workspaceMainAppMock).not.toHaveBeenCalled();
  });

  it('loads the full workspace immediately when the session is warm and authenticated', () => {
    useUserMock.mockReturnValue({ authReady: true, isAuthenticated: true, sessionCookieReady: true });

    const html = renderToStaticMarkup(
      <WorkspaceRouteEntryScreen
        eyebrow="Studio workspace"
        loadingLabel="Opening Studio"
        loadingDescription="Checking your session before loading the full production workspace."
        signInTitle="Sign in to open Studio"
        signInDescription="Drafts, engine controls, and generation history stay inside your secure workspace session."
      />
    );

    expect(html).toContain('Workspace Main App');
    expect(workspaceMainAppMock).toHaveBeenCalledTimes(1);
  });

  it('loads the full workspace once auth is ready for an authenticated user', () => {
    useUserMock.mockReturnValue({ authReady: true, isAuthenticated: true, sessionCookieReady: true });

    const html = renderToStaticMarkup(
      <WorkspaceRouteEntryScreen
        eyebrow="Voices workspace"
        loadingLabel="Opening Voices"
        loadingDescription="Checking your session before loading voice cloning tools and cast presets."
        signInTitle="Sign in to open Voices"
        signInDescription="Voice tools, clone flows, and cast presets stay behind secure workspace access."
      />
    );

    expect(html).toContain('Workspace Main App');
    expect(workspaceMainAppMock).toHaveBeenCalledTimes(1);
  });

  it('shows the sign-in gate once auth resolves for a signed-out user', () => {
    useUserMock.mockReturnValue({ authReady: true, isAuthenticated: false, sessionCookieReady: false });

    const html = renderToStaticMarkup(
      <WorkspaceRouteEntryScreen
        eyebrow="Voices workspace"
        loadingLabel="Opening Voices"
        loadingDescription="Checking your session before loading voice cloning tools and cast presets."
        signInTitle="Sign in to open Voices"
        signInDescription="Voice tools, clone flows, and cast presets stay behind secure workspace access."
      />
    );

    expect(html).toContain('Sign in to open Voices');
    expect(html).toContain('Open secure sign-in');
    expect(html).toContain('Launch soon');
    expect(html).not.toContain('Workspace Main App');
    expect(workspaceMainAppMock).not.toHaveBeenCalled();
  });
});
