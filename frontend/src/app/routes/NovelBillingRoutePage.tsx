import React from 'react';
import { RouteLoadingFallback } from '@/ui/RouteLoadingFallback';

const NovelBillingPage = React.lazy(() =>
  import('@/features/novel/components/NovelBillingPage').then((m) => ({ default: m.NovelBillingPage }))
);

export function NovelBillingRoutePage() {
  return (
    <React.Suspense fallback={<RouteLoadingFallback label="Loading billing…" />}>
      <NovelBillingPage />
    </React.Suspense>
  );
}
