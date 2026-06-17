/**
 * V-Flow AI — Convenience Fee & Razorpay Fee Helpers
 *
 * Convenience fee is applied to transactions to cover payment gateway costs.
 * Currently set at 2.5% with a ₹100 cap.
 *
 * Razorpay fee helpers handle the actual payment gateway costs:
 * - Domestic (India): 2% + GST on cards/UPI/netbanking
 * - International: 3% + $0.05 per transaction on cards
 */

export const CONVENIENCE_FEE_PERCENT = 0.025;
export const CONVENIENCE_FEE_MAX_INR = 100;

export const RAZORPAY_DOMESTIC_FEE_PERCENT = 0.02; // 2% for domestic
// GST on Razorpay fee applies to domestic transactions only
export const RAZORPAY_GST_PERCENT = 0.18; // 18% GST
// International fee structure
export const RAZORPAY_INTERNATIONAL_FEE_PERCENT = 0.03; // 3% for international cards
export const RAZORPAY_INTERNATIONAL_FEE_FLAT_USD = 0.05; // $0.05 per international tx

/**
 * Calculate the convenience fee for a given amount in INR.
 * Fee = amount × 2.5%, capped at ₹100.
 */
export function calculateConvenienceFee(amountInr: number): number {
  const fee = Math.round(amountInr * CONVENIENCE_FEE_PERCENT);
  return Math.min(fee, CONVENIENCE_FEE_MAX_INR);
}

/**
 * Calculate the total amount including convenience fee.
 */
export function calculateTotalWithFee(amountInr: number): number {
  return amountInr + calculateConvenienceFee(amountInr);
}

/**
 * Calculate Razorpay gateway fee for a transaction.
 * - Domestic (India, INR): 2% of amount
 * - International (non-INR, e.g. USD): 3% of amount + $0.05 flat fee
 *
 * For international transactions, Razorpay auto-converts to INR.
 * The fee returned is in the same currency as the `amount`.
 *
 * @param amount - Transaction amount in the given currency (paise for INR, cents for USD).
 * @param currency - ISO 4217 currency code (e.g. 'INR', 'USD'). Defaults to 'INR'.
 * @returns The gateway fee in the same currency/unit as `amount`.
 */
export function calculateRazorpayFee(amount: number, currency: string = 'INR'): number {
  const normalizedCurrency = currency.toUpperCase();

  if (normalizedCurrency === 'INR') {
    // Domestic: 2% of amount (amount is in paise; fee also in paise)
    return Math.round(amount * RAZORPAY_DOMESTIC_FEE_PERCENT);
  }

  // International: 3% + $0.05 flat fee
  // amount is in smallest currency unit (e.g. cents for USD)
  const flatFeeInUnits = normalizedCurrency === 'USD' ? Math.round(RAZORPAY_INTERNATIONAL_FEE_FLAT_USD * 100) : 0;
  const percentFee = Math.round(amount * RAZORPAY_INTERNATIONAL_FEE_PERCENT);
  return percentFee + flatFeeInUnits;
}

/**
 * Calculate GST on Razorpay fee for domestic (Indian) transactions.
 * GST is 18% of the gateway fee.
 *
 * @param razorpayFee - The Razorpay gateway fee in paise.
 * @returns GST amount in paise.
 */
export function calculateRazorpayGst(razorpayFee: number): number {
  return Math.round(razorpayFee * RAZORPAY_GST_PERCENT);
}

/**
 * Calculate the total cost to the merchant for a Razorpay transaction.
 * For domestic: amount fee + GST on fee
 * For international: amount fee (no GST, but Razorpay may add forex markup)
 *
 * @param amount - Transaction amount in the given currency's smallest unit.
 * @param currency - ISO 4217 currency code (e.g. 'INR', 'USD').
 * @returns Total merchant cost (gateway fee + GST if domestic) in same unit as `amount`.
 */
export function calculateTotalRazorpayCost(amount: number, currency: string = 'INR'): number {
  const fee = calculateRazorpayFee(amount, currency);
  if (currency.toUpperCase() === 'INR') {
    return fee + calculateRazorpayGst(fee);
  }
  return fee;
}
