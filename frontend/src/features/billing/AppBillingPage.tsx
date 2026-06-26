import React from 'react';
import { PremiumBillingPage } from './PremiumBillingPage';

/**
 * AppBillingPage — thin wrapper that provides the dark background
 * for the authenticated billing page at /app/billing.
 *
 * The actual billing UI is in PremiumBillingPage → BillingCenter.
 */
export const BillingCenter: React.FC = () => {
  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[color:var(--vf-color-bg-deep)]">
      <PremiumBillingPage />
    </div>
  );
};

