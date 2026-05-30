'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { BrandLogo } from '@/components/BrandLogo';
import { AppScreen } from '@/types';
import { useUser } from '@/features/auth/context/UserContext';
import { resolveAppPath, resolveLoginPath } from '../navigation';
import { WorkspaceLoadingShell } from './components/WorkspaceLoadingShell';
import { WorkspaceMainApp } from './WorkspaceMainApp';
import { preloadWorkspaceMainApp } from './workspaceMainAppLoader';
import { shouldTrackWorkspaceBootstrapElapsed } from './workspaceBootstrap';

const BOOTSTRAP_STALL_MS = 8_000;

const resolveWorkspaceAuthGateContent = (pathname?: string | null) => {
  const safePath = String(pathname || '').trim().toLowerCase();
  if (safePath.startsWith('/app/voices')) return { eyebrow: 'Voices workspace', title: 'Sign in to open Voices', description: 'Access your voice tools, clone flows, and cast presets.' };
  if (safePath.startsWith('/app/writing')) return { eyebrow: 'Writing workspace', title: 'Sign in to open Writing', description: 'Access your drafts and workspace state.' };
  if (safePath.startsWith('/app/library')) return { eyebrow: 'Novels platform', title: 'Sign in to open Novels', description: 'Access your books, writing progress, and reading history.' };
  if (safePath.startsWith('/app/runs')) return { eyebrow: 'Runs workspace', title: 'Sign in to open Runs', description: 'Access your job history and queue status.' };
  if (safePath.startsWith('/app/admin')) return { eyebrow: 'Admin workspace', title: 'Sign in to open Admin', description: 'Access operational controls and audit tooling.' };
  if (safePath.startsWith('/app/billing')) return { eyebrow: 'Billing workspace', title: 'Sign in to open Billing', description: 'Access your usage, token balance, and checkout history.' };
  return { eyebrow: 'Studio workspace', title: 'Sign in to open Studio', description: 'Access your drafts, engine controls, and generation history.' };
};

// ── Main export ──────────────────────────────────────────────────────────────

export function WorkspaceScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const pathname = location.pathname;
  const { authReady, isAuthenticated } = useUser();
  const [bootStartedAt] = useState<number>(() => Date.now());
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const normalizedPathname = String(pathname || '').trim().toLowerCase();
  const isWorkspaceRootPath = normalizedPathname === '/app';
  const hasBootstrapGraceElapsed = elapsedMs >= BOOTSTRAP_STALL_MS;
  const shouldWarmWorkspaceShell = authReady && isAuthenticated;
  const shouldShowWorkspaceAuthGate = authReady && !isAuthenticated && !isWorkspaceRootPath;
  const workspaceAuthGate = useMemo(() => resolveWorkspaceAuthGateContent(normalizedPathname), [normalizedPathname]);
  const workspaceLoginHref = useMemo(() => resolveLoginPath('login', pathname), [pathname]);
  const workspaceSecondaryHref = '/landing';

  const setScreen = useCallback((screen: AppScreen) => {
    navigate(resolveAppPath(screen), { replace: true });
  }, [navigate]);

  const shouldHoldWorkspaceBootstrap = !authReady && !shouldWarmWorkspaceShell && !hasBootstrapGraceElapsed;
  const shouldRedirectToOnboarding = authReady && !isAuthenticated && isWorkspaceRootPath;

  const loadingLabel = isWorkspaceRootPath ? 'Opening Studio' : 'Restoring your workspace';
  const loadingDescription = isWorkspaceRootPath
    ? "We're checking your session and sending you to the right starting point."
    : 'Reconnecting your account and saved workspace state.';

  useEffect(() => {
    if (!shouldWarmWorkspaceShell) return;
    preloadWorkspaceMainApp();
  }, [shouldWarmWorkspaceShell]);

  useEffect(() => {
    if (!shouldRedirectToOnboarding) return;
    navigate(resolveAppPath(AppScreen.ONBOARDING), { replace: true });
  }, [navigate, shouldRedirectToOnboarding]);

  useEffect(() => {
    if (authReady && !isAuthenticated && !isWorkspaceRootPath) {
      navigate(workspaceLoginHref, { replace: true });
    }
  }, [authReady, isAuthenticated, isWorkspaceRootPath, navigate, workspaceLoginHref]);

  useEffect(() => {
    if (!shouldTrackWorkspaceBootstrapElapsed(authReady)) return;
    const syncElapsed = () => {
      const nextElapsed = Math.max(0, Date.now() - bootStartedAt);
      setElapsedMs((prev) => (prev === nextElapsed ? prev : nextElapsed));
    };
    syncElapsed();
    const timerId = window.setInterval(syncElapsed, 1_000);
    return () => window.clearInterval(timerId);
  }, [authReady, bootStartedAt]);

  const elapsedSeconds = Math.max(0, Math.round(elapsedMs / 1_000));

  // ── 1. Booting (hold) ──
  if (shouldHoldWorkspaceBootstrap) {
    return (
      <WorkspaceLoadingShell
        title={loadingLabel}
        description={loadingDescription}
        loading
        badges={[
          { label: 'Studio', value: 'Ready' },
          { label: 'Voices', value: 'Synced' },
          { label: 'History', value: 'Waiting' },
        ]}
      />
    );
  }

  // ── 2. Redirect to onboarding ──
  if (shouldRedirectToOnboarding) {
    return (
      <WorkspaceLoadingShell
        title="Opening Studio"
        description="New users start with a short onboarding flow so the first step stays clear."
        loginHref={workspaceLoginHref}
        secondaryHref={workspaceSecondaryHref}
        actionLabel="Continue to onboarding"
      />
    );
  }

  // ── 3. Auth gate ──
  if (shouldShowWorkspaceAuthGate) {
    return (
      <WorkspaceLoadingShell
        title={workspaceAuthGate.title}
        description={workspaceAuthGate.description}
        loginHref={workspaceLoginHref}
        secondaryHref={workspaceSecondaryHref}
      />
    );
  }

  // ── 4. Stall ──
  if (!authReady && !shouldWarmWorkspaceShell && hasBootstrapGraceElapsed) {
    return (
      <WorkspaceLoadingShell
        title={isWorkspaceRootPath ? 'Studio is taking longer than usual' : 'Workspace is taking longer than usual'}
        description={isWorkspaceRootPath ? 'Retry, open onboarding directly, or move to sign-in if this session is stale.' : 'Retry or move to sign-in if this browser state is stale.'}
        loginHref={workspaceLoginHref}
        secondaryHref={workspaceSecondaryHref}
      />
    );
  }

  return <WorkspaceMainApp setScreen={setScreen} />;
}
