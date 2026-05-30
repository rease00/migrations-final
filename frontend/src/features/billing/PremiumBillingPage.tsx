'use client';

import React, { useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useOptionalUser } from '@/features/auth/context/UserContext';
import { BillingSurface } from './surface/BillingSurface';

export function PremiumBillingPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const userCtx = useOptionalUser();

  const walletSummary = useMemo(() => {
    if (!userCtx?.stats?.wallet) return null;
    return {
      monthlyFree: Math.max(0, Number(userCtx.stats.wallet.monthlyFreeRemaining || 0)),
      paidBalance: Math.max(0, Number(userCtx.stats.wallet.paidVfBalance || 0)),
      spendableVf: Math.max(
        0,
        Number(
          userCtx.stats.wallet.spendableNowByEngine?.VECTOR ||
          userCtx.stats.wallet.spendableNowByEngine?.PRIME ||
          0
        )
      ),
      hasUnlimitedAccess: Boolean(userCtx.hasUnlimitedAccess),
    };
  }, [userCtx?.stats?.wallet, userCtx?.hasUnlimitedAccess]);

  const handleBackToWorkspace = useCallback(() => {
    const sourceParam = searchParams.get('source');
    const isLibraryPath = window.location.pathname.includes('/library');
    if (sourceParam === 'novels' || isLibraryPath) {
      navigate('/app/library');
    } else {
      navigate('/app/studio');
    }
  }, [navigate, searchParams]);

  const handleRefreshEntitlements = useCallback(async () => {
    if (userCtx?.refreshEntitlements) {
      await userCtx.refreshEntitlements();
    }
  }, [userCtx]);

  return (
    <BillingSurface
      mode="app"
      returnPath="/app/billing"
      appBuyUrl="/app/billing"
      homeUrl="/"
      isAuthenticated={Boolean(userCtx?.isAuthenticated)}
      onBackToWorkspace={handleBackToWorkspace}
      onRefreshEntitlements={handleRefreshEntitlements}
      walletSummary={walletSummary}
    />
  );
}
