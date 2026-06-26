/**
 * BillingCenter — Unified billing center component.
 *
 * Single source of truth for ALL billing/pricing UX. Replaces the 13
 * fragmented billing surfaces with one cohesive component that handles:
 *
 * 1. Plans — subscription plan comparison and upgrade/downgrade
 * 2. VF Top-Ups — one-time token pack purchases
 * 3. Voice Clone — one-time VC minute pack purchases
 * 4. Invoices — payment history and download
 *
 * Renders in two modes:
 * - "public": unauthenticated pricing page (/pricing)
 * - "app": authenticated workspace billing (/app/billing)
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Zap, Mic,
} from 'lucide-react';
import { toast } from 'sonner';

// ── Shared types ────────────────────────────────────────────────
import type { PlanKey, TokenPackKey, VcTokenPackKey } from '@/shared/plans';
import { SUBSCRIPTION_PLANS, BILLING_TOKEN_PACK_ROWS, BILLING_VC_PACK_ROWS } from '@/shared/plans';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { formatPrice } from '@/shared/billing/currency';

// ── Billing center types ────────────────────────────────────────
import type {
  BillingCenterTab,
  BillingCenterMode,
  BillingWalletSummary,
  BillingCycle,
  PlanCardData,
  PackCardData,
} from './BillingCenter.types';
import { BILLING_CENTER_TABS } from './BillingCenter.types';

// ── Sub-components ──────────────────────────────────────────────
import { BillingTabs } from './BillingTabs';
import { useBillingCurrency, CurrencyToggle } from './CurrencyToggle';
import { useBillingActions } from '../hooks/useBillingActions';

// ── Plans tab ───────────────────────────────────────────────────
import { PlanGrid, FeatureComparison } from '../plans';

// ── Packs tab ───────────────────────────────────────────────────
import { PackGrid, PackSummary, RecentPurchases } from '../packs';
import type { RecentPurchase } from '../packs/RecentPurchases';

// ── Styles ──────────────────────────────────────────────────────
import '../billing.css';

// ────────────────────────────────────────────────────────────────
// Props
// ────────────────────────────────────────────────────────────────

export interface BillingCenterProps {
  /** Rendering mode: 'public' (unauthenticated) or 'app' (workspace). */
  mode: BillingCenterMode;
  /** Current wallet/entitlement summary. */
  wallet?: BillingWalletSummary | null;
  /** Whether the user is authenticated. */
  isAuthenticated?: boolean;
  /** User's billing country code. */
  billingCountry?: string | null;
  /** Return path after checkout. */
  returnPath?: string;
  /** Called after successful checkout to refresh entitlements. */
  onRefreshEntitlements?: () => Promise<void> | void;
  /** Called when back button is clicked (app mode only). */
  onBackToWorkspace?: () => void;
  /** Token pack discount % from the user's plan. */
  tokenPackDiscountPercent?: number;
  /** VC pack discount % from the user's plan. */
  vcTokenPackDiscountPercent?: number;
}

// ────────────────────────────────────────────────────────────────
// Component
// ────────────────────────────────────────────────────────────────

export function BillingCenter({
  mode,
  wallet,
  isAuthenticated = false,
  billingCountry,
  returnPath = '/app/studio',
  onRefreshEntitlements,
  tokenPackDiscountPercent = 0,
  vcTokenPackDiscountPercent = 0,
}: BillingCenterProps) {
  // ── State ───────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<BillingCenterTab>('plans');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [selectedPackKey, setSelectedPackKey] = useState<string>('');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [planLoading, setPlanLoading] = useState(false);
  const [recentPurchases, setRecentPurchases] = useState<RecentPurchase[]>([]);
  const [currency, setCurrency] = useBillingCurrency(
    billingCountry === 'IN' ? 'INR' : 'USD',
  );

  // ── Billing actions hook ────────────────────────────────────
  const billingApi = useBillingActions({
    baseUrl: '/api/v2/billing',
    returnPath: '/app/billing',
  });

  // ── Computed: default wallet ────────────────────────────────
  const w: BillingWalletSummary = wallet ?? {
    spendableVf: 0,
    freeRemaining: 1000,
    freeLimit: 1000,
    paidVf: 0,
    vcSpendable: 0,
    vcLimit: 0,
    planKey: 'free',
    planName: 'Free',
    tokenPackDiscountPercent: 0,
    vcTokenPackDiscountPercent: 0,
  };

  // ── Computed: plan cards ────────────────────────────────────
  const planCards: PlanCardData[] = useMemo(() => {
    const plans = [
      SUBSCRIPTION_PLANS.free,
      SUBSCRIPTION_PLANS.starter,
      SUBSCRIPTION_PLANS.creator,
      SUBSCRIPTION_PLANS.pro,
      SUBSCRIPTION_PLANS.scale,
    ];
    return plans
      .filter((plan) => plan.key !== 'free')
      .filter((plan) => billingCycle === 'monthly' || plan.annualInrPerMonth > 0)
      .map((plan) => ({
      key: plan.key,
      name: plan.name,
      monthlyVf: plan.monthlyVfLimit,
      firstCycleInr: plan.firstCycleInr,
      recurringInr: plan.recurringInr,
      annualInrPerMonth: plan.annualInrPerMonth,
      allowedEngines: [...plan.allowedEngines],
      tokenPackDiscount: plan.tokenPackDiscountPercent,
      earlyAccess: plan.earlyAccess,
      isCurrent: plan.key === w.planKey,
      isFeatured: plan.key === 'creator',
      badge: plan.key === 'starter' && plan.firstCycleInr < plan.recurringInr
        ? `First month ${formatPrice(plan.firstCycleInr, 'INR')}`
        : plan.key === 'scale' && plan.earlyAccess
          ? 'Early Access'
          : undefined,
    }));
  }, [w.planKey, billingCycle]);

  // ── Computed: token pack cards ──────────────────────────────
  const tokenPackCards: PackCardData[] = useMemo(() => {
    return BILLING_TOKEN_PACK_ROWS.map((pack, i) => {
      const costPerUnit = pack.vf > 0 ? pack.priceInr / pack.vf : 0;
      const bestValueIndex = 2; // Boost pack (index 2)
      return {
        key: pack.key,
        label: pack.label,
        amount: pack.vf,
        priceInr: pack.priceInr,
        costPerUnit,
        benefitPercent: pack.benefitPercent,
        unitLabel: 'VF',
        badge: i === bestValueIndex ? 'Best Value'
          : i === BILLING_TOKEN_PACK_ROWS.length - 1 ? 'Most Credits'
          : undefined,
      };
    });
  }, []);

  // ── Computed: VC pack cards ─────────────────────────────────
  const vcPackCards: PackCardData[] = useMemo(() => {
    return BILLING_VC_PACK_ROWS.map((pack) => {
      const costPerUnit = pack.vc > 0 ? pack.priceInr / pack.vc : 0;
      return {
        key: pack.key,
        label: pack.label,
        amount: pack.vc,
        priceInr: pack.priceInr,
        costPerUnit,
        unitLabel: 'Min',
        badge: undefined,
      };
    });
  }, []);

  // ── Selected pack ───────────────────────────────────────────
  const selectedPack = useMemo(() => {
    const allPacks = [...tokenPackCards, ...vcPackCards];
    return allPacks.find((p) => p.key === selectedPackKey) ?? null;
  }, [selectedPackKey, tokenPackCards, vcPackCards]);

  // ── Parse URL search params for tab sync + banners ─────────
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const billingState = params.get('billing');

    if (tabParam) {
      const matched = BILLING_CENTER_TABS.find(t => t.id === tabParam ||
        t.shortLabel.toLowerCase() === tabParam.toLowerCase());
      if (matched) setActiveTab(matched.id);
    }

    if (billingState === 'success') {
      toast.success('Payment successful! Your credits have been added.');
    } else if (billingState === 'cancel') {
      toast('Checkout cancelled. No charges were made.', { icon: 'ℹ️' });
    }
  }, []);

  // ── Handlers ────────────────────────────────────────────────
  const handleCheckout = useCallback(async (packKey: string) => {
    if (!isAuthenticated) {
      window.location.href = `/auth/signup?pack=${packKey}&redirect=/billing`;
      return;
    }
    setCheckoutLoading(true);
    try {
      const isToken = BILLING_TOKEN_PACK_ROWS.some((p) => p.key === packKey);
      const isVc = BILLING_VC_PACK_ROWS.some((p) => p.key === packKey);

      if (isToken) {
        await billingApi.startTokenPackCheckout(packKey as TokenPackKey);
      } else if (isVc) {
        await billingApi.startVcTokenPackCheckout(packKey as VcTokenPackKey);
      }
      onRefreshEntitlements?.();
    } catch (err) {
      console.error('[BillingCenter] Checkout failed:', err);
      toast.error('Checkout failed. Please try again or contact support.');
    } finally {
      setCheckoutLoading(false);
    }
  }, [isAuthenticated, billingApi, onRefreshEntitlements]);

  const handlePlanSelect = useCallback(async (planKey: PlanKey) => {
    if (!isAuthenticated) {
      window.location.href = `/auth/signup?plan=${planKey}&redirect=/billing`;
      return;
    }

    // Don't show confirmation for the current plan or free plan
    if (planKey === w.planKey || planKey === 'free') return;

    // Show confirmation for upgrade/downgrade
    const planData = SUBSCRIPTION_PLANS[planKey];
    if (!planData) return;
    const planName = planData.name || planKey;
    const confirmPrice = planData.firstCycleInr > 0 ? planData.firstCycleInr : planData.recurringInr;
    const confirmed = window.confirm(
      `Switch to ${planName} plan?\n\nYou'll be charged ${formatPrice(confirmPrice, 'INR')}/mo. Your current plan credits remain available until the end of the billing period.`
    );
    if (!confirmed) return;

    setPlanLoading(true);
    try {
      await billingApi.startRazorpayCheckout(planKey as any);
      onRefreshEntitlements?.();
    } catch (err) {
      console.error('[BillingCenter] Plan checkout failed:', err);
      toast.error('Checkout failed. Please try again or contact support.');
    } finally {
      setPlanLoading(false);
    }
  }, [isAuthenticated, w.planKey, billingApi, onRefreshEntitlements]);

  // ── Render ──────────────────────────────────────────────────
  return (
    <div className="bc-shell">
      {/* ═══════════════════════════════════════════════════════════
          Unified Header: Tabs + Controls (currency + billing cycle)
          ═══════════════════════════════════════════════════════════ */}
      <header className="bc-header">
        {/* Tab Navigation */}
        <BillingTabs activeTab={activeTab} onChange={setActiveTab} />

        {/* Control bar — billing cycle (Plans only) + currency (all tabs) */}
        <div className="bc-control-bar">
          <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-center gap-3 px-4">
            {/* Monthly/Annual toggle — only visible on Plans tab */}
            {activeTab === 'plans' && (
              <>
                <div className="inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/5 px-4 py-1.5">
                  <span className={`text-xs font-medium transition-colors ${billingCycle === 'monthly' ? 'text-white' : 'text-slate-400'}`}>
                    Monthly
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={billingCycle === 'annual'}
                    aria-label="Toggle annual billing"
                    onClick={() => setBillingCycle(billingCycle === 'monthly' ? 'annual' : 'monthly')}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/50 ${billingCycle === 'annual' ? 'bg-cyan-500' : 'bg-slate-600'}`}
                  >
                    <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${billingCycle === 'annual' ? 'translate-x-4' : 'translate-x-0'}`} />
                  </button>
                  <span className={`text-xs font-medium transition-colors ${billingCycle === 'annual' ? 'text-white' : 'text-slate-400'}`}>
                    Annual
                    <span className="ml-1 rounded-full bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-400">
                      Save 15%
                    </span>
                  </span>
                </div>

                {/* Divider */}
                <div className="h-4 w-px bg-white/10" aria-hidden="true" />
              </>
            )}

            {/* Currency selector — always visible on all tabs */}
            <CurrencyToggle currency={currency} onChange={setCurrency} />
          </div>
        </div>
      </header>

      {/* ═══════════════════════════════════════════════════════════
          Tab Content
          ═══════════════════════════════════════════════════════════ */}
      <main className="mx-auto w-full max-w-5xl px-4 py-6">

        {/* ═══════ PLANS TAB ═══════ */}
        {activeTab === 'plans' && (
          <div role="tabpanel" id="billing-panel-plans" aria-labelledby="billing-tab-plans" className="lp-pricing">

            {/* Section head */}
            <div className="lp-section-head mb-6 text-center" data-vf-reveal="true">
              <p className="lp-eyebrow">Simple pricing</p>
              <h2 className="lp-section-title">
                {billingCycle === 'annual' ? 'Annual plans — save 15%.' : 'One transparent plan lane. No surprises.'}
              </h2>
              <p className="lp-section-sub">
                {billingCycle === 'annual'
                  ? 'Billed annually. All plans include free signup credits and the same core features.'
                  : 'Pick the tier that matches your volume. All plans include free signup credits, monthly renewals, and the same core features.'}
              </p>
            </div>

            {/* Signup bonus banner */}
            <div className="mx-auto mb-6 max-w-xl rounded-2xl border border-amber-400/20 bg-gradient-to-r from-amber-500/8 to-amber-400/5 px-4 py-2.5 text-center text-xs text-amber-200 backdrop-blur-sm">
              🎁 <strong>1,000 VF free</strong> on signup — no credit card required
            </div>

            {/* Plan Cards Grid — one row */}
            <PlanGrid
              plans={planCards}
              currency={currency}
              billingCycle={billingCycle}
              onSelect={handlePlanSelect}
              loading={planLoading}
            />

            {/* Feature Comparison */}
            <div className="mt-6">
              <FeatureComparison
                currency={currency}
                billingCycle={billingCycle}
              />
            </div>

            {/* Footnote */}
            <p className="lp-pricing-footnote mt-5">
              All payments processed in INR via{' '}
              <a href="https://razorpay.com" target="_blank" rel="noopener noreferrer" className="lp-pricing-footnote__link">Razorpay</a>.
              Need custom terms?{' '}
              <a href="/contact" className="lp-pricing-footnote__link">Contact us</a>.
            </p>
          </div>
        )}

        {/* ═══════ VF TOP-UPS TAB ═══════ */}
        {activeTab === 'vf-topup' && (
          <div role="tabpanel" id="billing-panel-vf-topup" aria-labelledby="billing-tab-vf-topup" className="space-y-8">
            {/* Header */}
            <div className="text-center">
              <h2 className="lp-section-title text-xl font-bold">VF Token Top-Up Packs</h2>
              <p className="lp-section-sub mt-1 text-sm">
                Buy production credits anytime · No subscription required · Valid for 2 months
              </p>
            </div>

            {/* Pack Grid */}
            <PackGrid
              packs={tokenPackCards}
              currency={currency}
              selectedKey={selectedPackKey}
              onSelect={setSelectedPackKey}
            />

            {/* Selected Pack Summary */}
            {selectedPack && (
              <PackSummary
                pack={selectedPack}
                currency={currency}
                discountPercent={tokenPackDiscountPercent}
                onCheckout={handleCheckout}
                loading={checkoutLoading}
              />
            )}

            {/* Engine Cost Reference */}
            <div className="mx-auto max-w-2xl rounded-xl border border-white/5 bg-white/[0.01] p-4 text-center text-xs text-slate-500">
              <span className="font-medium text-slate-400">Transparent pricing: </span>
              VECTOR: 1 VF/char · PRIME: 1.5 VF/char · PRIME_V2: 2 VF/char
              <span className="ml-2 text-slate-600">— Higher quality = more credits per character</span>
            </div>
          </div>
        )}

        {/* ═══════ VOICE CLONE TAB ═══════ */}
        {activeTab === 'vc-topup' && (
          <div role="tabpanel" id="billing-panel-vc-topup" aria-labelledby="billing-tab-vc-topup" className="space-y-8">
            {/* Header */}
            <div className="text-center">
              <h2 className="lp-section-title text-xl font-bold">Voice Clone Minutes</h2>
              <p className="lp-section-sub mt-1 text-sm">
                Purchase additional voice cloning minutes · Valid for 2 months
              </p>
            </div>

            {/* Pack Grid */}
            <PackGrid
              packs={vcPackCards}
              currency={currency}
              selectedKey={selectedPackKey}
              onSelect={setSelectedPackKey}
            />

            {/* Selected Pack Summary */}
            {selectedPack && (
              <PackSummary
                pack={selectedPack}
                currency={currency}
                discountPercent={vcTokenPackDiscountPercent}
                onCheckout={handleCheckout}
                loading={checkoutLoading}
              />
            )}
          </div>
        )}

      </main>

      {/* Footer: Legal + Trust */}
      <footer className="bc-footer">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 text-center text-xs text-slate-600">
          All payments processed in INR via Razorpay · Secure checkout ·
          <a href="/legal/terms" className="ml-1 underline hover:text-slate-400">Terms</a> ·
          <a href="/legal/privacy" className="ml-1 underline hover:text-slate-400">Privacy</a> ·
          <a href="/legal/refunds" className="ml-1 underline hover:text-slate-400">Refunds</a>
        </div>
      </footer>
    </div>
  );
}

export default BillingCenter;
