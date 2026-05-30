import React from 'react';

const PublicBillingPage = React.lazy(() =>
  import('../../features/billing/PublicBillingPage').then((m) => ({ default: m.PublicBillingPage }))
);

export function BillingPageRoute() {
  return (
    <React.Suspense fallback={null}>
      <PublicBillingPage />
    </React.Suspense>
  );
}
