import { Suspense, lazy, type PropsWithChildren } from 'react';

import { UserProvider } from '@/features/auth/context/UserContext';
import { NotificationProvider } from '../../shared/notifications/NotificationProvider';
import { RouteLoadingFallback } from '@/ui/RouteLoadingFallback';

const NotificationUI = lazy(async () =>
  import('../../shared/notifications/NotificationUI').then((module) => ({ default: module.NotificationUI })),
);

/**
 * Landing-app providers.
 *
 * Provides shared context (auth/user, notifications) without the
 * studio-only ThemeWatcher (which depends on useUiStore — not present
 * in the landing app bundle). Theme is handled via SSR cookie hydration.
 */
export function FullAppProviders({ children }: PropsWithChildren) {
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
}
