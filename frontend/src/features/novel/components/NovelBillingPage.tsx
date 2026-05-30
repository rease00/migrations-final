'use client';

import React, { useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useOptionalUser } from '@/features/auth/context/UserContext';
import { BillingSurface } from '../../billing/surface/BillingSurface';

export function NovelBillingPage() {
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
    navigate('/app/library');
  }, [navigate]);

  const handleRefreshEntitlements = useCallback(async () => {
    if (userCtx?.refreshEntitlements) {
      await userCtx.refreshEntitlements();
    }
  }, [userCtx]);

  return (
    <BillingSurface
      mode="app"
      returnPath="/app/library/billing"
      appBuyUrl="/app/library/billing"
      homeUrl="/"
      isAuthenticated={Boolean(userCtx?.isAuthenticated)}
      onBackToWorkspace={handleBackToWorkspace}
      onRefreshEntitlements={handleRefreshEntitlements}
      walletSummary={walletSummary}
    />
  );
}
