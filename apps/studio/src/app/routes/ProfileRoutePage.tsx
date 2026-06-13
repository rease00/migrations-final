import React from 'react';
import { useNavigate } from 'react-router';
import { RouteLoadingFallback } from '@/ui/RouteLoadingFallback';

const Profile = React.lazy(() =>
  import('../../features/profile/Profile').then((m) => ({ default: m.Profile }))
);

export function ProfileRoutePage() {
  return (
    <React.Suspense fallback={<RouteLoadingFallback label="Loading profile…" />}>
      <Profile />
    </React.Suspense>
  );
}
