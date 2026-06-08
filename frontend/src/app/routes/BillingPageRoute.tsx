import React from 'react';
import { RouteLoadingFallback } from '@/ui/RouteLoadingFallback';

const PublicBillingPage = React.lazy(() =>
  import('../../features/billing/PublicBillingPage').then((m) => ({ default: m.PublicBillingPage }))
);

export function BillingPageRoute() {
  return (
    <React.Suspense fallback={<RouteLoadingFallback label="Loading plans…" />}>
      <PublicBillingPage />
    </React.Suspense>
  );
}
