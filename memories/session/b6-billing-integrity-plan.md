# B6-Billing-Integrity Execution Plan

## Files to Modify
1. `frontend/app/routes/helpers/billingHelpers.ts` — Fix writeAccountEntitlements (json_set partial writes)
2. `frontend/app/routes/helpers/receiptView.ts` — Fix double-division math
3. `frontend/app/routes/api.v2.billing.ts` — Fix coupon TOCTOU, add idempotency for Razorpay
4. `frontend/app/routes/helpers/billingWebhook.ts` — Add event ordering mechanism, IP validation
5. `frontend/app/routes/helpers/razorpayHelpers.ts` — Add IP validation, idempotency helpers

## Issues to Fix

### 1. JSON-overwrite race in writeAccountEntitlements
- Replace full JSON blob writes with json_set-based partial updates
- Create `setAccountEntitlementFields()` for setting specific fields atomically
- Keep `writeAccountEntitlements` as-is for initial creation, but use it only when uid doesn't exist

### 2. Coupon TOCTOU race
- The checkout-session route reads coupon without any lock
- Move coupon read+validate into a transaction or use atomic read+check
- Add `SELECT ... FOR UPDATE` via Turso serialized transaction

### 3. Receipt double-division math error
- `receiptView.ts` divides `amountTotal` (already in rupees) by 100 again
- Fix: Remove the `/ 100` division

### 4. Checkout idempotency
- Razorpay create-order endpoint doesn't support idempotency
- Implement server-side dedup using KV/store with idempotency key

### 5. Webhook IP validation
- Add Razorpay IP range validation
- Razorpay publishes IP ranges at https://razorpay.com/docs/webhooks/#ip-addresses-to-whitelist

### 6. No event ordering mechanism
- Serialize webhook event processing per-resource (per-user)
- Use a queue or event sequence number
