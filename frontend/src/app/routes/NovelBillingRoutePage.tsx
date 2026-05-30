import React from 'react';

const NovelBillingPage = React.lazy(() =>
  import('@/features/novel/components/NovelBillingPage').then((m) => ({ default: m.NovelBillingPage }))
);

export function NovelBillingRoutePage() {
  return (
    <React.Suspense fallback={null}>
      <NovelBillingPage />
    </React.Suspense>
  );
}
