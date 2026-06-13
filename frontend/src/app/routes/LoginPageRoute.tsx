import React from 'react';
import { useSearchParams } from 'react-router';

import "../../styles/login.css";
import "../../styles/auth-onboarding.css";

import { RouteLoginScreen } from './RouteLoginScreen';

export function LoginPageRoute() {
  const [searchParams] = useSearchParams();
  const mode = searchParams.get('mode') as 'login' | 'signup' | undefined;
  const next = searchParams.get('next');

  return (
    <RouteLoginScreen initialMode={mode || 'login'} nextPath={next} />
  );
}
