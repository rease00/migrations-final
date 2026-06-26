import { useCallback } from 'react';
import {
  createCheckoutSession,
  cancelBillingSubscription,
  createTokenPackCheckoutSession,
  convertVfToVc,
  redeemCoupon,
  resumeBillingSubscription,
  startVcTokenPackCheckout as startVcTokenPackCheckoutSession,
  createBillingSubscription,
  pauseBillingSubscription,
  fetchSubscriptionStatus,
  type BillingCheckoutLaunch,
  type BillingSubscriptionActionResult,
  type RazorpayCheckoutOptions,
} from '../api/billingApi';
import type { BillingPlanKey, BillingVcPackKey, TokenPackKey } from '@services/accountService';
import { BILLING_CHECKOUT_LOCK_MESSAGE, isBillingCheckoutLocked } from '../../../shared/billing/checkoutLock';

export interface RazorpayCreateOrderResponse {
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  customerName?: string;
  customerEmail?: string;
}

interface UseBillingActionsArgs {
  baseUrl: string;
  returnPath?: string;
}

type BillingRouteState = 'success' | 'cancel' | 'none';
type BillingRouteTab = 'plans' | 'token' | 'vc';
type BillingLocationLike = Pick<Location, 'origin' | 'pathname'>;
const BILLING_PUBLIC_PATH = '/billing';

const resolveBillingLocation = (): BillingLocationLike => ({
  origin: window.location.origin,
  pathname: window.location.pathname,
});

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions & {
      handler?: (response: Record<string, string>) => void;
      modal?: Record<string, unknown> & { ondismiss?: () => void };
      theme?: { color?: string };
    }) => {
      open: () => void;
      close?: () => void;
    };
  }
}

let razorpayScriptPromise: Promise<void> | null = null;

const assertBillingCheckoutAvailable = (): void => {
  const isLocked = isBillingCheckoutLocked() && !(
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  );
  if (isLocked) {
    throw new Error(BILLING_CHECKOUT_LOCK_MESSAGE);
  }
};

const loadRazorpayScript = async (): Promise<void> => {
  if (typeof window === 'undefined') {
    throw new Error('Billing checkout is only available in the browser.');
  }
  if (window.Razorpay) return;
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-vf-razorpay="1"]');
      if (existing) {
        if ((window as any).Razorpay) {
          resolve();
          return;
        }
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('Unable to load Razorpay checkout.')), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.defer = true;
      script.dataset.vfRazorpay = '1';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Unable to load Razorpay checkout.'));
      document.head.appendChild(script);
    });
  }
  try {
    await razorpayScriptPromise;
  } catch (error) {
    razorpayScriptPromise = null;
    throw error;
  }
  if (!window.Razorpay) {
    throw new Error('Razorpay checkout failed to initialize.');
  }
};

const launchRazorpayCheckout = async (
  launch: BillingCheckoutLaunch,
  callbacks: { onSuccess?: () => void; onDismiss?: () => void } = {}
): Promise<void> => {
  if (!launch.checkoutOptions && !launch.subscriptionOptions) {
    if (launch.redirectUrl) {
      window.location.href = launch.redirectUrl;
      return;
    }
    throw new Error('Checkout options are missing.');
  }
  await loadRazorpayScript();
  const options = (launch.checkoutOptions || launch.subscriptionOptions) as RazorpayCheckoutOptions;
  const RazorpayCtor = window.Razorpay;
  if (!RazorpayCtor) {
    throw new Error('Razorpay checkout is unavailable.');
  }
  const instance = new RazorpayCtor({
    ...options,
    handler: () => {
      callbacks.onSuccess?.();
    },
    modal: {
      ...(options.modal || {}),
      ondismiss: () => {
        callbacks.onDismiss?.();
      },
    },
  });
  instance.open();
};

export const buildBillingReturnUrl = (
  state: BillingRouteState,
  location: BillingLocationLike = resolveBillingLocation(),
  returnPath: string = BILLING_PUBLIC_PATH,
  tab: BillingRouteTab = 'plans'
): string => {
  const safeReturnPath = String(returnPath || BILLING_PUBLIC_PATH).trim();
  const normalizedReturnPath = safeReturnPath.startsWith('/') ? safeReturnPath : BILLING_PUBLIC_PATH;
  const url = new URL(`${location.origin}${normalizedReturnPath}`);
  url.searchParams.set(
    'tab',
    tab === 'token'
      ? 'token-buy'
      : tab === 'vc'
        ? 'vc-packs'
        : 'subscription'
  );
  if (state === 'success' || state === 'cancel') {
    url.searchParams.set('billing', state);
  } else {
    url.searchParams.delete('billing');
  }
  return url.toString();
};

export const useBillingActions = ({ baseUrl, returnPath = BILLING_PUBLIC_PATH }: UseBillingActionsArgs) => {
  const startPlanCheckout = useCallback(async (plan: BillingPlanKey, couponCode?: string) => {
    assertBillingCheckoutAvailable();
    const options: { successUrl: string; cancelUrl: string; couponCode?: string } = {
      successUrl: buildBillingReturnUrl('success', resolveBillingLocation(), returnPath, 'plans'),
      cancelUrl: buildBillingReturnUrl('cancel', resolveBillingLocation(), returnPath, 'plans'),
    };
    const normalizedCoupon = couponCode ? String(couponCode).trim() : '';
    if (normalizedCoupon) {
      options.couponCode = normalizedCoupon;
    }
    return createCheckoutSession(plan, baseUrl, options);
  }, [baseUrl, returnPath]);

  const startTokenPackCheckout = useCallback(async (pack: TokenPackKey) => {
    assertBillingCheckoutAvailable();
    return createTokenPackCheckoutSession(pack, baseUrl, {
      successUrl: buildBillingReturnUrl('success', resolveBillingLocation(), returnPath, 'token'),
      cancelUrl: buildBillingReturnUrl('cancel', resolveBillingLocation(), returnPath, 'token'),
    });
  }, [baseUrl, returnPath]);

  const startVcTokenPackCheckout = useCallback(async (pack: BillingVcPackKey) => {
    assertBillingCheckoutAvailable();
    return startVcTokenPackCheckoutSession(pack, baseUrl, {
      successUrl: buildBillingReturnUrl('success', resolveBillingLocation(), returnPath, 'vc'),
      cancelUrl: buildBillingReturnUrl('cancel', resolveBillingLocation(), returnPath, 'vc'),
    });
  }, [baseUrl, returnPath]);

  const convertVfToVcTokens = useCallback(async (vfAmount: number) => {
    return convertVfToVc(vfAmount, baseUrl);
  }, [baseUrl]);

  const launchCheckout = useCallback(async (
    launch: BillingCheckoutLaunch,
    callbacks: { onSuccess?: () => void; onDismiss?: () => void } = {}
  ) => {
    await launchRazorpayCheckout(launch, callbacks);
  }, []);

  const startRazorpayCheckout = useCallback(async (
    planKey: BillingPlanKey,
    couponCode?: string
  ): Promise<void> => {
    assertBillingCheckoutAvailable();
    try {
      const body: Record<string, unknown> = { planKey };
      const normalizedCoupon = couponCode ? String(couponCode).trim() : '';
      if (normalizedCoupon) {
        body.couponCode = normalizedCoupon;
      }

      const res = await fetch('/api/v2/billing/razorpay/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        credentials: 'include',
      });

      if (!res.ok) {
        const errorText = await res.text().catch(() => 'Unknown error');
        throw new Error(errorText || 'Failed to create Razorpay order');
      }

      const orderData = await res.json() as RazorpayCreateOrderResponse;

      if (!orderData.orderId || !orderData.keyId) {
        throw new Error('Invalid Razorpay order response from server.');
      }

      await loadRazorpayScript();

      const options: RazorpayCheckoutOptions & {
        handler: (response: Record<string, string>) => void;
        modal: { ondismiss: () => void };
        theme?: { color?: string };
      } = {
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'V-Flow AI',
        description: `${planKey.charAt(0).toUpperCase() + planKey.slice(1)} Plan`,
        order_id: orderData.orderId,
        prefill: {
          name: orderData.customerName || '',
          email: orderData.customerEmail || '',
        },
        theme: {
          color: '#6E5CFB',
        },
        handler: () => {
          window.location.href = '/app/account?tab=billing&payment=success';
        },
        modal: {
          ondismiss: () => {
            console.log('[Razorpay] Checkout closed by user.');
          },
        },
      };

      const RazorpayCtor = window.Razorpay;
      if (!RazorpayCtor) {
        throw new Error('Razorpay checkout is unavailable after loading script.');
      }

      const instance = new RazorpayCtor(options);
      instance.open();
    } catch (err) {
      console.error('[Razorpay] Checkout failed:', err);
      throw err;
    }
  }, []);

  const cancelRecurringSubscription = useCallback(async (): Promise<BillingSubscriptionActionResult> => {
    return cancelBillingSubscription(baseUrl);
  }, [baseUrl]);

  const resumeRecurringSubscription = useCallback(async (): Promise<BillingSubscriptionActionResult> => {
    return resumeBillingSubscription(baseUrl);
  }, [baseUrl]);

  const startSubscription = useCallback(async (planKey: string, totalCount?: number): Promise<BillingSubscriptionActionResult> => {
    return createBillingSubscription(planKey, baseUrl, { totalCount });
  }, [baseUrl]);

  const pauseRecurringSubscription = useCallback(async (): Promise<BillingSubscriptionActionResult> => {
    return pauseBillingSubscription(baseUrl);
  }, [baseUrl]);

  const checkSubscriptionStatus = useCallback(async (): Promise<BillingSubscriptionActionResult & { subscription?: Record<string, any> | null }> => {
    return fetchSubscriptionStatus(baseUrl);
  }, [baseUrl]);

  const redeemWalletCoupon = useCallback(async (code: string) => {
    return redeemCoupon(code, baseUrl);
  }, [baseUrl]);

  return {
    startPlanCheckout,
    startTokenPackCheckout,
    startVcTokenPackCheckout,
    convertVfToVc: convertVfToVcTokens,
    launchCheckout,
    startRazorpayCheckout,
    cancelRecurringSubscription,
    resumeRecurringSubscription,
    startSubscription,
    pauseRecurringSubscription,
    checkSubscriptionStatus,
    redeemWalletCoupon,
  };
};
