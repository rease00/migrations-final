import React, { useCallback, useEffect, useMemo, useState } from 'react';

import { useLocation, useNavigate } from 'react-router';
import { useUser } from '@/features/auth/context/UserContext';
import { resolveLoginPath } from '../navigation';
import { WorkspaceLoadingShell, WorkspaceRouteBadge, DEFAULT_LOADING_BADGES } from './components/WorkspaceLoadingShell';
import { WorkspaceMainApp } from './WorkspaceMainApp';

interface WorkspaceRouteEntryScreenProps {
  eyebrow: string;
  loadingLabel: string;
  loadingDescription: string;
  signInTitle: string;
  signInDescription: string;
  loadingBadges?: WorkspaceRouteBadge[];
  children?: React.ReactNode;
}

const AUTH_GATE_FALLBACK_MS = 1_200;
const WORKSPACE_STYLESHEET_CHECK_DELAY_MS = 1_000;
const WORKSPACE_STYLESHEET_RECOVERY_EVENT = 'vf:workspace-stylesheet-healthcheck-failed';

const hasHealthyWorkspaceStylesheets = (): boolean => {
  if (typeof document === 'undefined') return true;
  // In Vite apps, stylesheets are in /assets/ not /_next/static/css/
  const healthyStylesheets = Array.from(document.styleSheets).filter((sheet) => {
    const href = String((sheet as CSSStyleSheet | null)?.href || '');
    return href.includes('/assets/') || href.length > 0;
  });
  if (healthyStylesheets.length === 0) return false;
  return healthyStylesheets.some((sheet) => {
    const candidate = sheet as CSSStyleSheet;
    try { return candidate.cssRules.length > 0; } catch { return false; }
  });
};

// ── Main export ───────────────────────────────────────────────────────────────

export function WorkspaceRouteEntryScreen({
  loadingLabel,
  loadingDescription,
  signInTitle,
  signInDescription,
  loadingBadges = DEFAULT_LOADING_BADGES,
  children,
}: WorkspaceRouteEntryScreenProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const pathname = location.pathname;
  const { authReady, isAuthenticated, sessionCookieReady } = useUser();
  const [authGateFallbackElapsed, setAuthGateFallbackElapsed] = useState(false);
  const shouldWarmWorkspaceShell = authReady && isAuthenticated && sessionCookieReady;
  const shouldShowOptimisticSignInGate = !authReady && authGateFallbackElapsed;
  const loginHref = useMemo(() => resolveLoginPath('login', pathname), [pathname]);
  const secondaryHref = '/landing';

  useEffect(() => {
    if (!shouldWarmWorkspaceShell) return;
    if (typeof window === 'undefined') return;
    const recoveryTimer = window.setTimeout(() => {
      if (hasHealthyWorkspaceStylesheets()) {
        document.documentElement.removeAttribute('data-vf-workspace-style-fallback');
        return;
      }
      document.documentElement.setAttribute('data-vf-workspace-style-fallback', '1');
      window.dispatchEvent(new CustomEvent(WORKSPACE_STYLESHEET_RECOVERY_EVENT));
    }, WORKSPACE_STYLESHEET_CHECK_DELAY_MS);
    return () => window.clearTimeout(recoveryTimer);
  }, [shouldWarmWorkspaceShell]);

  useEffect(() => {
    if (authReady) {
      setAuthGateFallbackElapsed(false);
      return undefined;
    }
    const timeoutId = window.setTimeout(() => { setAuthGateFallbackElapsed(true); }, AUTH_GATE_FALLBACK_MS);
    return () => window.clearTimeout(timeoutId);
  }, [authReady]);

  if ((authReady && !isAuthenticated) || shouldShowOptimisticSignInGate) {
    return (
      <WorkspaceLoadingShell
        title={signInTitle}
        description={signInDescription}
        loginHref={loginHref}
        secondaryHref={secondaryHref}
      />
    );
  }

  if (!shouldWarmWorkspaceShell) {
    return (
      <WorkspaceLoadingShell
        title={loadingLabel}
        description={loadingDescription}
        loading
        badges={loadingBadges}
      />
    );
  }

  return children ? <>{children}</> : <WorkspaceMainApp />;
}
