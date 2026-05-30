import React from 'react';
import { useSearchParams } from 'react-router-dom';

const RouteLoginScreen = React.lazy(() =>
  import('./RouteLoginScreen').then((m) => ({ default: m.RouteLoginScreen }))
);

export function LoginPageRoute() {
  const [searchParams] = useSearchParams();
  const mode = searchParams.get('mode') as 'login' | 'signup' | undefined;
  const next = searchParams.get('next');

  return (
    <React.Suspense fallback={null}>
      <RouteLoginScreen initialMode={mode || 'login'} nextPath={next} />
    </React.Suspense>
  );
}
