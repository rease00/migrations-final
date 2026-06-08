import React from 'react';
import { useNavigate } from 'react-router';
import { resolveAppPath } from '../navigation';
import { RouteLoadingFallback } from '@/ui/RouteLoadingFallback';

const UserIdSetup = React.lazy(() =>
  import('../../features/user-id-setup/UserIdSetup').then((m) => ({ default: m.UserIdSetup }))
);

export function UserIdSetupRoutePage() {
  const navigate = useNavigate();

  const setScreen = React.useCallback((screen: any) => {
    navigate(resolveAppPath(screen), { replace: true });
  }, [navigate]);

  return (
    <React.Suspense fallback={<RouteLoadingFallback label="Loading setup…" />}>
      <UserIdSetup setScreen={setScreen} />
    </React.Suspense>
  );
}
