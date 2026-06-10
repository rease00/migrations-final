import React from 'react';
import { PremiumBillingPage } from './PremiumBillingPage';

export const BillingCenter: React.FC = () => {
  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[color:var(--vf-color-bg-deep)]">
      <PremiumBillingPage />
    </div>
  );
};

