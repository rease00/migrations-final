'use client';

import React from 'react';
import type { AuthRouteMode } from '../navigation';
import { RouteLoginScreen } from './RouteLoginScreen';

interface LoginRouteClientProps {
  initialMode?: AuthRouteMode;
  nextPath?: string | null;
}

export function LoginRouteClient({ initialMode, nextPath }: LoginRouteClientProps) {
  return <RouteLoginScreen {...(initialMode !== undefined ? { initialMode } : {})} {...(nextPath !== undefined ? { nextPath } : {})} />;
}
