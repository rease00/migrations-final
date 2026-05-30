import React from 'react';
import { useParams } from 'react-router-dom';
import { resolveLegalDocument } from '../../features/legal/legalContent';

const LegalCenter = React.lazy(() =>
  import('../../features/legal/LegalCenter').then((m) => ({ default: m.LegalCenter }))
);

export function LegalPageRoute() {
  const { slug } = useParams();
  const activeDocument = resolveLegalDocument(slug ? `/legal/${slug}` : '/legal');
  
  return (
    <React.Suspense fallback={null}>
      <LegalCenter activeDocument={activeDocument} />
    </React.Suspense>
  );
}
