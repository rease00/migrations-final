import React from 'react';
import { useNavigate } from 'react-router';
import { resolveLoginPath } from '../navigation';
import { RouteLoadingFallback } from '@/ui/RouteLoadingFallback';

const Onboarding = React.lazy(() =>
  import('../../features/onboarding/Onboarding').then((m) => ({ default: m.Onboarding }))
);

export function OnboardingRoutePage() {
  const navigate = useNavigate();

  const openAuthScreen = React.useCallback((mode: any) => {
    navigate(resolveLoginPath(mode), { replace: true });
  }, [navigate]);

  return (
    <React.Suspense fallback={<RouteLoadingFallback label="Loading onboarding…" />}>
      <Onboarding openAuthScreen={openAuthScreen} />
    </React.Suspense>
  );
}
