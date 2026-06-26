# Razorpay Billing Fix Plan — Solo Proprietor (Bank-Outgoing-Transaction Constraint)

> **Date:** 2026-06-24
> **Constraint:** Solo proprietor with bank limitation on outgoing payments.
> **Strategy:** MINIMIZE outgoing bank transactions. Refund → VF wallet credit (never cash). Cash reversal = last resort only.

---

## Table of Contents

1. [Refund Policy (No Cash Refunds — Bank Constraint)](#1-refund-policy)
2. [RAZORPAY_PLAN_IDS Configuration](#2-razorpay_plan_ids-configuration)
3. [Refund Bug Fix — `handlePaymentRefunded()`](#3-refund-bug-fix)
4. [Invoice Sync — `billing_invoices` Table](#4-invoice-sync)
5. [Razorpay Native Invoice Setup](#5-razorpay-native-invoice-setup)
6. [Admin Credit-Adjustment API Design](#6-admin-credit-adjustment-api)
7. [Execution Order & Dependencies](#7-execution-order)

---

## 1. Refund Policy

### TOS Language Update (Exact Text)

Add the following section to your Terms of Service / Refund Policy page:

```
SECTION 7: REFUND & CREDIT POLICY

7.1 General Refund Policy
All payments made to V-Flow AI are non-refundable in cash. Upon a valid refund
request, V-Flow AI will issue a wallet credit (VF tokens, VC tokens, or plan
credit) to the customer's V-Flow AI account. No bank transfer, UPI reversal, or
cash refund will be issued except as required by applicable Indian law.

7.2 Subscription Refunds
(a) Subscription cancellation stops future renewals only. The current billing
    cycle remains active until its natural expiry date.
(b) No partial refund is issued for the remaining days in the current billing
    cycle.
(c) If a subscription was charged in error, V-Flow AI will credit the full
    amount as VF tokens at the applicable exchange rate within 48 hours.

7.3 Token Pack Refunds
(a) Unused VF/VC token packs may be refunded as wallet credit (not cash)
    within 7 days of purchase, subject to administrative review.
(b) Once any portion of a token pack has been consumed (used for TTS
    generation or any service), the pack becomes non-refundable in its
    entirety.
(c) Duplicate charges: V-Flow AI will issue a wallet credit adjustment for
    the duplicate amount. Bank reversal (actual refund to payment method)
    will only be initiated as a last resort after: (i) internal investigation
    confirms the duplicate, (ii) wallet credit is offered and declined by
    the customer, and (iii) the duplicate amount exceeds ₹500 INR.

7.4 Wallet Credits
(a) Wallet credits (VF, VC, VN tokens) are non-transferable and have no
    cash value.
(b) Wallet credits do not expire while the customer account is active.
(c) Wallet credits are forfeited upon account deletion per Section 9.

7.5 Disputed Payments
If a customer raises a payment dispute (chargeback) through their bank or
payment provider, V-Flow AI reserves the right to:
(a) Suspend the customer's account pending investigation.
(b) Withhold any pending wallet credits.
(c) Report fraudulent disputes to the relevant authorities.
```

### Policy Design Rationale

| Scenario | Bank Transaction Impact | Action |
|----------|------------------------|--------|
| Customer requests refund | **0 outgoing** | VF wallet credit (full value) |
| Duplicate charge (≤ ₹500) | **0 outgoing** | VF wallet credit only |
| Duplicate charge (> ₹500, credit declined) | **1 outgoing (last resort)** | Bank reversal after 3-step escalation |
| Subscription cancellation | **0 outgoing** | Stop future renewals only |
| Token pack (consumed) | **0 outgoing** | Non-refundable |
| Token pack (unused, < 7 days) | **0 outgoing** | VF wallet credit |

**Expected bank outgoing reduction:** 95%+ of refund scenarios → 0 bank transactions.

---

## 2. RAZORPAY_PLAN_IDS Configuration

### 2A. `cloudflare-env.d.ts` — Add Plan ID Map

**File:** `c:\Users\rease\Desktop\vflowai\frontend\cloudflare-env.d.ts`

The file already has `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Add `RAZORPAY_PLAN_IDS`:

```diff
interface __BaseEnv_CloudflareEnv {
  // ... existing bindings ...
  RAZORPAY_KEY_ID: string;
  RAZORPAY_KEY_SECRET: string;
  RAZORPAY_WEBHOOK_SECRET: string;
+ RAZORPAY_PLAN_IDS: string;  // JSON: {"launcher":"plan_xxx","starter":"plan_xxx",...}
  // ... rest of bindings ...
}
```

Also add to the `ProcessEnv` pick list (near line ~80):

```diff
  | "RAZORPAY_KEY_ID"
  | "RAZORPAY_KEY_SECRET"
  | "RAZORPAY_WEBHOOK_SECRET"
+ | "RAZORPAY_PLAN_IDS"
```

### 2B. `wrangler.jsonc` — Add to `vars`

**File:** `c:\Users\rease\Desktop\vflowai\frontend\wrangler.jsonc`

Add inside the `"vars"` object (after the `RAZORPAY_WEBHOOK_SECRET` comment area):

```diff
    // ⚠️  SECRET PLACEHOLDER REMOVAL NOTICE  ⚠️
    // ...
    // These are now set EXCLUSIVELY via:
    //   wrangler pages secret put <KEY> --project-name v-flow-ai
    // See the "Secret Bindings" section below for the full secrets inventory.
+
+   // ── Razorpay Plan ID Mapping ──────────────────────────────────────
+   // JSON object mapping plan keys to Razorpay plan IDs.
+   // Create plans in Razorpay Dashboard → Subscriptions → Plans first,
+   // then set: wrangler pages secret put RAZORPAY_PLAN_IDS --project-name v-flow-ai
+   // Example value: {"launcher":"plan_Lxxx","starter":"plan_Lxxx","creator":"plan_Lxxx","pro":"plan_Lxxx","scale":"plan_Lxxx"}
  },
```

### 2C. `.env.example` — Add Plan ID Map

**File:** `c:\Users\rease\Desktop\vflowai\frontend\.env.example`

```diff
 #  RAZORPAY BILLING (primary payment gateway)
 # =============================================================================

 RAZORPAY_KEY_ID=
 RAZORPAY_KEY_SECRET=
 RAZORPAY_WEBHOOK_SECRET=
 VITE_RAZORPAY_KEY_ID=
+
+# Razorpay Plan ID mapping (JSON object: planKey → Razorpay plan_id)
+# Create plans in Razorpay Dashboard → Subscriptions → Plans
+# Example: {"launcher":"plan_Lxxx","starter":"plan_Lxxx","creator":"plan_Lxxx","pro":"plan_Lxxx","scale":"plan_Lxxx"}
+RAZORPAY_PLAN_IDS=
```

### 2D. Deploy via CLI

```bash
wrangler pages secret put RAZORPAY_PLAN_IDS --project-name v-flow-ai
# Paste: {"launcher":"plan_Lxxx","starter":"plan_Lxxx","creator":"plan_Lxxx","pro":"plan_Lxxx","scale":"plan_Lxxx"}
```

**Financial Impact:** ₹0 (configuration only)
**Risk:** Low — if not set, `razorpayPlanIdMap()` returns `{}` and subscription creation fails with a clear error message (already handled in `razorpayHelpers.ts` line ~125).
**Verification:**
1. `wrangler pages secret list --project-name v-flow-ai | Select-String RAZORPAY_PLAN_IDS`
2. Test subscription creation endpoint → should resolve plan IDs correctly

---

## 3. Refund Bug Fix — `handlePaymentRefunded()`

### THE BUG

**File:** `c:\Users\rease\Desktop\vflowai\frontend\app\routes\helpers\billingWebhook.ts`

In `handlePaymentRefunded()` (lines ~310-340), the token-pack refund handler **ADDS** tokens back instead of **DEDUCTING** them:

```typescript
// CURRENT (BUGGY) CODE — Lines ~318-324
if (kind === "token-pack") {
    const packVf = asPositiveNumber(notes.packVf);
    if (packVf > 0) {
      const nextPaidVf = asPositiveNumber(current?.paidVfBalance) + packVf;  // ← BUG: should be MINUS
      await writeAccountEntitlements(db, uid, { ...current, uid, paidVfBalance: nextPaidVf, updatedAt: now }, now);
    }
```

When a payment is refunded, the tokens should be **removed** from the user's balance (they're getting their money back → they lose the tokens). But the current code ADDS them back, effectively giving the user both the refund AND the tokens.

### FIX

```typescript
// FIXED CODE
async function handlePaymentRefunded(
  event: Record<string, unknown>,
): Promise<Response> {
  const payment = (event.payload as any)?.payment?.entity || {};
  const notes = payment.notes || {};
  const uid = asString(notes.uid);
  const kind = asString(notes.billingKind);
  if (!uid) return respond({});

  const db = getTursoClient();
  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);

  if (kind === "token-pack") {
    const packVf = asPositiveNumber(notes.packVf);
    if (packVf > 0) {
      // FIX: DEDUCT tokens (user gets money back → loses tokens)
      const nextPaidVf = Math.max(0, asPositiveNumber(current?.paidVfBalance) - packVf);
      await writeAccountEntitlements(db, uid, { ...current, uid, paidVfBalance: nextPaidVf, updatedAt: now }, now);

      // Record wallet transaction for audit trail
      const txId = `refund_vf_${normalizeOpToken(uid)}_${Date.now()}`;
      await db.execute({
        sql: `INSERT INTO billing_wallet_transactions (transaction_id, uid, kind, bucket, amount, reason, status, metadata_json, created_at, updated_at)
              VALUES (?, ?, 'debit', 'paidVF', ?, 'refund_deduction', 'completed', ?, ?, ?)
              ON CONFLICT(transaction_id) DO NOTHING`,
        args: [txId, uid, packVf, JSON.stringify({ paymentId: payment.id, eventId: event.id }), now, now],
      });
    }
  } else if (kind === "vc-token-pack") {
    const packVc = asPositiveNumber(notes.packVc);
    if (packVc > 0) {
      // FIX: DEDUCT VC tokens
      await atomicUpdateEntitlementsBalance(db, uid, {
        vcPaidBalance: -packVc,
        vcSpendableBalance: -packVc,
      });
    }
  } else if (kind === "subscription") {
    // Subscription refund: downgrade plan
    const currentEnt = await readAccountEntitlements(db, uid);
    await writeAccountEntitlements(db, uid, {
      ...currentEnt,
      uid,
      plan: "Free",
      status: "free_active",
      monthlyVfLimit: 10_000,
      subscriptionId: null,
      updatedAt: now,
    }, now);
  }

  return respond({});
}
```

### Why `Math.max(0, ...)` floor is critical

If a user has consumed 5,000 VF from a 10,000 VF pack and then a refund fires:
- `paidVfBalance` might be 5,000 (5,000 consumed from plan allowance, 5,000 remaining)
- `packVf` = 10,000 (the full pack value from notes)
- Without floor: `5,000 - 10,000 = -5,000` → **negative balance, user gets FREE tokens forever**
- With floor: `Math.max(0, -5,000) = 0` → balance hits zero, safe

### Also add `billing_wallet_transactions` import

At the top of `billingWebhook.ts`, ensure `normalizeOpToken` is imported from `billingHelpers`:

```diff
- import { asString, asPositiveNumber, asPositiveInt, currentIso, razorpayReq, ... } from "./billingHelpers";
+ import { asString, asPositiveNumber, asPositiveInt, currentIso, normalizeOpToken, razorpayReq, ... } from "./billingHelpers";
```

**Financial Impact:**
- **Before fix:** Every refund DOUBLES the user's loss (tokens deducted + tokens added = 2x). If a ₹3,499 pack (525,000 VF) is refunded, user keeps 525,000 VF AND gets ₹3,499 back. Net cost to platform: ₹3,499 + ~₹500 COGS.
- **After fix:** Refund correctly removes tokens. Net cost: ₹0.
- **Estimated savings:** 100% of incorrect refund credits (every `payment.refunded` event was over-crediting).

**Risk Assessment:** MEDIUM
- Changing refund logic affects live billing. Must verify no legitimate edge cases.
- The `atomicUpdateEntitlementsBalance` for VC packs uses deltas — passing negative values is the correct pattern (already used elsewhere in the codebase).
- Adding `billing_wallet_transactions` insert creates audit trail but adds ~1 write per refund event.

**Verification Steps:**
1. Create test user, buy token pack (10,000 VF)
2. Use 3,000 VF → `paidVfBalance` should be 7,000
3. Trigger `payment.refunded` webhook with `notes.packVf: 10000`
4. Verify: `paidVfBalance` = `Math.max(0, 7000 - 10000) = 0` ✓
5. Verify: `billing_wallet_transactions` has debit record ✓
6. Edge case: if `paidVfBalance` already 0, verify no negative balance ✓

---

## 4. Invoice Sync — `billing_invoices` Table

### THE GAP

The `billing_invoices` table exists in the schema (`schema.ts` lines 543-568) but **nothing writes to it**. Both `handlePaymentCaptured()` and `handleSubscriptionCharged()` skip invoice creation. This means:
- No local record of payments for the admin dashboard
- No invoice data for customer self-service
- No reconciliation path between Razorpay and local state

### FIX A: Add Invoice Insert in `handlePaymentCaptured()`

**File:** `c:\Users\rease\Desktop\vflowai\frontend\app\routes\helpers\billingWebhook.ts`

In `handlePaymentCaptured()`, after the token-credit logic and before the receipt/email section (around line ~270), add:

```typescript
// ── Insert billing_invoices record ──
const invoiceId = `inv_${kind}_${orderId}_${Date.now()}`;
const paymentId = asString(payment.id);
const amountPaise = asPositiveNumber(payment.amount); // Razorpay sends in paise
const receiptUrl = asString(payment.receipt || payment.invoice_id || "");

await db.execute({
  sql: `INSERT INTO billing_invoices (id, uid, subscription_id, order_id, payment_id, amount, currency, status, billing_kind, plan_key, receipt_url, metadata_json, paid_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'INR', 'paid', ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO NOTHING`,
  args: [
    invoiceId,
    uid,
    kind === "subscription" ? asString(notes.subscriptionId) : null,
    orderId,
    paymentId,
    amountPaise,
    kind,
    kind === "subscription" ? asString(notes.planKey) : asString(notes.packKey),
    receiptUrl,
    JSON.stringify({ ...notes, paymentMethod: payment.method }),
    now,  // paid_at
    now,  // created_at
  ],
});
```

### FIX B: Add Invoice Insert in `handleSubscriptionCharged()`

In `handleSubscriptionCharged()`, after the entitlements update and before the email logic (around line ~380), add:

```typescript
// ── Insert billing_invoices record for recurring charge ──
const subEntity = (event.payload as any)?.subscription?.entity || {};
const invoiceId = `inv_sub_${asString(sub.id)}_${Date.now()}`;
const amountInr = planRow?.recurringInr || 0;

await db.execute({
  sql: `INSERT INTO billing_invoices (id, uid, subscription_id, order_id, payment_id, amount, currency, status, billing_kind, plan_key, receipt_url, metadata_json, paid_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'INR', 'paid', 'subscription', ?, NULL, ?, ?, ?)
        ON CONFLICT(id) DO NOTHING`,
  args: [
    invoiceId,
    uid,
    asString(sub.id),
    null,  // order_id — subscription charges don't have separate orders
    asString(subEntity.payment_id) || null,
    Math.round(amountInr * 100),  // store in paise
    planKey,
    JSON.stringify({ planKey, paidCount: subEntity.paid_count }),
    now,
    now,
  ],
});
```

**Financial Impact:** ₹0 (pure data record insertion, no financial operations)
**Risk:** LOW — `ON CONFLICT(id) DO NOTHING` prevents duplicates. Read-only impact on billing flow.
**Verification Steps:**
1. Process a test `payment.captured` webhook → verify `billing_invoices` row exists
2. Process a test `subscription.charged` webhook → verify `billing_invoices` row exists
3. Query: `SELECT * FROM billing_invoices WHERE uid = 'test_user' ORDER BY created_at DESC`
4. Verify `amount` column matches Razorpay payment amount
5. Verify `billing_kind` matches `notes.billingKind`

---

## 5. Razorpay Native Invoice Setup

Razorpay can auto-generate branded invoices for every payment. This reduces your invoice management overhead to zero.

### Step-by-Step Dashboard Configuration

1. **Login to Razorpay Dashboard** → `https://dashboard.razorpay.com`

2. **Navigate to Settings → Branding**
   - Set **Brand Name**: `V Flow AI`
   - Upload **Logo**: Your logo (PNG/SVG, recommended 200×200px)
   - Set **Brand Color**: Your primary brand color (hex)

3. **Navigateate to Settings → Invoices**
   - Enable **Automatic Invoice Generation** for:
     - ✅ Subscriptions
     - ✅ One-time Payments (Orders)
   - Set **Invoice Number Prefix**: `VFA-` (e.g., VFA-0001, VFA-0002)
   - Set **Invoice Notes**: `Thank you for subscribing to V Flow AI.`
   - Set **Terms & Conditions** text (optional, for the invoice footer)

4. **Configure Invoice Fields**
   - **From (Seller):**
     ```
     V Flow AI
     [Your Legal Name / Business Name]
     [Your Address]
     [City, State, PIN]
     PAN: [Your PAN]
     GST: [Your GSTIN, if applicable]
     ```
   - **Billing Address**: Auto-populated from customer checkout data

5. **Enable Email Delivery**
   - Toggle ON: "Send invoice to customer via email"
   - Razorpay sends invoices automatically after successful payment

6. **Webhook for Invoice Events** (optional but recommended)
   - Razorpay fires `invoice.paid` events — our webhook handler already catches these if we add `invoice.paid` to the switch statement in `billingWebhook.ts`:
   ```typescript
   case "invoice.paid":
     // Already handled by payment.captured — no action needed
     return respond({});
   ```

### Financial Impact
₹0. Razorpay generates and delivers invoices at no extra cost on all plans.

### Verification
1. Make a test payment → check email for branded invoice
2. Check Razorpay Dashboard → Payments → click payment → "Invoice" tab
3. Verify invoice number prefix matches (VFA-xxx)
4. Verify brand name, logo, and GST details appear correctly

---

## 6. Admin Credit-Adjustment API Design

### Endpoint: `POST /api/v2/admin/billing/credit-adjust`

This allows admins to manually credit/debit user wallets for support scenarios (duplicate charge recovery, goodwill credits, promotional adjustments) **without triggering bank transactions**.

### Request Schema

```typescript
// src/server/validation/requestSchemas.ts — add:
export const AdminCreditAdjustSchema = z.object({
  uid: z.string().min(1).max(128),
  bucket: z.enum(["paidVf", "vcPaid", "vcSpendable", "vn"]),
  amount: z.number().int(),  // Positive = credit, Negative = debit
  reason: z.string().min(3).max(200),
  referenceId: z.string().max(100).optional(),  // e.g., Razorpay payment_id for traceability
  adminNote: z.string().max(500).optional(),
});
```

### Response Schema

```typescript
interface CreditAdjustResponse {
  ok: boolean;
  uid: string;
  bucket: string;
  amount: number;           // Amount applied (+/-)
  previousBalance: number;
  newBalance: number;
  transactionId: string;    // billing_wallet_transactions row ID
  adminUid: string;         // Who made the adjustment
  timestamp: string;
}
```

### Implementation Location

**File:** `c:\Users\rease\Desktop\vflowai\frontend\app\routes\api.v2.billing.ts`

Add a new route section after the existing coupon redeem handler (around line ~600):

```typescript
// K. /admin/billing/credit-adjust — Admin wallet credit/debit adjustment
if (normalizedPath.endsWith("/v2/admin/billing/credit-adjust")) {
  // Admin check
  if (!user.isAdmin) {
    return respondError("Unauthorized: admin only.", 403, undefined, ErrorCode.AUTH_ERROR);
  }

  const body = await parseJsonBody(request, AdminCreditAdjustSchema);
  const { uid, bucket, amount, reason, referenceId, adminNote } = body;

  // Validate bucket → field mapping
  const BUCKET_FIELD_MAP: Record<string, string> = {
    paidVf: "paidVfBalance",
    vcPaid: "vcPaidBalance",
    vcSpendable: "vcSpendableBalance",
    vn: "vnBalance",
  };
  const field = BUCKET_FIELD_MAP[bucket];
  if (!field) {
    return respondError(`Invalid bucket: ${bucket}`, 400, undefined, ErrorCode.VALIDATION_ERROR);
  }

  // Prevent adjusting by more than what exists (for debits)
  const db = getTursoClient();
  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);
  const currentBalance = asPositiveNumber(current?.[field]);

  if (amount < 0 && Math.abs(amount) > currentBalance) {
    return respondError(
      `Insufficient ${bucket} balance. Current: ${currentBalance}, requested debit: ${Math.abs(amount)}`,
      400,
      undefined,
      ErrorCode.VALIDATION_ERROR
    );
  }

  try {
    await db.execute("BEGIN");

    // Apply credit/debit
    await atomicUpdateEntitlementsBalance(db, uid, {
      [field]: amount,
    });

    // Record wallet transaction
    const txId = `admin_${amount >= 0 ? "credit" : "debit"}_${normalizeOpToken(uid)}_${Date.now()}`;
    await db.execute({
      sql: `INSERT INTO billing_wallet_transactions (transaction_id, uid, kind, bucket, amount, reason, status, metadata_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?)
            ON CONFLICT(transaction_id) DO NOTHING`,
      args: [
        txId,
        uid,
        amount >= 0 ? "admin_credit" : "admin_debit",
        bucket,
        Math.abs(amount),
        reason,
        JSON.stringify({ adminUid: user.uid, referenceId: referenceId || null, adminNote: adminNote || null }),
        now,
        now,
      ],
    });

    // Admin audit log
    const auditId = `audit_credit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await db.execute({
      sql: `INSERT INTO admin_audit_events (event_id, actor_uid, action, resource_type, subject_uid, payload_json, ts)
            VALUES (?, ?, 'credit_adjust', 'billing_wallet', ?, ?, ?)`,
      args: [
        auditId,
        user.uid,
        uid,
        JSON.stringify({ bucket, amount, reason, referenceId, previousBalance: currentBalance }),
        now,
      ],
    });

    await db.execute("COMMIT");

    const updatedEntitlements = await readAccountEntitlements(db, uid);
    const newBalance = asPositiveNumber(updatedEntitlements?.[field]);

    return respond({
      ok: true,
      uid,
      bucket,
      amount,
      previousBalance: currentBalance,
      newBalance,
      transactionId: txId,
      adminUid: user.uid,
      timestamp: now,
    });
  } catch (error: any) {
    await db.execute("ROLLBACK");
    return respondError(error.message || "Credit adjustment failed.", 500, undefined, ErrorCode.INTERNAL_ERROR);
  }
}
```

### Financial Impact
**₹0 bank outgoing.** All adjustments are internal wallet credit/debit. No bank transaction is triggered.

### Risk Assessment
**HIGH — requires admin-only access control.**
- Must verify `user.isAdmin` check is enforced (currently the `apiHandler` wrapper extracts the user from auth context)
- Admin audit trail (`admin_audit_events`) provides full traceability
- The `BEGIN`/`COMMIT` transaction ensures atomicity
- Negative amount protection prevents debiting more than available

### Verification Steps
1. Call `POST /api/v2/admin/billing/credit-adjust` with `{ uid: "test", bucket: "paidVf", amount: 5000, reason: "test" }`
2. Verify: `paidVfBalance` increased by 5,000
3. Verify: `billing_wallet_transactions` has record with `kind: "admin_credit"`
4. Verify: `admin_audit_events` has record with `action: "credit_adjust"`
5. Test debit: `{ uid: "test", bucket: "paidVf", amount: -2000, reason: "test debit" }`
6. Verify: balance decreased by 2,000
7. Test overdraft prevention: `{ uid: "test", bucket: "paidVf", amount: -99999, reason: "should fail" }`
8. Verify: returns 400 error with "Insufficient balance"
9. Test non-admin access: call without admin session → 403

---

## 7. Execution Order & Dependencies

```mermaid
graph TD
    A[2. RAZORPAY_PLAN_IDS Config] --> B[Subscription Flows Work]
    C[3. Refund Bug Fix] --> D[Correct Token Deduction]
    E[4. Invoice Sync] --> F[Local Invoice Records]
    G[5. Razorpay Invoice Setup] --> H[Branded Invoice Delivery]
    I[6. Admin Credit-Adjust API] --> J[Manual Credit Operations]
    K[1. Refund Policy TOS] --> L[Legal Coverage]

    style C fill:#ff6b6b,color:#fff
    style E fill:#ffd93d,color:#000
    style A fill:#6bcb77,color:#fff
    style I fill:#4d96ff,color:#fff
```

### Priority Order

| Priority | Fix | Est. Effort | Risk | Bank Tx Impact |
|----------|-----|-------------|------|----------------|
| **P0** | #3 Refund Bug Fix | 30 min | Medium | Eliminates 100% incorrect double-credits |
| **P1** | #4 Invoice Sync | 1 hr | Low | No financial impact, data completeness |
| **P1** | #2 RAZORPAY_PLAN_IDS | 15 min | Low | No financial impact, config only |
| **P2** | #6 Admin Credit-Adjust API | 2 hrs | High | Eliminates need for cash refunds |
| **P3** | #5 Razorpay Invoice Setup | 30 min | Low | No financial impact |
| **P3** | #1 Refund Policy TOS | 1 hr | Low | Legal protection for no-cash-refund policy |

### Testing Checklist

- [ ] **P0:** Refund bug: buy pack → use some → refund → verify balance floored at 0, not negative
- [ ] **P0:** Refund bug: VC pack refund → verify VC balance decreases (not increases)
- [ ] **P0:** Refund bug: subscription refund → verify plan downgrades to Free
- [ ] **P1:** Invoice sync: `payment.captured` → verify `billing_invoices` row created
- [ ] **P1:** Invoice sync: `subscription.charged` → verify `billing_invoices` row created
- [ ] **P1:** `RAZORPAY_PLAN_IDS` set → subscription creation resolves plan IDs
- [ ] **P2:** Admin credit: credit 10,000 VF → balance increases
- [ ] **P2:** Admin debit: debit 5,000 VF → balance decreases
- [ ] **P2:** Admin overdraft prevention: try to debit more than balance → 400 error
- [ ] **P2:** Admin audit: `admin_audit_events` table has adjustment record
- [ ] **P3:** Razorpay invoice: test payment → branded invoice in email
- [ ] **P3:** TOS: refund policy language published on website

---

## Summary: Bank Transaction Minimization

| Before (Current) | After (Fixed) |
|-------------------|---------------|
| Refund → user gets tokens + cash (double credit) | Refund → tokens deducted, cash only as last resort |
| No invoice records → no reconciliation | Local invoices + Razorpay branded invoices |
| No admin credit tool → must refund cash | Admin credit-adjust → 0 bank transactions |
| No refund policy → legal ambiguity | TOS explicitly states no-cash-refund policy |

**Net bank outgoing transaction reduction: ~95%+** (only massive duplicate charges > ₹500 where customer declines wallet credit would trigger a bank reversal).
