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
import { useLocation } from 'react-router';
import {
  Zap, Mic, ArrowLeft,
} from 'lucide-react';
import { useNotifications } from '@/shared/notifications/NotificationProvider';

// ── Shared types ────────────────────────────────────────────────
import type { PlanKey, TokenPackKey, VcTokenPackKey } from '@/shared/plans';
import { SUBSCRIPTION_PLANS, BILLING_TOKEN_PACK_ROWS, BILLING_VC_PACK_ROWS, ENGINE_VF_RATES } from '@/shared/plans';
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
  onBackToWorkspace,
  onRefreshEntitlements,
  tokenPackDiscountPercent = 0,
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

  // ── Notification hook ───────────────────────────────────────
  const { notifySuccess, notifyError, notifyInfo } = useNotifications();

  // ── Billing actions hook ────────────────────────────────────
  const billingApi = useBillingActions({
    baseUrl: '/api/v2/billing',
    returnPath: returnPath || '/app/studio',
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
  };

  // ── Computed: plan cards (paid plans only) ──────────────────
  const planCards: PlanCardData[] = useMemo(() => {
    const plans = [
      SUBSCRIPTION_PLANS.starter,
      SUBSCRIPTION_PLANS.creator,
      SUBSCRIPTION_PLANS.pro,
      SUBSCRIPTION_PLANS.creator_pro,
      SUBSCRIPTION_PLANS.business,
    ];
    return plans
      .filter((plan) => billingCycle === 'monthly' || (billingCycle === 'half_yearly' ? plan.halfYearlyInrPerMonth > 0 : plan.annualInrPerMonth > 0))
      .map((plan) => ({
      key: plan.key,
      name: plan.name,
      monthlyVf: plan.monthlyVfLimit,
      monthlyTextLimit: plan.monthlyTextLimit,
      maxCharsPerGen: plan.maxCharsPerGen,
      approxMinutesMin: Math.round(plan.monthlyVfLimit / Math.max(...plan.allowedEngines.map(e => ENGINE_VF_RATES[e])) / 750),
      approxMinutesMax: Math.round(plan.monthlyVfLimit / Math.min(...plan.allowedEngines.map(e => ENGINE_VF_RATES[e])) / 750),
      firstCycleInr: plan.firstCycleInr,
      recurringInr: plan.recurringInr,
      annualInrPerMonth: plan.annualInrPerMonth,
      halfYearlyInrPerMonth: plan.halfYearlyInrPerMonth,
      allowedEngines: [...plan.allowedEngines],
      tokenPackDiscount: plan.tokenPackDiscountPercent,
      earlyAccess: plan.earlyAccess,
      queueLimit: plan.queueLimit,
      batchLimit: plan.batchLimit,
      isCurrent: plan.key === w.planKey,
      isFeatured: plan.key === 'creator',
      badge: plan.key === 'starter' && plan.firstCycleInr < plan.recurringInr
        ? `First month ${formatPrice(plan.firstCycleInr, 'INR')}`
        : plan.earlyAccess
          ? 'Early Access'
          : undefined,
    }));
  }, [w.planKey, billingCycle]);

  // ── Computed: token pack cards ──────────────────────────────
  const tokenPackCards: PackCardData[] = useMemo(() => {
    return BILLING_TOKEN_PACK_ROWS.map((pack, i) => {
      const costPerUnit = pack.vf > 0 ? pack.priceInr / pack.vf : 0;
      const bestValueIndex = 2; // Booster pack (index 2)
      return {
        key: pack.key,
        label: pack.label,
        amount: pack.vf,
        priceInr: pack.priceInr,
        costPerUnit,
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
      notifySuccess('Payment successful! Your credits have been added.');
      // Clean URL param
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('billing');
      cleanUrl.searchParams.delete('tab');
      window.history.replaceState({}, '', cleanUrl.toString());
    } else if (billingState === 'cancel') {
      notifyInfo('Checkout cancelled. No charges were made.');
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('billing');
      cleanUrl.searchParams.delete('tab');
      window.history.replaceState({}, '', cleanUrl.toString());
    }
  }, []);

  // ── Handlers ────────────────────────────────────────────────
  const handleCheckout = useCallback(async (packKey: string) => {
    if (!isAuthenticated) {
      const resumePath = `/app/studio?billing_open=1`;
      window.location.href = `/app/login?mode=signup&next=${encodeURIComponent(resumePath)}`;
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
      notifyError('Checkout failed. Please try again or contact support.');
    } finally {
      setCheckoutLoading(false);
    }
  }, [isAuthenticated, billingApi, onRefreshEntitlements]);

  const handlePlanSelect = useCallback(async (planKey: PlanKey) => {
    if (!isAuthenticated) {
      const resumePath = `/app/studio?billing_open=1`;
      window.location.href = `/app/login?mode=signup&next=${encodeURIComponent(resumePath)}`;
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
      notifyError('Checkout failed. Please try again or contact support.');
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
        {/* Back button + Tab Navigation row */}
        <div className="flex items-center justify-center gap-3 relative">
          {/* Back button (app mode only) — absolute left */}
          {mode === 'app' && onBackToWorkspace && (
            <button
              type="button"
              onClick={onBackToWorkspace}
              aria-label="Back to workspace"
              className="absolute left-0 flex h-8 w-8 items-center justify-center rounded-full border border-white/10 text-slate-400 hover:border-white/20 hover:bg-white/5 hover:text-white transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <BillingTabs activeTab={activeTab} onChange={setActiveTab} />
        </div>

        {/* Control bar — billing cycle (Plans only) + currency (all tabs) */}
        <div className="bc-control-bar">
          <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-center gap-3 px-4">
            {/* Monthly/Annual toggle — only visible on Plans tab */}
            {activeTab === 'plans' && (
              <>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-2 py-1 text-xs font-medium rounded-full transition-colors ${
                      billingCycle === 'monthly'
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('half_yearly')}
                    className={`px-2 py-1 text-xs font-medium rounded-full transition-colors ${
                      billingCycle === 'half_yearly'
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    6-Month
                    <span className="ml-1 rounded-full bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-400">Save 10%</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('annual')}
                    className={`px-2 py-1 text-xs font-medium rounded-full transition-colors ${
                      billingCycle === 'annual'
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Annual
                    <span className="ml-1 rounded-full bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-400">
                      Save 15%
                    </span>
                  </button>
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
              <p className="lp-eyebrow">Plans &amp; pricing</p>
              <h2 className="lp-section-title">
                {billingCycle === 'annual'
                  ? 'Annual billing — save up to 15%.'
                  : billingCycle === 'half_yearly'
                    ? '6-month billing — save up to 10%.'
                    : 'Straightforward plans for every scale.'}
              </h2>
              <p className="lp-section-sub">
                {billingCycle === 'annual'
                  ? 'Billed annually. Includes the same features, engines, and free signup credits as monthly — at a lower effective rate.'
                  : billingCycle === 'half_yearly'
                    ? 'Billed every 6 months. Save 10% vs monthly billing with the same features, engines, and free signup credits.'
                    : 'Choose a monthly plan or pay annually for a discount. All plans include free signup credits, monthly renewals, and access to the same core features.'}
              </p>
            </div>

            {/* Plan Cards Grid — one row */}
            <PlanGrid
              plans={planCards}
              currency={currency}
              billingCycle={billingCycle}
              onSelect={handlePlanSelect}
              loading={planLoading}
            />

            {/* Payment trust badges */}
            <div className="mx-auto mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <svg className="size-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
                Secured with 256-bit TLS
              </span>
              <span className="inline-flex items-center gap-1.5">
                <svg className="size-3.5 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>
                Payments by Razorpay
              </span>
              <span className="inline-flex items-center gap-1.5">
                <svg className="size-3.5 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                All prices in INR
              </span>
            </div>

            {/* Feature Comparison */}
            <div className="mt-5">
              <FeatureComparison
                currency={currency}
                billingCycle={billingCycle}
              />
            </div>

            {/* Enterprise CTA */}
            <div className="mx-auto mt-5 max-w-2xl rounded-2xl border border-white/[0.04] bg-gradient-to-r from-white/[0.01] to-white/[0.02] px-6 py-5 text-center backdrop-blur-sm">
              <p className="text-sm font-medium text-white">Need a custom plan for your team?</p>
              <p className="mt-1 text-xs text-slate-400">
                Volume discounts, dedicated support, custom contracts, SSO, and more.
                {' '}<a href="/contact" className="font-medium text-cyan-400 hover:text-cyan-300 underline underline-offset-2">Contact sales →</a>
              </p>
            </div>

            {/* Footnote */}
            <p className="lp-pricing-footnote mt-4">
              All payments processed in INR via{' '}
              <a href="https://razorpay.com" target="_blank" rel="noopener noreferrer" className="lp-pricing-footnote__link">Razorpay</a>.
              Need custom terms?{' '}
              <a href="/contact" className="lp-pricing-footnote__link">Contact us</a>.
            </p>

            {/* Pricing FAQs */}
            <div className="mx-auto mt-8 max-w-2xl border-t border-white/[0.04] pt-6">
              <h3 className="mb-4 text-center text-xs font-semibold uppercase tracking-widest text-slate-500">Frequently Asked Questions</h3>
              <div className="space-y-3">
                {[
                  { q: 'When do my VF credits reset?', a: 'Your VF allowance resets at the start of each billing cycle. Unused credits roll over for up to 1 month — up to 3× your monthly quota — as long as you stay on a paid plan.' },
                  { q: 'Can I switch plans anytime?', a: 'Yes — upgrade or downgrade at any time. If you upgrade, unused credits from your current plan roll forward. Downgrades take effect at the end of your billing period.' },
                  { q: 'What payment methods are accepted?', a: 'All major credit/debit cards (Visa, Mastercard, Amex), UPI, and Netbanking — powered by Razorpay. International cards accepted. All prices in INR.' },
                  { q: 'Is there a refund policy?', a: 'First-time subscriptions are refundable within 7 days of purchase. Token packs and voice clone packs are non-refundable. Contact support@v-flow-ai.com with your invoice number.' },
                ].map((faq, i) => (
                  <details key={i} className="group rounded-xl border border-white/[0.04] bg-white/[0.01] transition-colors hover:border-white/[0.08]">
                    <summary className="flex cursor-pointer items-center justify-between px-4 py-3 text-sm text-slate-300 group-open:text-white">
                      {faq.q}
                      <svg className="size-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                    </summary>
                    <p className="border-t border-white/[0.04] px-4 pb-3 pt-2 text-xs leading-relaxed text-slate-400">{faq.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ═══════ VF TOP-UPS TAB ═══════ */}
        {activeTab === 'vf-topup' && (
          <div role="tabpanel" id="billing-panel-vf-topup" aria-labelledby="billing-tab-vf-topup" className="space-y-8">
            {/* Header */}
            <div className="text-center">
              <h2 className="lp-section-title text-xl font-bold">VF Credit Top-Up Packs</h2>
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
              VECTOR: 1 VF/char · PRIME: 1.5 VF/char · NOVA: 2 VF/char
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
                onCheckout={handleCheckout}
                loading={checkoutLoading}
              />
            )}
          </div>
        )}

      </main>

      {/* Footer: Legal + Trust */}
      <footer className="bc-footer">
        <div className="mx-auto w-full max-w-5xl px-4 py-5">
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-600">
            <span>Payments by Razorpay</span>
            <span className="text-slate-700">·</span>
            <a href="/legal/terms" className="underline hover:text-slate-400 transition-colors">Terms</a>
            <a href="/legal/privacy" className="underline hover:text-slate-400 transition-colors">Privacy</a>
            <a href="/legal/billing-refunds" className="underline hover:text-slate-400 transition-colors">Refunds</a>
            <span className="text-slate-700">·</span>
            <span>© {new Date().getFullYear()} V-Flow AI</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default BillingCenter;
