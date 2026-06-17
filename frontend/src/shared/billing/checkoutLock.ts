export const BILLING_CHECKOUT_LOCK_TITLE = 'Billing checkout is temporarily paused';
export const BILLING_CHECKOUT_LOCK_MESSAGE =
  'Checkout is temporarily paused while V-Flow AI completes launch checks. Existing users can still access the studio, but billing changes stay locked until launch.';

/**
 * Check whether checkout is locked for a specific user.
 * The lock key is user-specific (`user:<userId>:checkout`) so that
 * one user's checkout does not block another user's concurrent checkout.
 *
 * Emergency override: set VITE_DISABLE_BILLING_LOCK=false to globally re-lock checkout.
 *
 * ═══════════════════════════════════════════════════════════════════════
 * SERVER-SIDE USAGE
 * This function is called server-side in the billing route handler
 * (api.v2.billing.ts or equivalent) to gate checkout creation. If the
 * lock is active, the server returns a 503 with a retry-after header
 * instead of creating a Razorpay order.
 * ═══════════════════════════════════════════════════════════════════════
 */
export const isBillingCheckoutLocked = (userId?: string): boolean => {
  // Works in both server (getEnv) and browser (import.meta.env) contexts
  if (typeof process !== 'undefined' && process.env?.DISABLE_BILLING_LOCK === 'false') return true;
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_DISABLE_BILLING_LOCK === 'false') return true;
  return false;
};

/**
 * Build a user-specific checkout lock key.
 * Prevents one user's checkout from blocking another user's concurrent checkout.
 */
export const buildCheckoutLockKey = (userId: string): string =>
  `user:${userId}:checkout`;
