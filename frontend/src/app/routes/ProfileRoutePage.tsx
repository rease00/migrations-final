import React from 'react';
import { useNavigate } from 'react-router';
import { resolveAppPath } from '../navigation';
import { RouteLoadingFallback } from '@/ui/RouteLoadingFallback';

const Profile = React.lazy(() =>
  import('../../features/profile/Profile').then((m) => ({ default: m.Profile }))
);

export function ProfileRoutePage() {
  const navigate = useNavigate();

  const setScreen = React.useCallback((screen: any) => {
    const suffix = typeof window !== 'undefined' ? window.location.search : '';
    navigate(`${resolveAppPath(screen)}${suffix}`, { replace: true });
  }, [navigate]);

  return (
    <React.Suspense fallback={<RouteLoadingFallback label="Loading profile…" />}>
      <Profile setScreen={setScreen} />
    </React.Suspense>
  );
}
