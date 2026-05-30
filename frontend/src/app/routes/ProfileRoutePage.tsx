import React from 'react';
import { useNavigate } from 'react-router-dom';
import { resolveAppPath } from '../navigation';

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
    <React.Suspense fallback={null}>
      <Profile setScreen={setScreen} />
    </React.Suspense>
  );
}
