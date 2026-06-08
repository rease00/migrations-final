import React from 'react';
import { useNavigate } from 'react-router';
import { resolveAppPath, resolveLoginPath } from '../navigation';
import { RouteLoadingFallback } from '@/ui/RouteLoadingFallback';

const Onboarding = React.lazy(() =>
  import('../../features/onboarding/Onboarding').then((m) => ({ default: m.Onboarding }))
);

export function OnboardingRoutePage() {
  const navigate = useNavigate();

  const setScreen = React.useCallback((screen: any) => {
    navigate(resolveAppPath(screen), { replace: true });
  }, [navigate]);

  const openAuthScreen = React.useCallback((mode: any) => {
    navigate(resolveLoginPath(mode), { replace: true });
  }, [navigate]);

  return (
    <React.Suspense fallback={<RouteLoadingFallback label="Loading onboarding…" />}>
      <Onboarding setScreen={setScreen} openAuthScreen={openAuthScreen} />
    </React.Suspense>
  );
}
