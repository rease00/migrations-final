import React from 'react';
import { PremiumBillingPage } from './PremiumBillingPage';
import { NovelBillingPage } from '../novel/components/NovelBillingPage';

export const BillingCenter: React.FC = () => {
  const isLibraryPath = typeof window !== 'undefined' && window.location.pathname.includes('/library');
  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[color:var(--vf-color-bg-deep)]">
    {/* DE-003: hex → token (was #020810) */}
      {isLibraryPath ? <NovelBillingPage /> : <PremiumBillingPage />}
    </div>
  );
};

