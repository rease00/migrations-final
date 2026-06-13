import React from 'react';
import { useNavigate } from 'react-router';
import { RouteLoadingFallback } from '@/ui/RouteLoadingFallback';

const UserIdSetup = React.lazy(() =>
  import('../../features/user-id-setup/UserIdSetup').then((m) => ({ default: m.UserIdSetup }))
);

export function UserIdSetupRoutePage() {
  return (
    <React.Suspense fallback={<RouteLoadingFallback label="Loading setup…" />}>
      <UserIdSetup />
    </React.Suspense>
  );
}
