import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useUserMock = vi.hoisted(() => vi.fn());
const mainAppMock = vi.hoisted(() => vi.fn(() => <div data-testid="main-app-stub">Main App</div>));
const pathnameMock = vi.hoisted(() => vi.fn());

vi.mock('react-router', async (importOriginal) => {
  const original = await importOriginal<typeof import('react-router')>();
  return {
    ...original,
    useLocation: () => ({ pathname: pathnameMock() }),
    useNavigate: () => vi.fn(),
  };
});

vi.mock('react-router-dom', async (importOriginal) => {
  const original = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...original,
    useLocation: () => ({ pathname: pathnameMock() }),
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
  WorkspaceMainApp: (...args: unknown[]) => mainAppMock(...args),
}));

import { WorkspaceScreen } from '../src/app/workspace/WorkspaceScreen';
import { shouldTrackWorkspaceBootstrapElapsed } from '../src/app/workspace/workspaceBootstrap';

describe('WorkspaceScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pathnameMock.mockReturnValue('/app');
    useUserMock.mockReturnValue({ authReady: false, isAuthenticated: false });
  });

  it('keeps non-root app routes on the lightweight handoff shell while auth is still resolving', () => {
    pathnameMock.mockReturnValue('/app/studio');
    const html = renderToStaticMarkup(
      <WorkspaceScreen />
    );

    expect(html).toContain('Restoring your workspace');
    expect(html).not.toContain('Main App');
    expect(mainAppMock).not.toHaveBeenCalled();
  });

  it('shows the guided entry bootstrap copy on the root app route before auth resolves', () => {
    const html = renderToStaticMarkup(
      <WorkspaceScreen />
    );

    expect(html).toContain('Opening Studio');
    expect(html).not.toContain('Main App');
    expect(mainAppMock).not.toHaveBeenCalled();
  });

  it('hands off to MainApp once auth bootstrap finishes', () => {
    pathnameMock.mockReturnValue('/app/studio');
    useUserMock.mockReturnValue({ authReady: true, isAuthenticated: true });

    const html = renderToStaticMarkup(
      <WorkspaceScreen />
    );

    expect(html).toContain('Main App');
    expect(mainAppMock).toHaveBeenCalledTimes(1);
  });

  it('shows the guided handoff state for signed-out users on /app', () => {
    useUserMock.mockReturnValue({ authReady: true, isAuthenticated: false });

    const html = renderToStaticMarkup(
      <WorkspaceScreen />
    );

    expect(html).toContain('Opening Studio');
    expect(html).toContain('Continue to onboarding');
    expect(html).not.toContain('Main App');
    expect(mainAppMock).not.toHaveBeenCalled();
  });

  it('keeps authenticated writing paths on the workspace app shell handoff', () => {
    pathnameMock.mockReturnValue('/app/writing');
    useUserMock.mockReturnValue({ authReady: true, isAuthenticated: true });

    const html = renderToStaticMarkup(
      <WorkspaceScreen />
    );

    expect(html).toContain('Main App');
    expect(mainAppMock).toHaveBeenCalledTimes(1);
  });

  it('stops tracking bootstrap elapsed time once auth is ready', () => {
    expect(shouldTrackWorkspaceBootstrapElapsed(false)).toBe(true);
    expect(shouldTrackWorkspaceBootstrapElapsed(true)).toBe(false);
  });
});
