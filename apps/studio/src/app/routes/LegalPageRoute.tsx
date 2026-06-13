import React from 'react';
import { useParams } from 'react-router';
import { resolveLegalDocument } from '../../features/legal/legalContent';
import { RouteLoadingFallback } from '@/ui/RouteLoadingFallback';

const LegalCenter = React.lazy(() =>
  import('../../features/legal/LegalCenter').then((m) => ({ default: m.LegalCenter }))
);

export function LegalPageRoute() {
  const { slug } = useParams();
  const activeDocument = resolveLegalDocument(slug ? `/legal/${slug}` : '/legal');

  return (
    <React.Suspense fallback={<RouteLoadingFallback label="Loading document…" />}>
      <LegalCenter activeDocument={activeDocument} />
    </React.Suspense>
  );
}
