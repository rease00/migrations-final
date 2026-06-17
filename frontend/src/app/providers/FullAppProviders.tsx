import React, { Suspense, lazy } from 'react';

import { UserProvider } from '@/features/auth/context/UserContext';
import { NotificationProvider } from '../../shared/notifications/NotificationProvider';
import { RouteLoadingFallback } from '@/ui/RouteLoadingFallback';
import { ThemeWatcher } from './ThemeWatcher';
import { ComputeProvider } from './ComputeProvider';

const NotificationUI = lazy(async () =>
  import('../../shared/notifications/NotificationUI').then((module) => ({ default: module.NotificationUI })),
);

export const FullAppProviders: React.FC<React.PropsWithChildren> = ({ children }) => {
  return (
    <UserProvider>
      <NotificationProvider>
        <ComputeProvider>
          {children}
          {/* ThemeWatcher reactively syncs Zustand theme state → DOM + cookies.
              Must be inside the provider tree so it can subscribe to the store. */}
          <ThemeWatcher />
          <Suspense fallback={<RouteLoadingFallback variant="inline" label="" className="sr-only" />}>
            <NotificationUI />
          </Suspense>
        </ComputeProvider>
      </NotificationProvider>
    </UserProvider>
  );
};
