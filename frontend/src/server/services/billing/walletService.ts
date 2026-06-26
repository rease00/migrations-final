/**
 * Wallet Service — Atomic wallet operations with transaction isolation
 *
 * All wallet credit/debit/conversion operations MUST go through this service
 * to ensure atomicity and prevent race conditions where concurrent requests
 * could double-spend or create negative balances.
 *
 * ═══════════════════════════════════════════════════════════════════════
 * Transaction Safety Guarantees:
 * 1. All mutations use DB BEGIN/COMMIT/ROLLBACK
 * 2. Credit operations are idempotent (ON CONFLICT DO NOTHING)
 * 3. Debit operations check sufficient balance BEFORE deducting
 * 4. Wallet transactions are logged for audit trail
 * ═══════════════════════════════════════════════════════════════════════
 *
 * ═══════════════════════════════════════════════════════════════════════
 * Razorpay Payment Flow → Wallet Credits
 *
 * When a Razorpay payment succeeds and the webhook is verified:
 *   1. Razorpay sends `payment.captured` webhook to /api/webhooks/razorpay
 *   2. webhook handler verifies signature using RAZORPAY_WEBHOOK_SECRET
 *   3. On verification, walletCredit() is called with:
 *      - uid from the webhook payload notes.uid
 *      - bucket: 'paidVF'
 *      - amount: the VF credits purchased (tokens, not INR amount)
 *      - idempotencyKey: the Razorpay payment_id (e.g. pay_XXXX)
 *   4. walletCredit() atomically credits the paidVF bucket inside a
 *      DB transaction, guarded by idempotency (ON CONFLICT DO NOTHING)
 *      so the same payment_id never double-credits.
 * ═══════════════════════════════════════════════════════════════════════
 */

import type { Client } from "@libsql/client/web";
import { currentIso, asPositiveNumber, asString, normalizeOpToken, readAccountEntitlements } from "../../../../app/routes/helpers/billingHelpers";

// ── Types ────────────────────────────────────────────────────────────

export type WalletBucket = "paidVF" | "freeVF" | "vcPaid" | "vcSpendable";
export type WalletOperationKind = "credit" | "debit" | "conversion";

export interface WalletCreditInput {
  uid: string;
  bucket: WalletBucket;
  amount: number;
  reason: string;
  metadata?: Record<string, unknown>;
  idempotencyKey?: string;
}

export interface WalletDebitInput {
  uid: string;
  bucket: WalletBucket;
  amount: number;
  reason: string;
  metadata?: Record<string, unknown>;
}

export interface WalletConversionInput {
  uid: string;
  fromBucket: WalletBucket;
  toBucket: WalletBucket;
  fromAmount: number;
  toAmount: number;
  rate: number;
  metadata?: Record<string, unknown>;
}

// ── Wallet Operations ────────────────────────────────────────────────

/**
 * Credit a wallet bucket.
 * Uses `json_set` to atomically add `amount` to the specified bucket.
 * Wrapped in a transaction with rollback on failure.
 */
export async function walletCredit(
  db: Client,
  input: WalletCreditInput,
): Promise<{ ok: boolean; newBalance: number }> {
  const { uid, bucket, amount, reason, idempotencyKey } = input;
  const now = currentIso();

  if (amount <= 0) {
    throw new Error(`Credit amount must be positive (got ${amount}).`);
  }

  try {
    await db.execute("BEGIN IMMEDIATE");

    // Check idempotency
    if (idempotencyKey) {
      const existing = await db.execute({
        sql: "SELECT transaction_id FROM billing_wallet_transactions WHERE transaction_id = ? LIMIT 1",
        args: [idempotencyKey],
      });
      if (existing.rows.length > 0) {
        await db.execute("ROLLBACK");
        return { ok: true, newBalance: 0 }; // Already processed
      }
    }

    // Atomic credit
    const result = await db.execute({
      sql: `UPDATE account_entitlements SET
        payload_json = json_set(
          COALESCE(payload_json, '{}'),
          '$.${bucket}',
          CAST(COALESCE(json_extract(payload_json, '$.${bucket}'), 0) AS REAL) + ?
        ),
        updated_at = ?
      WHERE uid = ?`,
      args: [amount, now, uid],
    });

    if (result.rowsAffected === 0) {
      await db.execute("ROLLBACK");
      throw new Error(`Account entitlements not found for uid: ${uid}`);
    }

    // Read new balance
    const updated = await db.execute({
      sql: `SELECT CAST(COALESCE(json_extract(payload_json, '$.${bucket}'), 0) AS REAL) AS balance FROM account_entitlements WHERE uid = ?`,
      args: [uid],
    });
    const newBalance = Number((updated.rows[0] as { balance?: number })?.balance || 0);

    // Log transaction
    const txId = idempotencyKey || `${reason}_${normalizeOpToken(uid)}_${Date.now()}`;
    await db.execute({
      sql: `INSERT INTO billing_wallet_transactions (transaction_id, uid, payload_json, created_at)
      VALUES (?, ?, ?, ?) ON CONFLICT(transaction_id) DO NOTHING`,
      args: [
        txId,
        uid,
        JSON.stringify({
          uid,
          kind: "credit",
          bucket,
          amount,
          reason: reason || "wallet_credit",
          metadata: { ...input.metadata },
          createdAt: now,
        }),
        now,
      ],
    });

    await db.execute("COMMIT");
    return { ok: true, newBalance };
  } catch (err) {
    await db.execute("ROLLBACK");
    throw err;
  }
}

/**
 * Debit a wallet bucket.
 * Checks sufficient balance BEFORE deducting (atomic WITH check).
 * Wrapped in a transaction with rollback on failure.
 */
export async function walletDebit(
  db: Client,
  input: WalletDebitInput,
): Promise<{ ok: boolean; newBalance: number }> {
  const { uid, bucket, amount, reason } = input;
  const now = currentIso();

  if (amount <= 0) {
    throw new Error(`Debit amount must be positive (got ${amount}).`);
  }

  // ── Pack VC expiry enforcement ──
  // For VC spendable bucket, check if pack VC credits have expired
  if (bucket === 'vcSpendable') {
    const current = await readAccountEntitlements(db, uid);
    const packVcExpiresAt = asString(current?.packVcExpiresAt);
    const vcBalance = asPositiveNumber(current?.vcSpendableBalance);
    if (packVcExpiresAt && vcBalance > 0 && now > packVcExpiresAt) {
      // Expired: zero the balance and throw
      await db.execute({
        sql: `UPDATE account_entitlements SET
          payload_json = json_set(
            json_set(
              COALESCE(payload_json, '{}'),
              '$.vcSpendableBalance', 0
            ),
            '$.packVcExpiresAt', ''
          ),
          updated_at = ?
        WHERE uid = ?`,
        args: [now, uid],
      });
      throw new Error(`Voice clone credits have expired (expired at ${packVcExpiresAt}). Please purchase a new pack.`);
    }
  }

  try {
    await db.execute("BEGIN IMMEDIATE");

    // Atomic debit with balance check in the WHERE clause
    const result = await db.execute({
      sql: `UPDATE account_entitlements SET
        payload_json = json_set(
          COALESCE(payload_json, '{}'),
          '$.${bucket}',
          CAST(COALESCE(json_extract(payload_json, '$.${bucket}'), 0) AS REAL) - ?
        ),
        updated_at = ?
      WHERE uid = ?
        AND CAST(COALESCE(json_extract(payload_json, '$.${bucket}'), 0) AS REAL) >= ?`,
      args: [amount, now, uid, amount],
    });

    if (result.rowsAffected === 0) {
      await db.execute("ROLLBACK");
      throw new Error(`Insufficient ${bucket} balance for uid: ${uid} (need ${amount}).`);
    }

    // Read new balance
    const updated = await db.execute({
      sql: `SELECT CAST(COALESCE(json_extract(payload_json, '$.${bucket}'), 0) AS REAL) AS balance FROM account_entitlements WHERE uid = ?`,
      args: [uid],
    });
    const newBalance = Number((updated.rows[0] as { balance?: number })?.balance || 0);

    // Log transaction
    await db.execute({
      sql: `INSERT INTO billing_wallet_transactions (transaction_id, uid, payload_json, created_at)
      VALUES (?, ?, ?, ?) ON CONFLICT(transaction_id) DO NOTHING`,
      args: [
        `debit_${normalizeOpToken(uid)}_${Date.now()}`,
        uid,
        JSON.stringify({
          uid,
          kind: "debit",
          bucket,
          amount,
          reason: reason || "wallet_debit",
          metadata: { ...input.metadata },
          createdAt: now,
        }),
        now,
      ],
    });

    await db.execute("COMMIT");
    return { ok: true, newBalance };
  } catch (err) {
    await db.execute("ROLLBACK");
    throw err;
  }
}

/**
 * Convert between wallet buckets (e.g., VF → VC).
 * Atomically debits `fromAmount` from `fromBucket` and credits `toAmount` to `toBucket`.
 */
export async function walletConvert(
  db: Client,
  input: WalletConversionInput,
): Promise<{ ok: boolean; fromNewBalance: number; toNewBalance: number }> {
  const { uid, fromBucket, toBucket, fromAmount, toAmount, rate } = input;
  const now = currentIso();

  if (fromAmount <= 0 || toAmount <= 0) {
    throw new Error(`Conversion amounts must be positive (from: ${fromAmount}, to: ${toAmount}).`);
  }

  try {
    await db.execute("BEGIN IMMEDIATE");

    // Debit from source with balance check
    const debitResult = await db.execute({
      sql: `UPDATE account_entitlements SET
        payload_json = json_set(
          json_set(
            COALESCE(payload_json, '{}'),
            '$.${fromBucket}',
            CAST(COALESCE(json_extract(payload_json, '$.${fromBucket}'), 0) AS REAL) - ?
          ),
          '$.${toBucket}',
          CAST(COALESCE(json_extract(payload_json, '$.${toBucket}'), 0) AS REAL) + ?
        ),
        updated_at = ?
      WHERE uid = ?
        AND CAST(COALESCE(json_extract(payload_json, '$.${fromBucket}'), 0) AS REAL) >= ?`,
      args: [fromAmount, toAmount, now, uid, fromAmount],
    });

    if (debitResult.rowsAffected === 0) {
      await db.execute("ROLLBACK");
      throw new Error(`Insufficient ${fromBucket} balance for conversion (need ${fromAmount}).`);
    }

    // Read new balances
    const updated = await db.execute({
      sql: `SELECT
        CAST(COALESCE(json_extract(payload_json, '$.${fromBucket}'), 0) AS REAL) AS fromBalance,
        CAST(COALESCE(json_extract(payload_json, '$.${toBucket}'), 0) AS REAL) AS toBalance
      FROM account_entitlements WHERE uid = ?`,
      args: [uid],
    });
    const row = updated.rows[0] as { fromBalance?: number; toBalance?: number } | undefined;
    const fromNewBalance = Number(row?.fromBalance || 0);
    const toNewBalance = Number(row?.toBalance || 0);

    // Log conversion transaction
    await db.execute({
      sql: `INSERT INTO billing_wallet_transactions (transaction_id, uid, payload_json, created_at)
      VALUES (?, ?, ?, ?) ON CONFLICT(transaction_id) DO NOTHING`,
      args: [
        `convert_${normalizeOpToken(uid)}_${Date.now()}`,
        uid,
        JSON.stringify({
          uid,
          kind: "conversion",
          bucket: toBucket,
          amount: toAmount,
          reason: "wallet_conversion",
          metadata: { fromBucket, toBucket, fromAmount, toAmount, rate, ...input.metadata },
          createdAt: now,
        }),
        now,
      ],
    });

    await db.execute("COMMIT");
    return { ok: true, fromNewBalance, toNewBalance };
  } catch (err) {
    await db.execute("ROLLBACK");
    throw err;
  }
}
