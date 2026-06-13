import React from 'react';
import { Bell, Coins, Loader2 } from 'lucide-react';
import { type TokenPackKey } from '@services/accountService';
import {
  TOKEN_PACK_MATRIX,
  applyTokenPackDiscount,
  formatInr,
} from '../mainAppHelpers';
import { joinUiFragments } from '@/shared/ui/terminology';
import { BILLING_CHECKOUT_LOCK_MESSAGE, isBillingCheckoutLocked } from '@/shared/billing/checkoutLock';
import { getEngineDisplayName } from '@services/engineDisplay';

interface CreditsSurfaceProps {
  isSheet: boolean;
  isDarkUi: boolean;
  activePlanLabel: string;
  hasUnlimitedAccess: boolean;
  isPaidBillingPlan: boolean;
  setShowSubscriptionModal: (open: boolean) => void;
  currentEngineSpendable: number;
  engine: string;
  balanceRemainingLabel: string;
  walletPaid: number;
  allowedEngineSummary: string;
  tokenPackDiscountPercent: number;
  hasSessionIdentity: boolean;
  openBillingCenter: () => void;
  handleBuyTokenPack: () => Promise<void>;
  creditsActionState: { buyTokenPackDisabled: boolean; redeemCouponDisabled: boolean };
  isBuyingTokenPack: boolean;
  selectedTokenPackMeta: { label: string };
  selectedTokenPack: TokenPackKey;
  setSelectedTokenPack: (key: TokenPackKey) => void;
  selectedTokenPackPriceInr: number;
  selectedTokenPackSavingsInr: number;
  couponCode: string;
  setCouponCode: (code: string) => void;
  handleRedeemCoupon: () => Promise<void>;
  isRedeemingCoupon: boolean;
}

export const CreditsSurface: React.FC<CreditsSurfaceProps> = ({
  isSheet,
  isDarkUi,
  activePlanLabel,
  hasUnlimitedAccess,
  isPaidBillingPlan,
  setShowSubscriptionModal,
  currentEngineSpendable,
  engine,
  balanceRemainingLabel,
  walletPaid,
  allowedEngineSummary,
  tokenPackDiscountPercent,
  hasSessionIdentity,
  openBillingCenter,
  handleBuyTokenPack,
  creditsActionState,
  isBuyingTokenPack,
  selectedTokenPackMeta,
  selectedTokenPack,
  setSelectedTokenPack,
  selectedTokenPackPriceInr,
  selectedTokenPackSavingsInr,
  couponCode,
  setCouponCode,
  handleRedeemCoupon,
  isRedeemingCoupon,
}) => (
  <div
    className={`rounded-2xl border p-3 shadow-xl ${isSheet ? 'max-h-[78dvh] overflow-y-auto' : ''} ${
      isDarkUi ? 'border-slate-700 bg-slate-950/96' : 'border-gray-200 bg-white'
    }`}
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className={`text-xs font-black uppercase tracking-[0.2em] ${isDarkUi ? 'text-cyan-200/80' : 'text-cyan-700/70'}`}>
          Plan & Credits
        </div>
        <div className={`mt-2 text-base font-semibold ${isDarkUi ? 'text-slate-100' : 'text-slate-900'}`}>
          {activePlanLabel} workspace
        </div>
        <div className={`mt-1 text-xs leading-5 ${isDarkUi ? 'text-slate-400' : 'text-gray-500'}`}>
          {hasUnlimitedAccess
            ? 'Unlimited access is active for this account.'
            : isPaidBillingPlan
              ? 'Recurring billing and larger monthly caps are enabled.'
              : 'Upgrade only when you need bigger caps or more engines.'}
        </div>
      </div>
      <button
        onClick={() => setShowSubscriptionModal(true)}
        className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-200 active:scale-95 ${
          isPaidBillingPlan
            ? (isDarkUi ? 'bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25 border border-cyan-400/25 hover:shadow-md hover:shadow-cyan-500/10' : 'bg-cyan-50 text-cyan-700 hover:bg-cyan-100 border border-cyan-200 hover:shadow-md')
            : (isDarkUi ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 shadow-sm shadow-amber-400/20' : 'bg-amber-500 text-white hover:bg-amber-400 shadow-sm shadow-amber-500/20')
        }`}
      >
        {isPaidBillingPlan ? 'Manage' : 'Upgrade'}
      </button>
    </div>

    <div className="mt-3 grid grid-cols-1 gap-2">
      <div className={`rounded-xl border px-3 py-3 ${isDarkUi ? 'border-slate-700 bg-slate-950/70' : 'border-gray-200 bg-gray-50/90'}`}>
        <div className={`text-xs font-bold uppercase tracking-wide ${isDarkUi ? 'text-slate-400' : 'text-gray-500'}`}>Spendable</div>
        <div className={`mt-2 text-sm font-semibold ${isDarkUi ? 'text-slate-100' : 'text-slate-900'}`}>
          {hasUnlimitedAccess ? 'Unlimited' : `${currentEngineSpendable.toLocaleString()} VF`}
        </div>
        <div className={`mt-1 text-xs ${isDarkUi ? 'text-slate-500' : 'text-gray-500'}`}>
          {getEngineDisplayName(engine as any)}
        </div>
        {!hasUnlimitedAccess && (
          <div className="mt-2 h-2 w-full rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-cyan-500 transition-all duration-500 shadow-[0_0_8px_rgba(34,211,238,0.25)]"
              style={{ width: `${Math.min(100, Math.max(5, (currentEngineSpendable / 50000) * 100))}%` }}
            />
          </div>
        )}
      </div>
    </div>

    {!hasUnlimitedAccess && (
      <>
        <div className={`mt-3 rounded-xl border px-3 py-3 text-xs ${isDarkUi ? 'border-slate-700 bg-slate-950/60 text-slate-300' : 'border-gray-200 bg-white/90 text-gray-600'}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">Monthly free pool</span>
            <strong className={isDarkUi ? 'text-slate-100' : 'text-slate-900'}>{balanceRemainingLabel}</strong>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span>Paid VF</span>
            <strong className={isDarkUi ? 'text-slate-100' : 'text-slate-900'}>{walletPaid.toLocaleString()}</strong>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span>Allowed engines</span>
            <strong className={`max-w-[9rem] truncate text-right ${isDarkUi ? 'text-slate-100' : 'text-slate-900'}`}>
              {allowedEngineSummary}
            </strong>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span>Token-pack savings</span>
            <strong className={isDarkUi ? 'text-slate-100' : 'text-slate-900'}>
              {tokenPackDiscountPercent > 0 ? `${tokenPackDiscountPercent}% off` : 'No plan discount'}
            </strong>
          </div>
        </div>

        {!hasSessionIdentity ? (
          <div className={`mt-3 rounded-xl border px-3 py-2.5 text-xs flex items-center gap-2.5 ${
            isDarkUi
              ? 'border-amber-400/30 bg-amber-500/10 text-amber-100'
              : 'border-amber-300 bg-amber-50 text-amber-800'
          }`}>
            <span className="shrink-0 h-4 w-4 flex items-center justify-center rounded-full bg-amber-400/20 text-amber-400 text-[10px] font-bold">!</span>
            <span className="font-medium">Sign in to buy token packs or redeem coupons.</span>
          </div>
        ) : isBillingCheckoutLocked() ? (
          <div className={`mt-3 rounded-xl border px-3 py-2.5 text-xs ${
            isDarkUi
              ? 'border-amber-400/30 bg-amber-500/10 text-amber-100'
              : 'border-amber-300 bg-amber-50 text-amber-800'
          }`}>
            <span className="font-medium">{BILLING_CHECKOUT_LOCK_MESSAGE}</span>
          </div>
        ) : null}

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            onClick={openBillingCenter}
            className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-bold transition-all duration-200 active:scale-[0.97] ${
              isDarkUi
                ? 'border-cyan-400/35 bg-cyan-500/10 text-cyan-100 hover:bg-cyan-500/20 hover:shadow-lg hover:shadow-cyan-500/8'
                : 'border-cyan-300 bg-cyan-50 text-cyan-800 hover:bg-cyan-100 hover:shadow-lg hover:shadow-cyan-500/8'
            }`}
          >
            <Bell size={12} />
            Open Billing
          </button>
          <button
            onClick={() => { void handleBuyTokenPack(); }}
            disabled={creditsActionState.buyTokenPackDisabled}
            className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-bold transition-all duration-200 active:scale-[0.97] disabled:opacity-50 ${
              isDarkUi
                ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/20 hover:shadow-lg hover:shadow-emerald-500/8'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 hover:shadow-lg hover:shadow-emerald-500/8'
            }`}
          >
            {isBuyingTokenPack ? <Loader2 size={12} className="animate-spin" /> : <Coins size={12} />}
            {isBillingCheckoutLocked() ? 'Checkout paused' : `Buy ${selectedTokenPackMeta.label}`}
          </button>
        </div>
        <div className="mt-2">
          <label className={`mb-1 block text-xs font-semibold uppercase tracking-wide ${isDarkUi ? 'text-slate-400' : 'text-gray-500'}`}>
            Token Pack
          </label>
          <select
            value={selectedTokenPack}
            onChange={(event) => setSelectedTokenPack(event.target.value as TokenPackKey)}
            aria-label="Token pack"
            title="Token pack"
            className={`h-8 w-full rounded-lg border px-2 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70 focus-visible:ring-offset-2 transition-colors ${
              isDarkUi
                ? 'border-slate-700 bg-slate-950/70 text-slate-100 focus:border-cyan-400'
                : 'border-gray-200 bg-white text-gray-900 focus:border-cyan-300'
            }`}
          >
            {(Object.keys(TOKEN_PACK_MATRIX) as TokenPackKey[]).map((packKey) => {
              const item = (TOKEN_PACK_MATRIX as any)[packKey];
              const displayPrice = applyTokenPackDiscount(item.baseInr, tokenPackDiscountPercent);
              return (
                <option key={packKey} value={packKey}>
                  {joinUiFragments([item.label, `${item.vf.toLocaleString()} VF`, formatInr(displayPrice)])}
                </option>
              );
            })}
          </select>
          <div className={`mt-1 text-xs ${isDarkUi ? 'text-slate-500' : 'text-gray-500'}`}>
            Checkout price: {formatInr(selectedTokenPackPriceInr)} ({tokenPackDiscountPercent > 0 ? `${tokenPackDiscountPercent}% plan discount saves ${formatInr(selectedTokenPackSavingsInr)}` : 'Standard pricing'})
          </div>
        </div>
        <div className="mt-2 flex items-center gap-1">
          <input
            value={couponCode}
            onChange={(event) => setCouponCode(event.target.value)}
            placeholder="Wallet coupon"
            className={`h-8 min-w-0 flex-1 rounded-lg border px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70 focus-visible:ring-offset-2 transition-colors ${
              isDarkUi
                ? 'border-slate-700 bg-slate-950/70 text-slate-100 placeholder:text-slate-500 focus:border-cyan-400'
                : 'border-gray-200 bg-white text-gray-900 placeholder:text-gray-400 focus:border-cyan-300'
            }`}
          />
          <button
            onClick={() => { void handleRedeemCoupon(); }}
            disabled={creditsActionState.redeemCouponDisabled}
            className={`h-8 rounded-lg border px-2.5 text-xs font-bold disabled:opacity-50 transition-all duration-200 ${
              isDarkUi
                ? 'border-cyan-400/35 text-cyan-200 hover:bg-cyan-500/15 hover:border-cyan-400/50'
                : 'border-cyan-300 text-cyan-700 hover:bg-cyan-100 hover:border-cyan-400'
            }`}
          >
            {isRedeemingCoupon ? <Loader2 size={12} className="animate-spin" /> : 'Redeem'}
          </button>
        </div>
      </>
    )}
  </div>
);
