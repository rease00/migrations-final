import React from 'react';
import { useNavigate } from 'react-router-dom';
import { resolveAppPath, resolveLoginPath } from '../navigation';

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
    <React.Suspense fallback={null}>
      <Onboarding setScreen={setScreen} openAuthScreen={openAuthScreen} />
    </React.Suspense>
  );
}
