import React, { useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { useOptionalUser } from '@/features/auth/context/UserContext';
import { BillingCenter } from './center';
import type { BillingWalletSummary } from './center';

export function PremiumBillingPage() {
  const navigate = useNavigate();
  const userCtx = useOptionalUser();

  const walletSummary: BillingWalletSummary | null = useMemo(() => {
    if (!userCtx?.stats?.wallet) return null;
    const w = userCtx.stats.wallet;
    const limits = userCtx.stats.limits;
    return {
      spendableVf: Math.max(0, Number(w.spendableNowByEngine?.VECTOR || w.spendableNowByEngine?.PRIME || 0)),
      freeRemaining: Math.max(0, Number(w.monthlyFreeRemaining || 0)),
      freeLimit: Math.max(0, Number(w.monthlyFreeLimit || 1000)),
      paidVf: Math.max(0, Number(w.paidVfBalance || 0)),
      vcSpendable: Math.max(0, Number(w.vcSpendableBalance || 0)),
      vcLimit: Math.max(0, Number((w.vcFreeBalance || 0) + (w.vcGrantedBalance || 0) + (w.vcPaidBalance || 0))),
      planKey: (userCtx.stats.planName || 'free').toLowerCase() as any,
      planName: userCtx.stats.planName || 'Free',
      hasUnlimitedAccess: Boolean(userCtx.hasUnlimitedAccess),
      tokenPackDiscountPercent: limits?.tokenPackDiscountPercent || 0,
      vcTokenPackDiscountPercent: limits?.vcTokenPackDiscountPercent || 0,
    };
  }, [userCtx?.stats?.wallet, userCtx?.stats?.planName, userCtx?.stats?.limits, userCtx?.hasUnlimitedAccess]);

  const handleBackToWorkspace = useCallback(() => {
    navigate('/app/studio');
  }, [navigate]);

  const handleRefreshEntitlements = useCallback(async () => {
    if (userCtx?.refreshEntitlements) {
      await userCtx.refreshEntitlements();
    }
  }, [userCtx]);

  return (
    <BillingCenter
      mode="app"
      isAuthenticated={Boolean(userCtx?.isAuthenticated)}
      wallet={walletSummary}
      billingCountry={userCtx?.stats?.billingCountry}
      onBackToWorkspace={handleBackToWorkspace}
      onRefreshEntitlements={handleRefreshEntitlements}
    />
  );
}
