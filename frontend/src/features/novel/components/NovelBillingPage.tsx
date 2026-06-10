import React, { useMemo, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useOptionalUser } from "@/features/auth/context/UserContext";
import { BillingSurface } from "../../billing/surface/BillingSurface";

export function NovelBillingPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const userCtx = useOptionalUser();

  const walletSummary = useMemo(() => {
    if (!userCtx?.stats?.wallet) return null;
    return {
      monthlyFree: Math.max(
        0,
        Number(userCtx.stats.wallet.monthlyFreeRemaining || 0),
      ),
      paidBalance: Math.max(0, Number(userCtx.stats.wallet.paidVfBalance || 0)),
      spendableVf: Math.max(
        0,
        Number(
          userCtx.stats.wallet.spendableNowByEngine?.VECTOR ||
            userCtx.stats.wallet.spendableNowByEngine?.PRIME ||
            0,
        ),
      ),
      hasUnlimitedAccess: Boolean(userCtx.hasUnlimitedAccess),
    };
  }, [userCtx?.stats?.wallet, userCtx?.hasUnlimitedAccess]);

  const isNovelApp =
    typeof window !== "undefined" &&
    !window.location.pathname.startsWith("/app/");

  const handleBackToWorkspace = useCallback(() => {
    navigate(isNovelApp ? "/library" : "/app/novel");
  }, [navigate, isNovelApp]);

  const handleRefreshEntitlements = useCallback(async () => {
    if (userCtx?.refreshEntitlements) {
      await userCtx.refreshEntitlements();
    }
  }, [userCtx]);

  return (
    <BillingSurface
      mode="app"
      returnPath={isNovelApp ? "/billing" : "/app/library/billing"}
      appBuyUrl={isNovelApp ? "/billing" : "/app/library/billing"}
      homeUrl={isNovelApp ? "/library" : "/"}
      isAuthenticated={Boolean(userCtx?.isAuthenticated)}
      onBackToWorkspace={handleBackToWorkspace}
      onRefreshEntitlements={handleRefreshEntitlements}
      walletSummary={walletSummary}
    />
  );
}
