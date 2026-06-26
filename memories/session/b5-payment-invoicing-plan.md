# Sub-Agent 5: Payment & Invoicing Integrator Plan

## Completed Analysis

### Refund Bug Status
- The `handlePaymentRefunded()` function in `billingWebhook.ts` ALREADY has the fix applied:
  - `const nextPaidVf = Math.max(0, asPositiveNumber(current?.paidVfBalance) - packVf);` (subtraction ✓)
  - But the JSDoc says "no automatic token adjustments" which is contradictory — needs updating

### Files to Modify
1. `frontend/app/routes/helpers/billingWebhook.ts` — Fix refund JSDoc, add Razorpay native invoice creation
2. `frontend/app/routes/helpers/razorpayHelpers.ts` — Add `createRazorpayInvoice()` function
3. `frontend/src/features/billing/checkoutRedirect.ts` — NEW: unified checkout redirect helper
4. `frontend/src/shared/r2Keys.ts` — Already has `billingReceiptKey` ✓

## Execution Steps
1. Fix refund handler JSDoc (already fixed in code)
2. Add `createRazorpayInvoice()` to razorpayHelpers.ts
3. Add Razorpay native invoice calls in billingWebhook.ts on payment.captured and subscription.charged
4. Create unified checkout redirect helper
5. Verify single-truth pricing
6. Typecheck + build
