import React from 'react';

const NovelAppPage = React.lazy(() =>
  import('../library/NovelAppPage').then((m) => ({ default: m.NovelAppPage }))
);

export function NovelAppRoutePage() {
  return (
    <React.Suspense fallback={null}>
      <NovelAppPage />
    </React.Suspense>
  );
}
