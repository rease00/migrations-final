'use client';

import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { PremiumBillingPage } from './PremiumBillingPage';
import { NovelBillingPage } from '../novel/components/NovelBillingPage';

export const BillingCenter: React.FC = () => {
  const isLibraryPath = typeof window !== 'undefined' && window.location.pathname.includes('/library');
  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#020810]">
      {isLibraryPath ? <NovelBillingPage /> : <PremiumBillingPage />}
    </div>
  );
};

