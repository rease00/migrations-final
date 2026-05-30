import React from 'react';
import { useNavigate } from 'react-router-dom';
import { resolveAppPath } from '../navigation';

const UserIdSetup = React.lazy(() =>
  import('../../features/user-id-setup/UserIdSetup').then((m) => ({ default: m.UserIdSetup }))
);

export function UserIdSetupRoutePage() {
  const navigate = useNavigate();
  
  const setScreen = React.useCallback((screen: any) => {
    navigate(resolveAppPath(screen), { replace: true });
  }, [navigate]);

  return (
    <React.Suspense fallback={null}>
      <UserIdSetup setScreen={setScreen} />
    </React.Suspense>
  );
}
