/**
 * Unified Checkout Redirect Helper
 *
 * SINGLE function that determines the correct post-payment redirect path
 * regardless of where the user initiated checkout (landing page, billing
 * page, or app workspace).
 *
 * ═══════════════════════════════════════════════════════════════════════
 * SOLE PAYMENT PROVIDER: Razorpay
 * Stripe has been fully removed. All billing flows use Razorpay exclusively.
 * ═══════════════════════════════════════════════════════════════════════
 */

import type { BillingCheckoutKind } from '@/features/billing/checkoutIntent';
import { resolveSafeInternalNextPath } from '@/app/navigation';

/**
 * Determine the post-payment redirect path based on the checkout kind
 * and the user's current context.
 *
 * Uses `resolveSafeInternalNextPath` from the navigation module to validate
 * and sanitize all redirect paths, preventing open-redirect vulnerabilities.
 *
 * @param kind - Checkout kind (subscription, token-pack, vc-token-pack)
 * @param params.resumePath - Previously stored resume path from checkout intent
 * @param params.isAuthenticated - Whether the user is authenticated
 * @param params.isWorkspace - Whether the user is in a workspace context
 * @returns Safe internal redirect path
 *
 * Usage after payment success:
 * ```ts
 * import { getPostCheckoutRedirect } from '@/features/billing/checkoutRedirect';
 * const redirectPath = getPostCheckoutRedirect('subscription', {
 *   resumePath: '/app/billing',
 *   isAuthenticated: true,
 *   isWorkspace: false,
 * });
 * ```
 */
export function getPostCheckoutRedirect(
  _kind: BillingCheckoutKind,
  params: {
    resumePath?: string | null;
    isAuthenticated: boolean;
    isWorkspace?: boolean;
  },
): string {
  const { resumePath, isAuthenticated, isWorkspace } = params;

  // Always respect a stored resume path if it's safe (validated by navigation module)
  const safeResumePath = resolveSafeInternalNextPath(resumePath, null);
  if (safeResumePath) {
    return safeResumePath;
  }

  // If user is in the workspace, redirect back to workspace billing
  if (isWorkspace) {
    return '/app/workspace/billing';
  }

  // If user is authenticated, redirect to app billing
  if (isAuthenticated) {
    return '/app/billing';
  }

  // Default: public billing page
  return '/billing';
}

/**
 * Build a redirect response or URL parameter string with checkout result.
 * Used for both server-side redirects and client-side navigation.
 *
 * @param redirectPath - The path to redirect to
 * @param params.success - Whether the checkout was successful
 * @param params.kind - Checkout kind for display context
 * @param params.message - Optional success/error message
 * @returns URL string with query parameters
 */
export function buildCheckoutRedirectUrl(
  redirectPath: string,
  params: {
    success?: boolean;
    kind?: BillingCheckoutKind;
    message?: string;
  } = {},
): string {
  const safePath = resolveSafeInternalNextPath(redirectPath, '/app/billing');
  if (!safePath) return '/app/billing'; // defensive fallback
  const searchParams = new URLSearchParams();

  if (params.success !== undefined) {
    searchParams.set('checkout', params.success ? 'success' : 'failed');
  }
  if (params.kind) {
    searchParams.set('kind', params.kind);
  }
  if (params.message) {
    searchParams.set('message', params.message);
  }

  const qs = searchParams.toString();
  return qs ? `${safePath}?${qs}` : safePath;
}
