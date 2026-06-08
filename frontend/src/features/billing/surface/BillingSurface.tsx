import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from 'react-router';
import { ArrowLeft, ArrowLeftRight, BookOpen, Coins, CreditCard, Sparkles } from 'lucide-react';
import type { BillingPlanKey, TokenPackKey, VnTokenPackKey } from '@/services/accountService';
import { useBillingActions } from '../hooks/useBillingActions';
import { BILLING_PLAN_ROWS, BILLING_TOKEN_PACK_ROWS, BILLING_VC_PACK_ROWS, BILLING_VN_PACK_ROWS, type BillingVcPackCatalogKey } from '../catalog';
import { useManagedTabs } from '../../../shared/ui/tabs';
import { LegalLinks } from '../../legal/LegalLinks';
import { useLocation, useSearchParams } from 'react-router';
import { resolveLoginPath, resolveSafeInternalNextPath, type AuthRouteMode } from '../../../app/navigation';

import {
  BILLING_CHECKOUT_LOCK_MESSAGE,
  BILLING_CHECKOUT_LOCK_TITLE,
  isBillingCheckoutLocked,
} from '../../../shared/billing/checkoutLock';
import {
  consumeBillingCheckoutIntent,
  writeBillingCheckoutIntent,
  type BillingCheckoutIntentDraft,
} from '../checkoutIntent';
import type { BillingSurfaceBanner, BillingSurfaceProps, BillingSurfaceTab } from './BillingSurface.types';

const formatInr = (amount: number): string =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.max(0, Number(amount || 0)));

const formatUsd = (amount: number): string =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.max(0, Number(amount || 0)));

const formatNumber = (amount: number): string =>
  new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(Math.max(0, Number(amount || 0)));

type SupportedBillingDisplayCurrency = 'INR' | 'USD' | 'EUR' | 'GBP';
type VcDisplayCurrency = 'usd' | 'native';
const VC_DISPLAY_INR_FX_RATES: Record<SupportedBillingDisplayCurrency, number> = {
  INR: 1,
  USD: 83,
  EUR: 90,
  GBP: 105,
};
const EUR_COUNTRY_CODES = new Set([
  'AD', 'AT', 'AX', 'BE', 'BL', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GF', 'GP', 'GR', 'HR', 'IE',
  'IT', 'LT', 'LU', 'LV', 'MC', 'ME', 'MF', 'MQ', 'MT', 'NL', 'PM', 'PT', 'RE', 'SI', 'SK', 'SM',
  'VA', 'XK',
]);
const COUNTRY_TO_NATIVE_CURRENCY: Partial<Record<string, SupportedBillingDisplayCurrency>> = {
  GB: 'GBP',
  IN: 'INR',
  IE: 'EUR',
  US: 'USD',
};

const resolveNativeCurrencyCode = (billingCountry?: string | null): SupportedBillingDisplayCurrency => {
  const normalizedBillingCountry = String(billingCountry || '').trim().toUpperCase();
  if (normalizedBillingCountry) {
    if (EUR_COUNTRY_CODES.has(normalizedBillingCountry)) return 'EUR';
    const mapped = COUNTRY_TO_NATIVE_CURRENCY[normalizedBillingCountry];
    if (mapped) return mapped;
  }

  if (typeof navigator !== 'undefined') {
    const localeCandidates = Array.isArray(navigator.languages) && navigator.languages.length > 0
      ? navigator.languages
      : [navigator.language];
    for (const locale of localeCandidates) {
      const regionMatch = String(locale || '').trim().match(/-([A-Za-z]{2}|\d{3})$/);
      const regionCode = String(regionMatch?.[1] || '').trim().toUpperCase();
      if (!regionCode) continue;
      if (EUR_COUNTRY_CODES.has(regionCode)) return 'EUR';
      const mapped = COUNTRY_TO_NATIVE_CURRENCY[regionCode];
      if (mapped) return mapped;
    }
  }

  return 'USD';
};

const formatNativeCurrency = (amountInr: number, currencyCode: SupportedBillingDisplayCurrency): string => {
  const safeAmountInr = Math.max(0, Number(amountInr || 0));
  if (currencyCode === 'INR') return formatInr(safeAmountInr);
  const fxRate = Math.max(0.0001, Number(VC_DISPLAY_INR_FX_RATES[currencyCode] || VC_DISPLAY_INR_FX_RATES.USD));
  const convertedAmount = safeAmountInr / fxRate;
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: currencyCode,
    minimumFractionDigits: currencyCode === 'USD' ? 2 : 0,
    maximumFractionDigits: currencyCode === 'USD' ? 2 : 0,
  }).format(convertedAmount);
};

const formatVcPrice = (
  amountInr: number,
  displayCurrency: VcDisplayCurrency,
  nativeCurrencyCode: SupportedBillingDisplayCurrency
): string => {
  if (displayCurrency === 'native') {
    return formatNativeCurrency(amountInr, nativeCurrencyCode);
  }
  return `~${formatUsd(amountInr / VC_DISPLAY_INR_FX_RATES.USD)}`;
};

const parseBillingState = (search: string): 'success' | 'cancel' | '' => {
  const token = String(new URLSearchParams(search).get('billing') || '').trim().toLowerCase();
  if (token === 'success' || token === 'cancel') return token;
  return '';
};

const tabTokenToId = (token: string): BillingSurfaceTab => {
  const safeToken = String(token || '').trim().toLowerCase();
  if (safeToken === 'subscription' || safeToken === 'plan' || safeToken === 'plans') return 'plans';
  if (safeToken === 'token-buy' || safeToken === 'token' || safeToken === 'buy') return 'token';
  if (safeToken === 'vc-packs' || safeToken === 'vc' || safeToken === 'vc-pack') return 'vc';
  if (safeToken === 'vn-packs' || safeToken === 'vn' || safeToken === 'vn-pack') return 'vn';
  if (safeToken === 'coupon') return 'plans';
  return 'plans';
};

const parseTabFromSearch = (search: string): BillingSurfaceTab => {
  const token = String(new URLSearchParams(search).get('tab') || '').trim();
  return tabTokenToId(token);
};

const tabIdToToken = (tab: BillingSurfaceTab): string => {
  if (tab === 'plans') return 'subscription';
  if (tab === 'token') return 'token-buy';
  if (tab === 'vn') return 'vn-packs';
  return 'vc-packs';
};

const ACCOUNT_BILLING_API_BASE = '/api/v1';

const FALLBACK_TOKEN_PACK: { key: TokenPackKey; label: string; vf: number; priceInr: number; benefitPercent?: number } = {
  key: 'standard',
  label: 'Standard',
  vf: 150000,
  priceInr: 1450,
  benefitPercent: 12,
};

const FALLBACK_VC_PACK: { key: BillingVcPackCatalogKey; label: string; vc: number; priceInr: number } = {
  key: 'scale',
  label: 'Scale',
  vc: 2600,
  priceInr: 5000,
};

const FEATURED_PUBLIC_PLAN_KEY: BillingPlanKey = 'creator';

const BILLING_TAB_CONTENT: Record<
  BillingSurfaceTab,
  { eyebrow: string; title: string; description: string }
> = {
  plans: {
    eyebrow: 'Studio plans',
    title: 'Pick a monthly lane with your renewal math already visible.',
    description: 'Compare launch pricing, ongoing cost, and the amount of VF included before you enter secure checkout.',
  },
  token: {
    eyebrow: 'VF top-ups',
    title: 'Buy one-off credits when you need extra production headroom.',
    description: 'Top up without changing your plan and keep the exact VF-to-price ratio visible while you compare packs.',
  },
  vc: {
    eyebrow: 'Voice clone packs',
    title: 'Unlock voice-clone capacity without guessing the checkout path.',
    description: 'Choose the right voice-minute pack, preview USD with a native toggle, and complete checkout in INR.',
  },
  vn: {
    eyebrow: 'Novel tokens (VN)',
    title: 'Buy VN tokens to unlock published novel chapters.',
    description: 'Each VN token lets you unlock chapters from published novels. Compare packs and pick the best value.',
  },
};

const PUBLIC_PLAN_STORY: Record<BillingPlanKey, string> = {
  launcher: 'A small entry pack for first experiments and quick publish tests.',
  starter: 'A lighter monthly lane for solo publishing and steady drafts.',
  creator: 'The best balance for consistent launches, revisions, and review cycles.',
  pro: 'More room for multi-project teams shipping polished voice work every week.',
  scale: 'High-volume capacity for production teams and bigger output pipelines.',
};

const PUBLIC_TOKEN_PACK_STORY: Partial<Record<TokenPackKey, string>> = {
  micro: 'Quick top-up for focused edits, testing, and short delivery runs.',
  standard: 'Balanced refill for ongoing production without changing your plan.',
  mega: 'High-capacity refill for frequent exports and heavier studio throughput.',
  ultra: 'Largest refill for teams that need sustained burst capacity on demand.',
};

const PUBLIC_VC_PACK_STORY: Record<BillingVcPackCatalogKey, string> = {
  starter: 'A focused entry pack for short cloning sessions and quick iterations.',
  standard: 'Balanced voice minutes for weekly projects and recurring updates.',
  growth: 'Higher minute volume for teams scaling outputs across multiple voices.',
  pro: 'Premium minute capacity for heavy studio workloads and tight delivery cycles.',
  scale: 'Maximum voice-minute headroom for enterprise-grade throughput.',
};

const isAuthError = (error: unknown): boolean => {
  const candidate = error as { status?: unknown; cause?: { status?: unknown }; message?: unknown; detail?: unknown };
  const status = Number(candidate?.status ?? candidate?.cause?.status ?? 0);
  if (status === 401 || status === 403) return true;
  const message = String(candidate?.message || candidate?.detail || '').trim().toLowerCase();
  return message.includes('authentication required');
};

interface BillingAuthPromptState {
  intentDraft: Omit<BillingCheckoutIntentDraft, 'authMode'>;
  message: string;
}

export const BillingSurface: React.FC<BillingSurfaceProps> = ({
  mode,
  returnPath,
  appBuyUrl = '/billing',
  homeUrl = '/',
  authMode,
  isAuthenticated,
  billingCountry = null,
  onBackToWorkspace,
  onRefreshEntitlements,
  walletSummary = null,
  tokenPackDiscountPercent = 0,
  vcTokenPackDiscountPercent = 0,
  defaultTokenPackKey = 'standard',
  defaultVcPackKey = 'scale',
}) => {
  const [searchParams] = useSearchParams();
  const location = useLocation();

  const source = useMemo(() => {
    const s = searchParams.get('source');
    if (s === 'novels') return 'novels';
    if (location.pathname.includes('/library')) return 'novels';
    return 'studio';
  }, [searchParams, location.pathname]);

  const visibleTabs = useMemo(() => {
    return source === 'novels' ? (['vn'] as const) : (['plans', 'token', 'vc'] as const);
  }, [source]);

  const selectedTabItems = useMemo(() => visibleTabs.map((id) => ({ id })), [visibleTabs]);

  const billingActions = useBillingActions({ baseUrl: ACCOUNT_BILLING_API_BASE, returnPath });

  const [activeTab, setActiveTab] = useState<BillingSurfaceTab>(() => {
    const initialTab = parseTabFromSearch(location.search);
    if ((visibleTabs as readonly string[]).includes(initialTab)) return initialTab;
    return source === 'novels' ? 'vn' : 'plans';
  });
  const navigation = useNavigation();
  const isRouteLoading = navigation.state === 'loading';
  const [selectedPack, setSelectedPack] = useState<TokenPackKey>(defaultTokenPackKey);
  const [selectedVcPack, setSelectedVcPack] = useState<BillingVcPackCatalogKey>(defaultVcPackKey);
  const [selectedVnPack, setSelectedVnPack] = useState<VnTokenPackKey>('vn_standard');
  const [vcDisplayCurrency, setVcDisplayCurrency] = useState<VcDisplayCurrency>('usd');
  const [loadingKey, setLoadingKey] = useState('');
  const [error, setError] = useState('');
  const [banner, setBanner] = useState<BillingSurfaceBanner | null>(null);
  const [authPrompt, setAuthPrompt] = useState<BillingAuthPromptState | null>(null);
  const resumeAttemptedRef = useRef(false);

  const resolvedAuthMode = 'login';
  // isAuthenticated already comes from UserContext via props — no need for a
  // separate onAuthStateChanged that would open a redundant Firebase connection.
  const hasActiveAuthSession = Boolean(isAuthenticated);
  const nativeCurrencyCode = useMemo(() => resolveNativeCurrencyCode(billingCountry), [billingCountry]);
  const [billingCheckoutLocked, setBillingCheckoutLocked] = useState(true);

  useEffect(() => {
    const isLocked = isBillingCheckoutLocked();
    if (isLocked && typeof window !== 'undefined') {
      const hostname = window.location.hostname;
      if (hostname === 'localhost' || hostname === '127.0.0.1') {
        setBillingCheckoutLocked(false);
        return;
      }
    }
    setBillingCheckoutLocked(isLocked);
  }, []);

  // Accessibility: close the auth prompt modal on Escape.
  useEffect(() => {
    if (!authPrompt) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setAuthPrompt(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authPrompt]);

  const selectedPackSummary = useMemo(
    () => BILLING_TOKEN_PACK_ROWS.find((item) => item.key === selectedPack) || BILLING_TOKEN_PACK_ROWS[1] || BILLING_TOKEN_PACK_ROWS[0] || FALLBACK_TOKEN_PACK,
    [selectedPack]
  );

  const selectedVcPackSummary = useMemo(
    () => BILLING_VC_PACK_ROWS.find((item) => item.key === selectedVcPack) || BILLING_VC_PACK_ROWS[0] || FALLBACK_VC_PACK,
    [selectedVcPack]
  );

  const setTab = useCallback((tab: BillingSurfaceTab): void => {
    setActiveTab(tab);
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tabIdToToken(tab));
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  const managedTabs = useManagedTabs<BillingSurfaceTab>({
    items: selectedTabItems,
    activeId: activeTab,
    onChange: setTab,
    label: 'Billing sections',
    idBase: `billing-surface-${mode}`,
  });

  useEffect(() => {
    const initialTab = parseTabFromSearch(location.search);
    if ((visibleTabs as readonly string[]).includes(initialTab)) {
      setActiveTab(initialTab);
    } else {
      setActiveTab(source === 'novels' ? 'vn' : 'plans');
    }

    const state = parseBillingState(location.search);
    if (!state) return;

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('billing');
      if (!url.searchParams.get('tab')) {
        url.searchParams.set('tab', tabIdToToken(initialTab));
      }
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }

    if (state === 'cancel') {
      setBanner({
        tone: 'warning',
        message: 'Checkout was canceled. You can retry anytime.',
      });
      return;
    }

    let cancelled = false;
    const refreshAfterSuccess = async () => {
      let refreshed = false;
      if (onRefreshEntitlements) {
        try {
          await onRefreshEntitlements();
          refreshed = true;
        } catch {
          refreshed = false;
        }
      }
      if (cancelled) return;
      setBanner({
        tone: 'success',
        message: refreshed
          ? 'Payment completed. Account balances refreshed.'
          : 'Payment completed. Open Billing to refresh your live account summary.',
      });
    };

    void refreshAfterSuccess();
    return () => {
      cancelled = true;
    };
  }, [onRefreshEntitlements]);

  const resolveResumePath = useCallback((tab: BillingSurfaceTab): string => {
    if (typeof window === 'undefined') return `${returnPath}?resumeCheckout=1`;
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tabIdToToken(tab));
    url.searchParams.set('resumeCheckout', '1');
    url.searchParams.delete('billing');
    return `${url.pathname}${url.search}${url.hash}`;
  }, [returnPath]);

  const redirectToAuthWithIntent = useCallback((
    intentDraft: Omit<BillingCheckoutIntentDraft, 'authMode'>,
    chosenMode: AuthRouteMode
  ): void => {
    if (typeof window === 'undefined') return;
    const intent = writeBillingCheckoutIntent({
      ...intentDraft,
      authMode: chosenMode,
    });
    const safeNext = resolveSafeInternalNextPath(intent?.resumePath, resolveResumePath(activeTab));
    window.location.href = resolveLoginPath(chosenMode, safeNext);
  }, [activeTab, resolveResumePath]);

  const promptForCheckoutAuth = useCallback((
    intentDraft: Omit<BillingCheckoutIntentDraft, 'authMode'>,
    selectionLabel: string
  ): void => {
    setError('');
    setBanner(null);
    if (mode === 'public') {
      setAuthPrompt({
        intentDraft,
        message: `Sign in to continue checkout for ${selectionLabel}. We will bring you back here and resume the flow.`,
      });
      return;
    }
    redirectToAuthWithIntent(intentDraft, resolvedAuthMode);
  }, [mode, redirectToAuthWithIntent, resolvedAuthMode]);

  const runPlanCheckout = useCallback(async (planKey: BillingPlanKey): Promise<void> => {
    if (!hasActiveAuthSession) {
      const planSummary = BILLING_PLAN_ROWS.find((item) => item.key === planKey);
      promptForCheckoutAuth({
        kind: 'subscription',
        selection: { planKey },
        resumePath: resolveResumePath('plans'),
      }, `${planSummary?.name || 'your selected'} plan`);
      return;
    }

    setError('');
    setBanner(null);
    setAuthPrompt(null);
    setLoadingKey(`plan:${planKey}`);
    try {
      const launch = await billingActions.startPlanCheckout(planKey);
      await billingActions.launchCheckout(launch, {
        onSuccess: () => {
          window.location.href = `${returnPath}?billing=success`;
        },
        onDismiss: () => {
          setLoadingKey('');
        },
      });
    } catch (checkoutError: any) {
      if (isAuthError(checkoutError)) {
        const planSummary = BILLING_PLAN_ROWS.find((item) => item.key === planKey);
        promptForCheckoutAuth({
          kind: 'subscription',
          selection: { planKey },
          resumePath: resolveResumePath('plans'),
        }, `${planSummary?.name || 'your selected'} plan`);
        return;
      }
      setError(checkoutError?.message || 'Could not start subscription checkout.');
    } finally {
      setLoadingKey('');
    }
  }, [billingActions, hasActiveAuthSession, promptForCheckoutAuth, resolveResumePath, returnPath]);

  const runTokenCheckout = useCallback(async (packKey: TokenPackKey): Promise<void> => {
    if (!hasActiveAuthSession) {
      const packSummary = BILLING_TOKEN_PACK_ROWS.find((item) => item.key === packKey);
      promptForCheckoutAuth({
        kind: 'token-pack',
        selection: { packKey },
        resumePath: resolveResumePath('token'),
      }, `${packSummary?.label || 'your selected'} credit pack`);
      return;
    }

    setError('');
    setBanner(null);
    setAuthPrompt(null);
    setLoadingKey(`token:${packKey}`);
    try {
      const launch = await billingActions.startTokenPackCheckout(packKey);
      await billingActions.launchCheckout(launch, {
        onSuccess: () => {
          window.location.href = `${returnPath}?billing=success`;
        },
        onDismiss: () => {
          setLoadingKey('');
        },
      });
    } catch (checkoutError: any) {
      if (isAuthError(checkoutError)) {
        const packSummary = BILLING_TOKEN_PACK_ROWS.find((item) => item.key === packKey);
        promptForCheckoutAuth({
          kind: 'token-pack',
          selection: { packKey },
          resumePath: resolveResumePath('token'),
        }, `${packSummary?.label || 'your selected'} credit pack`);
        return;
      }
      setError(checkoutError?.message || 'Could not start credit-pack checkout.');
    } finally {
      setLoadingKey('');
    }
  }, [billingActions, hasActiveAuthSession, promptForCheckoutAuth, resolveResumePath, returnPath]);

  const runVcCheckout = useCallback(async (packKey: BillingVcPackCatalogKey): Promise<void> => {
    if (!hasActiveAuthSession) {
      const packSummary = BILLING_VC_PACK_ROWS.find((item) => item.key === packKey);
      promptForCheckoutAuth({
        kind: 'vc-token-pack',
        selection: { vcPackKey: packKey },
        resumePath: resolveResumePath('vc'),
      }, `${packSummary?.label || 'your selected'} voice-minutes pack`);
      return;
    }

    setError('');
    setBanner(null);
    setAuthPrompt(null);
    setLoadingKey(`vc:${packKey}`);
    try {
      const launch = await billingActions.startVcTokenPackCheckout(packKey);
      await billingActions.launchCheckout(launch, {
        onSuccess: () => {
          window.location.href = `${returnPath}?billing=success`;
        },
        onDismiss: () => {
          setLoadingKey('');
        },
      });
    } catch (checkoutError: any) {
      if (isAuthError(checkoutError)) {
        const packSummary = BILLING_VC_PACK_ROWS.find((item) => item.key === packKey);
        promptForCheckoutAuth({
          kind: 'vc-token-pack',
          selection: { vcPackKey: packKey },
          resumePath: resolveResumePath('vc'),
        }, `${packSummary?.label || 'your selected'} voice-minutes pack`);
        return;
      }
      setError(checkoutError?.message || 'Could not start voice-minutes pack checkout.');
    } finally {
      setLoadingKey('');
    }
  }, [billingActions, hasActiveAuthSession, promptForCheckoutAuth, resolveResumePath, returnPath]);

  const runVnCheckout = useCallback(async (packKey: VnTokenPackKey): Promise<void> => {
    if (!hasActiveAuthSession) {
      const packSummary = BILLING_VN_PACK_ROWS.find((item) => item.key === packKey);
      promptForCheckoutAuth({
        kind: 'vn-token-pack',
        selection: { vnPackKey: packKey },
        resumePath: resolveResumePath('vn'),
      }, `${packSummary?.label || 'your selected'} novel token pack`);
      return;
    }

    setError('');
    setBanner(null);
    setAuthPrompt(null);
    setLoadingKey(`vn:${packKey}`);
    try {
      const launch = await billingActions.startVnTokenPackCheckout(packKey);
      await billingActions.launchCheckout(launch, {
        onSuccess: () => {
          window.location.href = `${returnPath}?billing=success`;
        },
        onDismiss: () => {
          setLoadingKey('');
        },
      });
    } catch (checkoutError: any) {
      if (isAuthError(checkoutError)) {
        const packSummary = BILLING_VN_PACK_ROWS.find((item) => item.key === packKey);
        promptForCheckoutAuth({
          kind: 'vn-token-pack',
          selection: { vnPackKey: packKey },
          resumePath: resolveResumePath('vn'),
        }, `${packSummary?.label || 'your selected'} novel token pack`);
        return;
      }
      setError(checkoutError?.message || 'Could not start novel token pack checkout.');
    } finally {
      setLoadingKey('');
    }
  }, [billingActions, hasActiveAuthSession, promptForCheckoutAuth, resolveResumePath, returnPath]);

  useEffect(() => {
    if (searchParams.get('resumeCheckout') !== '1') return;
    if (!hasActiveAuthSession || resumeAttemptedRef.current) return;

    resumeAttemptedRef.current = true;
    const intent = consumeBillingCheckoutIntent();

    if (typeof window !== 'undefined') {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('resumeCheckout');
      window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
    }

    if (!intent) {
      setBanner({
        tone: 'info',
        message: 'Sign in completed. Select a plan or credit pack to continue checkout.',
      });
      return;
    }

    if (intent.kind === 'subscription' && 'planKey' in intent.selection) {
      setTab('plans');
      void runPlanCheckout(intent.selection.planKey);
      return;
    }

    if (intent.kind === 'token-pack' && 'packKey' in intent.selection) {
      setSelectedPack(intent.selection.packKey);
      setTab('token');
      void runTokenCheckout(intent.selection.packKey);
      return;
    }

    if (intent.kind === 'vc-token-pack' && 'vcPackKey' in intent.selection) {
      setSelectedVcPack(intent.selection.vcPackKey);
      setTab('vc');
      void runVcCheckout(intent.selection.vcPackKey);
    }

    if (intent.kind === 'vn-token-pack' && 'vnPackKey' in intent.selection) {
      setSelectedVnPack(intent.selection.vnPackKey);
      setTab('vn');
      void runVnCheckout(intent.selection.vnPackKey);
    }
  }, [hasActiveAuthSession, runPlanCheckout, runTokenCheckout, runVcCheckout, runVnCheckout, setTab]);

  useEffect(() => {
    if (!hasActiveAuthSession) return;
    setAuthPrompt(null);
  }, [hasActiveAuthSession]);

  const handlePlanCheckout = async (planKey: BillingPlanKey) => {
    await runPlanCheckout(planKey);
  };

  const handleTokenCheckout = async () => {
    await runTokenCheckout(selectedPack);
  };

  const handleVcCheckout = async () => {
    await runVcCheckout(selectedVcPack);
  };

  const activeTabContent = BILLING_TAB_CONTENT[activeTab];
  const lowestPlanPrice = BILLING_PLAN_ROWS.reduce((lowest, plan) => Math.min(lowest, plan.firstCycleInr), Number.POSITIVE_INFINITY);
  const highestPlanCredits = BILLING_PLAN_ROWS.reduce((highest, plan) => Math.max(highest, plan.vfCredits), 0);
  const highestRenewalDiscountPercent = BILLING_PLAN_ROWS.reduce((highest, plan) => {
    const renewalDiscount = Math.round(((plan.firstCycleInr - plan.recurringInr) / Math.max(plan.firstCycleInr, 1)) * 100);
    return Math.max(highest, renewalDiscount);
  }, 0);
  const selectedTokenPackCheckoutPrice = Math.max(
    1,
    Math.round(selectedPackSummary.priceInr * (1 - Math.max(0, tokenPackDiscountPercent) / 100))
  );
  const selectedTokenPackSavingsInr = Math.max(0, selectedPackSummary.priceInr - selectedTokenPackCheckoutPrice);
  const selectedVcPackCheckoutPrice = Math.max(
    1,
    Math.round(selectedVcPackSummary.priceInr * (1 - Math.max(0, vcTokenPackDiscountPercent) / 100))
  );
  const selectedVcPackSavingsInr = Math.max(0, selectedVcPackSummary.priceInr - selectedVcPackCheckoutPrice);

  const bannerToneClass = banner?.tone === 'success'
    ? (mode === 'app' ? 'border-emerald-300/35 bg-emerald-500/12 text-emerald-100' : 'border-emerald-300/30 bg-emerald-500/12 text-emerald-100')
      : banner?.tone === 'warning'
      ? (mode === 'app' ? 'border-amber-300/35 bg-amber-500/12 text-amber-100' : 'border-amber-300/30 bg-amber-500/12 text-amber-100')
      : (mode === 'app' ? 'border-cyan-300/35 bg-cyan-500/12 text-cyan-100' : 'border-cyan-300/30 bg-cyan-500/12 text-cyan-100');
  const showOpenBillingAction = String(appBuyUrl || '').trim() !== String(returnPath || '').trim();

  if (mode === 'public' && billingCheckoutLocked) {
    return (
      <div 
        className="vf-billing-shell vf-billing-surface vf-billing-surface--public min-h-[100dvh] bg-[color:var(--vf-bg)] text-[color:var(--vf-text)] font-sans selection:bg-[color:var(--vf-accent-primary)]/30 flex flex-col items-center justify-center p-6 text-center relative"
        data-billing-mode="public"
        data-billing-state="coming-soon"
        data-vf-brand-theme="aurora"
      >
        {/* Background Ambience */}
        <div className="pointer-events-none fixed inset-0 z-0">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.03),transparent_50%)]" />
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-cyan-500/5 blur-[120px] rounded-full" />
        </div>

        <div className="relative z-10 max-w-2xl mx-auto flex flex-col items-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-xs font-medium text-slate-300 backdrop-blur-md mb-8">
            <Sparkles size={14} className="text-cyan-400" /> V FLOW AI Launch Preview
          </div>
          
          <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl mb-6">
            Pricing details available at launch.
          </h1>
          
          <p className="text-lg text-slate-400 mb-4 font-medium">
            Plans are blurred until launch.
          </p>

          <p className="text-sm text-slate-400 max-w-lg mb-4">
            New account creation is temporarily paused while we finish launch checks.
          </p>

          <p className="text-xs text-slate-500 max-w-md mb-8">
            If you already have access, sign in and continue in the studio. Public signup will open soon.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 items-center">
            <a 
              href="/login" 
              className="inline-flex h-11 items-center justify-center rounded-xl bg-white px-8 text-sm font-semibold text-black hover:bg-slate-200 transition-all shadow-sm"
            >
              Sign in
            </a>
            <a 
              href="/landing" 
              className="inline-flex h-11 items-center justify-center rounded-xl border border-white/10 bg-transparent px-6 text-sm font-medium text-white hover:bg-white/5 transition-colors"
            >
              Back to landing
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated && mode === 'app') {
    return (
      <div className="flex min-h-[40dvh] items-center justify-center p-8 bg-[color:var(--vf-bg)] text-[color:var(--vf-text)]">
        <div className="max-w-md text-center">
          <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5 border border-white/10 mb-6">
            <CreditCard size={32} className="text-slate-400" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Authentication required</h2>
          <p className="text-slate-400 mb-8">Please sign in to your account to manage your billing and tokens.</p>
          
          <div className="flex flex-col sm:flex-row gap-4 items-center">
            <a 
              href="/login" 
              className="inline-flex h-11 items-center justify-center rounded-xl bg-white px-8 text-sm font-semibold text-black hover:bg-slate-200 transition-all shadow-sm"
            >
              Sign in
            </a>
            <a 
              href="/landing" 
              className="inline-flex h-11 items-center justify-center rounded-xl border border-white/10 bg-transparent px-6 text-sm font-medium text-white hover:bg-white/5 transition-colors"
            >
              Back to landing
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`vf-billing-shell vf-billing-surface vf-billing-surface--${mode} min-h-[100dvh] overflow-x-hidden bg-[color:var(--vf-bg)] text-[color:var(--vf-text)] font-sans selection:bg-[color:var(--vf-accent-primary)]/30`}
      data-billing-mode={mode}
      aria-busy={isRouteLoading || Boolean(loadingKey)}
    >
      {/* Background Ambience */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.03),transparent_50%)]" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-cyan-500/5 blur-[120px] rounded-full" />
      </div>

      <div className={`relative z-10 mx-auto w-full ${mode === 'app' ? 'max-w-7xl 2xl:max-w-[1400px] px-4 pb-8 pt-4 sm:px-6 sm:pt-6' : 'flex-1 max-w-6xl 2xl:max-w-[1400px] px-4 pb-12 pt-12 sm:px-6 lg:px-8'}`}>
        
        {/* Header section */}
        {mode === 'public' ? (
          <header className="mb-16 flex flex-col items-center text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-xs font-medium text-slate-300 backdrop-blur-md mb-8">
               <Sparkles size={14} className="text-cyan-400" /> {source === 'novels' ? 'V FLOW AI Novels' : 'V FLOW AI Studio'}
            </div>
            <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl mb-6">
              Simple, transparent pricing.
            </h1>
            <p className="max-w-2xl text-lg text-slate-400">
              Choose the plan that fits your workflow. Compare month-one and renewal pricing up front.
            </p>
            <div className="mt-10 flex items-center gap-6">
               <a href={homeUrl} className="text-sm font-medium text-slate-400 hover:text-white transition-colors">Back to Home</a>
               {showOpenBillingAction && (
                 <a href={appBuyUrl} className="inline-flex h-11 items-center justify-center rounded-lg bg-white px-6 text-sm font-medium text-black transition-colors hover:bg-slate-200">
                   Open Dashboard
                 </a>
               )}
               {source === 'novels' ? (
                 <a href="/billing" className="text-sm font-medium text-cyan-400 hover:text-cyan-300 transition-colors">Switch to Studio Billing</a>
               ) : (
                 <a href="/billing?source=novels" className="text-sm font-medium text-cyan-400 hover:text-cyan-300 transition-colors">Switch to Novel Billing</a>
               )}
            </div>
          </header>
        ) : (
          <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-white/10 pb-6">
            <div className="flex items-center gap-3">
              {onBackToWorkspace && (
                <button
                  type="button"
                  onClick={onBackToWorkspace}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <ArrowLeft size={16} />
                  <span className="sr-only">
                    {source === 'novels' ? 'Novels Hub' : 'Workspace'}
                  </span>
                </button>
              )}
              <div>
                <h1 className="text-2xl font-semibold text-white">Billing & Usage</h1>
                <p className="mt-1 text-sm text-slate-400">Manage your subscription, credits, and invoices.</p>
              </div>
            </div>
            {walletSummary ? (
              <div className="flex gap-6 text-sm bg-white/5 border border-white/10 rounded-xl p-3 backdrop-blur-sm">
                <div>
                  <div className="text-slate-500 text-xs uppercase tracking-wider font-medium mb-1">Spendable</div>
                  <div className="font-semibold text-white">{formatNumber(walletSummary.spendableVf)} VF</div>
                </div>
                <div className="w-px bg-white/10" />
                <div>
                  <div className="text-slate-500 text-xs uppercase tracking-wider font-medium mb-1">Monthly Free</div>
                  <div className="text-slate-300">{formatNumber(walletSummary.monthlyFree)} VF</div>
                </div>
              </div>
            ) : null}
          </header>
        )}

        {/* Banners & Messages */}
        {banner && (
          <div className={`mb-8 rounded-xl border px-4 py-3 text-sm flex items-center gap-3 backdrop-blur-md ${
            banner.tone === 'success' ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-200' :
            banner.tone === 'warning' ? 'border-amber-500/20 bg-amber-500/10 text-amber-200' :
            'border-cyan-500/20 bg-cyan-500/10 text-cyan-200'
          }`}>
            {banner.message}
          </div>
        )}

        {error && (
          <div className="mb-8 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200 backdrop-blur-md">
            {error}
          </div>
        )}

        {billingCheckoutLocked && (
          <div className="mb-8 rounded-xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 backdrop-blur-md">
            <p className="font-medium">{BILLING_CHECKOUT_LOCK_TITLE}</p>
            <p className="mt-1 opacity-90">{BILLING_CHECKOUT_LOCK_MESSAGE}</p>
          </div>
        )}

        {/* Main Content Area */}
        <main className="relative">
          {/* Tabs Segmented Control */}
          <div className="mb-10 flex justify-center">
            <div className="inline-flex items-center rounded-xl border border-white/10 bg-white/5 p-1.5 backdrop-blur-md shadow-2xl" {...managedTabs.listProps}>
              {visibleTabs.map((tab) => {
                const isActive = activeTab === tab;
                const Icon = tab === 'plans' ? CreditCard : tab === 'token' ? Coins : tab === 'vn' ? BookOpen : Sparkles;
                return (
                  <button
                    key={tab}
                    type="button"
                    {...managedTabs.getTabProps(tab)}
                    className={`vf-billing-tab-button relative flex items-center gap-2 px-5 py-2.5 text-sm font-medium transition-all duration-200 ease-out rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/50 ${
                      isActive ? 'text-white bg-white/10 shadow-sm ring-1 ring-white/10' : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    <Icon size={16} className={isActive ? "text-cyan-400" : ""} />
                    {tab === 'plans' ? 'Plans' : tab === 'token' ? 'Credits' : tab === 'vn' ? 'Novel Tokens' : 'Voice Minutes'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab Content */}
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 ease-out">
            {activeTab === 'plans' && (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-5">
                {BILLING_PLAN_ROWS.map((plan) => {
                  const isFeatured = mode === 'public' && plan.key === FEATURED_PUBLIC_PLAN_KEY;
                  const recurringDiscountPercent = Math.max(0, Math.round(((plan.firstCycleInr - plan.recurringInr) / Math.max(plan.firstCycleInr, 1)) * 100));
                  return (
                    <div key={plan.key} className={`vf-billing-card-premium relative flex flex-col rounded-3xl border p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl ${
                      isFeatured 
                        ? 'border-cyan-500/40 shadow-[0_0_40px_-10px_rgba(6,182,212,0.15)] ring-1 ring-cyan-500/20 z-10 lg:scale-105 vf-billing-card-selected' 
                        : 'border-white/10 hover:border-white/20 hover:bg-white/[0.02]'
                    }`}>
                      {isFeatured && (
                        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-cyan-500 px-4 py-1 text-xs font-bold uppercase tracking-widest text-black shadow-lg shadow-cyan-500/20">
                          Most Popular
                        </div>
                      )}
                      <div className="mb-6">
                        <h3 className="text-xl font-medium text-white">{plan.name}</h3>
                        <div className="mt-3 flex items-baseline gap-1">
                          <span className="text-4xl font-bold tracking-tight text-white">{formatInr(plan.firstCycleInr)}</span>
                          <span className="text-sm text-slate-500 font-medium">/mo</span>
                        </div>
                        {plan.key !== 'launcher' && (
                          <div className="mt-2 text-sm text-slate-400 font-medium">
                            Renews at {formatInr(plan.recurringInr)}/mo
                          </div>
                        )}
                        {recurringDiscountPercent > 0 && plan.key !== 'launcher' && (
                          <div className="mt-2 inline-block rounded bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-400 border border-emerald-500/20">
                            Save {recurringDiscountPercent}% on renewal
                          </div>
                        )}
                      </div>
                      
                      <div className="mb-8 flex-1 text-sm text-slate-400">
                        <ul className="space-y-4">
                          <li className="flex items-start gap-3">
                            <Sparkles size={16} className="text-cyan-400 shrink-0 mt-0.5" />
                            <span className="text-slate-300 font-medium">{formatNumber(plan.vfCredits)} VF Credits</span>
                          </li>
                          {mode === 'public' && (
                            <li className="mt-6 pt-6 border-t border-white/10 text-sm leading-relaxed text-slate-400">
                              {PUBLIC_PLAN_STORY[plan.key]}
                            </li>
                          )}
                        </ul>
                      </div>
                      
                      <button
                        onClick={() => void handlePlanCheckout(plan.key)}
                        disabled={Boolean(loadingKey) || billingCheckoutLocked}
                        className={`mt-auto w-full rounded-xl py-3 text-sm font-semibold transition-all shadow-sm ${
                          isFeatured 
                            ? 'bg-white text-black hover:bg-slate-200 hover:shadow-white/10' 
                            : 'bg-white/10 text-white hover:bg-white/20'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        {loadingKey === `plan:${plan.key}` ? 'Starting...' : 'Checkout'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === 'token' && (
              <div className="mx-auto max-w-4xl">
                 <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                   {BILLING_TOKEN_PACK_ROWS.map((pack) => {
                      const isSelected = selectedPack === pack.key;
                      const packBenefitPercent = Math.max(0, Number(pack.benefitPercent || 0));
                      return (
                        <button
                          key={pack.key}
                          onClick={() => setSelectedPack(pack.key)}
                          className={`group relative flex flex-col items-start rounded-2xl border p-5 text-left transition-all duration-200 ${
                            isSelected 
                              ? 'border-cyan-500 bg-cyan-500/5 ring-1 ring-cyan-500/50 shadow-[0_0_20px_-5px_rgba(6,182,212,0.15)]' 
                              : 'border-white/10 bg-white/[0.01] hover:border-white/20 hover:bg-white/[0.03]'
                          }`}
                        >
                          <div className="mb-2 text-sm font-medium text-slate-400">{pack.label}</div>
                          <div className="mb-1 text-2xl font-bold text-white">{formatInr(pack.priceInr)}</div>
                          <div className="text-sm font-medium text-cyan-400">{formatNumber(pack.vf)} VF</div>
                          
                          {packBenefitPercent > 0 && (
                            <div className="mt-4 inline-flex items-center rounded-md bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-400 border border-emerald-500/20">
                              Save {packBenefitPercent}%
                            </div>
                          )}
                        </button>
                      );
                   })}
                 </div>
                 
                 <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 p-5 sm:flex-row backdrop-blur-sm">
                    <div className="text-base text-slate-300">
                      <span className="text-white font-medium">{selectedPackSummary.label} Pack</span>: <span className="font-semibold">{formatNumber(selectedPackSummary.vf)} VF</span> for {formatInr(selectedPackSummary.priceInr)}
                    </div>
                    <button
                      onClick={() => void handleTokenCheckout()}
                      disabled={Boolean(loadingKey) || billingCheckoutLocked}
                      className="h-11 px-8 rounded-xl bg-white text-sm font-semibold text-black shadow-sm hover:bg-slate-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loadingKey === `token:${selectedPack}` ? 'Starting...' : 'Checkout'}
                    </button>
                 </div>
              </div>
            )}

            {activeTab === 'vc' && (
              <div className="mx-auto max-w-5xl">
                 <div className="mb-6 flex justify-end">
                   <button
                      onClick={() => setVcDisplayCurrency((c) => c === 'usd' ? 'native' : 'usd')}
                      className="text-xs font-medium text-slate-300 hover:text-white transition-colors flex items-center gap-2 bg-white/5 px-4 py-2 rounded-full border border-white/10"
                   >
                      <ArrowLeftRight size={14} />
                      View in {vcDisplayCurrency === 'usd' ? 'Native' : 'USD'}
                   </button>
                 </div>
                 <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                   {BILLING_VC_PACK_ROWS.map((pack) => {
                      const isSelected = selectedVcPack === pack.key;
                      const displayPrice = formatVcPrice(pack.priceInr, vcDisplayCurrency, nativeCurrencyCode);
                      return (
                        <button
                          key={pack.key}
                          onClick={() => setSelectedVcPack(pack.key)}
                          className={`group relative flex flex-col items-start rounded-2xl border p-5 text-left transition-all duration-200 ${
                            isSelected 
                              ? 'border-cyan-500 bg-cyan-500/5 ring-1 ring-cyan-500/50 shadow-[0_0_20px_-5px_rgba(6,182,212,0.15)]' 
                              : 'border-white/10 bg-white/[0.01] hover:border-white/20 hover:bg-white/[0.03]'
                          }`}
                        >
                          <div className="mb-2 text-sm font-medium text-slate-400">{pack.label}</div>
                          <div className="mb-1 text-2xl font-bold text-white">{displayPrice}</div>
                          <div className="text-sm font-medium text-cyan-400">{formatNumber(pack.vc)} Minutes</div>
                          
                          {pack.key === 'scale' && (
                            <div className="mt-4 inline-flex items-center rounded-md bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-400 border border-amber-500/20">
                              Best Value
                            </div>
                          )}
                        </button>
                      );
                   })}
                 </div>
                 
                 <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 p-5 sm:flex-row backdrop-blur-sm">
                    <div className="text-base text-slate-300">
                      <span className="text-white font-medium">{selectedVcPackSummary.label} Pack</span>: <span className="font-semibold">{formatNumber(selectedVcPackSummary.vc)} Mins</span> for {formatVcPrice(selectedVcPackSummary.priceInr, vcDisplayCurrency, nativeCurrencyCode)}
                    </div>
                    <button
                      onClick={() => void handleVcCheckout()}
                      disabled={Boolean(loadingKey) || billingCheckoutLocked}
                      className="h-11 px-8 rounded-xl bg-white text-sm font-semibold text-black shadow-sm hover:bg-slate-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loadingKey === `vc:${selectedVcPack}` ? 'Starting...' : 'Checkout'}
                    </button>
                 </div>
              </div>
            )}

            {activeTab === 'vn' && (
              <div className="mx-auto max-w-4xl">
                 <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                   {BILLING_VN_PACK_ROWS.map((pack) => {
                      const isSelected = selectedVnPack === pack.key;
                      return (
                        <button
                          key={pack.key}
                          onClick={() => setSelectedVnPack(pack.key)}
                          className={`group relative flex flex-col items-start rounded-2xl border p-5 text-left transition-all duration-200 ${
                            isSelected 
                              ? 'border-cyan-500 bg-cyan-500/5 ring-1 ring-cyan-500/50 shadow-[0_0_20px_-5px_rgba(6,182,212,0.15)]' 
                              : 'border-white/10 bg-white/[0.01] hover:border-white/20 hover:bg-white/[0.03]'
                          }`}
                        >
                          <div className="mb-2 text-sm font-medium text-slate-400">{pack.label}</div>
                          <div className="mb-1 text-2xl font-bold text-white">{formatInr(pack.priceInr)}</div>
                          <div className="text-sm font-medium text-cyan-400">{formatNumber(pack.vn)} VN</div>
                        </button>
                      );
                   })}
                 </div>
                 
                 <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 p-5 sm:flex-row backdrop-blur-sm">
                    <div className="text-base text-slate-300">
                      <span className="text-white font-medium">{BILLING_VN_PACK_ROWS.find(p => p.key === selectedVnPack)?.label || ''} Pack</span> selected
                    </div>
                    <button
                      onClick={() => void runVnCheckout(selectedVnPack)}
                      disabled={Boolean(loadingKey) || billingCheckoutLocked}
                      className="h-11 px-8 rounded-xl bg-white text-sm font-semibold text-black shadow-sm hover:bg-slate-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loadingKey === `vn:${selectedVnPack}` ? 'Starting...' : 'Checkout'}
                    </button>
                 </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Auth Modal */}
      {authPrompt && (
        <div role="dialog" aria-modal="true" aria-labelledby="billing-auth-prompt-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4 py-6" onClick={() => setAuthPrompt(null)}>
          <div className="w-full max-w-md rounded-3xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] backdrop-blur-sm p-8 shadow-2xl text-[color:var(--vf-text)]" onClick={(e) => e.stopPropagation()}>
            <h2 id="billing-auth-prompt-title" className="text-2xl font-semibold text-[color:var(--vf-text)]">Continue with sign-in</h2>
            <p className="mt-3 text-sm text-slate-400">{authPrompt.message}</p>
            <div className="mt-8 flex flex-col gap-3">
              <button
                onClick={() => redirectToAuthWithIntent(authPrompt.intentDraft, 'login')}
                className="w-full h-12 rounded-xl bg-white text-sm font-semibold text-black hover:bg-slate-200 transition-all shadow-sm"
              >
                Sign in
              </button>
              <button
                onClick={() => setAuthPrompt(null)}
                className="w-full h-12 rounded-xl border border-white/10 bg-transparent text-sm font-medium text-white hover:bg-white/5 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      {mode === 'public' && (
        <footer className="mt-24 border-t border-white/10 py-10 text-center text-sm text-slate-500 relative z-10">
          <p>© {new Date().getFullYear()} V FLOW AI. All rights reserved.</p>
          <div className="mt-6 flex justify-center">
             <LegalLinks linkClassName="hover:text-slate-300 transition-colors" />
          </div>
        </footer>
      )}
    </div>
  );
};
