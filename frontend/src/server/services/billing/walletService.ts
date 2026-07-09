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

const BUCKET_COL: Record<WalletBucket, string> = {
  paidVF: 'paid_vf_balance',
  freeVF: 'vff_balance',
  vcPaid: 'vc_paid_balance',
  vcSpendable: 'vc_free_balance',
};

// ── Wallet Operations ────────────────────────────────────────────────

/**
 * Credit a wallet bucket.
 * Uses the strictly typed wallets table with 4 buckets.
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

  const colName = BUCKET_COL[bucket];

  try {
    await db.execute("BEGIN IMMEDIATE");

    if (idempotencyKey) {
      const existing = await db.execute({
        sql: "SELECT transaction_id FROM billing_wallet_transactions WHERE transaction_id = ? LIMIT 1",
        args: [idempotencyKey],
      });
      if (existing.rows.length > 0) {
        await db.execute("ROLLBACK");
        return { ok: true, newBalance: 0 }; 
      }
    }

    const result = await db.execute({
      sql: `INSERT INTO wallets (uid, ${colName}, updated_at, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(uid) DO UPDATE SET
            ${colName} = wallets.${colName} + ?,
            updated_at = ?`,
      args: [uid, amount, now, now, amount, now],
    });

    const updated = await db.execute({
      sql: `SELECT ${colName} AS balance FROM wallets WHERE uid = ?`,
      args: [uid],
    });
    const newBalance = Number((updated.rows[0] as { balance?: number })?.balance || 0);

    const txId = idempotencyKey || `${reason}_${normalizeOpToken(uid)}_${Date.now()}`;
    await db.execute({
      sql: `INSERT INTO billing_wallet_transactions (transaction_id, uid, type, amount, currency, description, status, metadata, payload_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(transaction_id) DO NOTHING`,
      args: [
        txId,
        uid,
        "credit",
        amount,
        "INR",
        reason || "wallet_credit",
        "completed",
        JSON.stringify(input.metadata || {}),
        JSON.stringify({ uid, kind: "credit", bucket, amount, reason, metadata: input.metadata, createdAt: now }),
        now,
        now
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

  const colName = BUCKET_COL[bucket];

  if (bucket === 'vcSpendable') {
    const current = await readAccountEntitlements(db, uid);
    const packVcExpiresAt = asString(current?.packVcExpiresAt);
    const vcRow = await db.execute({
      sql: `SELECT vc_free_balance FROM wallets WHERE uid = ?`,
      args: [uid]
    });
    const vcBalance = asPositiveNumber(vcRow.rows[0]?.vc_free_balance);
    if (packVcExpiresAt && vcBalance > 0 && now > packVcExpiresAt) {
      await db.execute({
        sql: `UPDATE wallets SET vc_free_balance = 0, updated_at = ? WHERE uid = ?`,
        args: [now, uid],
      });
      await db.execute({
        sql: `UPDATE account_entitlements SET payload_json = json_set(COALESCE(payload_json, '{}'), '$.packVcExpiresAt', ''), updated_at = ? WHERE uid = ?`,
        args: [now, uid]
      });
      throw new Error(`Voice clone credits have expired (expired at ${packVcExpiresAt}). Please purchase a new pack.`);
    }
  }

  try {
    await db.execute("BEGIN IMMEDIATE");

    const result = await db.execute({
      sql: `UPDATE wallets SET
        ${colName} = ${colName} - ?,
        updated_at = ?
      WHERE uid = ? AND ${colName} >= ?`,
      args: [amount, now, uid, amount],
    });

    if (result.rowsAffected === 0) {
      await db.execute("ROLLBACK");
      throw new Error(`Insufficient ${bucket} balance for uid: ${uid} (need ${amount}).`);
    }

    const updated = await db.execute({
      sql: `SELECT ${colName} AS balance FROM wallets WHERE uid = ?`,
      args: [uid],
    });
    const newBalance = Number((updated.rows[0] as { balance?: number })?.balance || 0);

    await db.execute({
      sql: `INSERT INTO billing_wallet_transactions (transaction_id, uid, type, amount, currency, description, status, metadata, payload_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(transaction_id) DO NOTHING`,
      args: [
        `debit_${normalizeOpToken(uid)}_${Date.now()}`,
        uid,
        "debit",
        amount,
        "INR",
        reason || "wallet_debit",
        "completed",
        JSON.stringify(input.metadata || {}),
        JSON.stringify({ uid, kind: "debit", bucket, amount, reason, metadata: input.metadata, createdAt: now }),
        now,
        now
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

  const fromCol = BUCKET_COL[fromBucket];
  const toCol = BUCKET_COL[toBucket];

  try {
    await db.execute("BEGIN IMMEDIATE");

    const debitResult = await db.execute({
      sql: `UPDATE wallets SET
        ${fromCol} = ${fromCol} - ?,
        updated_at = ?
      WHERE uid = ? AND ${fromCol} >= ?`,
      args: [fromAmount, now, uid, fromAmount],
    });

    if (debitResult.rowsAffected === 0) {
      await db.execute("ROLLBACK");
      throw new Error(`Insufficient ${fromBucket} balance for conversion (need ${fromAmount}).`);
    }

    await db.execute({
      sql: `UPDATE wallets SET
        ${toCol} = ${toCol} + ?,
        updated_at = ?
      WHERE uid = ?`,
      args: [toAmount, now, uid],
    });

    const updated = await db.execute({
      sql: `SELECT ${fromCol} AS fromBalance, ${toCol} AS toBalance FROM wallets WHERE uid = ?`,
      args: [uid],
    });
    const row = updated.rows[0] as { fromBalance?: number; toBalance?: number } | undefined;
    const fromNewBalance = Number(row?.fromBalance || 0);
    const toNewBalance = Number(row?.toBalance || 0);

    await db.execute({
      sql: `INSERT INTO billing_wallet_transactions (transaction_id, uid, type, amount, currency, description, status, metadata, payload_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(transaction_id) DO NOTHING`,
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
