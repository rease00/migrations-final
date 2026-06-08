import React, { Suspense, lazy } from 'react';

import { UserProvider } from '@/features/auth/context/UserContext';
import { NotificationProvider } from '../../shared/notifications/NotificationProvider';
import { RouteLoadingFallback } from '@/ui/RouteLoadingFallback';

const NotificationUI = lazy(async () =>
  import('../../shared/notifications/NotificationUI').then((module) => ({ default: module.NotificationUI })),
);

export const FullAppProviders: React.FC<React.PropsWithChildren> = ({ children }) => {
  return (
    <UserProvider>
      <NotificationProvider>
        {children}
        <Suspense fallback={<RouteLoadingFallback variant="inline" label="" className="sr-only" />}>
          <NotificationUI />
        </Suspense>
      </NotificationProvider>
    </UserProvider>
  );
};
