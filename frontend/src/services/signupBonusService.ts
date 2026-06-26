import { getTursoClient } from '@/shared/db/client';
import { safeJsonParse } from '@/shared/utils/safeJson';
import { createLogger } from '@/server/observability/logger';
import { SIGNUP_BONUS_VF } from '@/shared/plans';

const log = createLogger('signup.bonus');

// Re-export so consumers can reference it from a single source.
export { SIGNUP_BONUS_VF };

/** Inlined helpers — avoids importing server-only module (vf-service.ts). */
async function readAccountEntitlements(
  db: Awaited<ReturnType<typeof getTursoClient>>,
  uid: string,
): Promise<Record<string, unknown>> {
  const result = await db.execute({
    sql: 'SELECT payload_json FROM account_entitlements WHERE uid = ? LIMIT 1',
    args: [uid],
  });
  const row = result.rows[0] as { payload_json?: string } | undefined;
  if (!row?.payload_json) return {};
  return safeJsonParse(row.payload_json, {});
}

async function writeAccountEntitlements(
  db: Awaited<ReturnType<typeof getTursoClient>>,
  uid: string,
  payload: Record<string, unknown>,
  ts?: string,
): Promise<void> {
  const now = ts ?? new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO account_entitlements (uid, payload_json, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(uid) DO UPDATE SET payload_json = ?, updated_at = ?`,
    args: [uid, JSON.stringify(payload), now, JSON.stringify(payload), now],
  });
}

export async function creditSignupBonus(uid: string): Promise<{ credited: boolean; amount: number }> {
  try {
    const db = getTursoClient();

    // Use IMMEDIATE transaction to prevent double-credit race conditions.
    // Two concurrent signup requests could both pass the existence check
    // and both credit the bonus. The transaction serializes writes so only
    // one request proceeds while the other sees the committed transaction.
    await db.execute('BEGIN IMMEDIATE');
    try {
      // Re-check inside the transaction — this sees committed state
      // after any concurrent writer finishes.
      const existingResult = await db.execute({
        sql: 'SELECT id FROM transactions WHERE user_id = ? AND type = ? LIMIT 1',
        args: [uid, 'signup_bonus']
      });

      if (existingResult.rows[0]) {
        await db.execute('COMMIT');
        return { credited: false, amount: 0 };
      }

      const now = new Date();

      // Credit paidVfBalance in account_entitlements (the balance that vf-service.ts actually reads)
      const currentEntitlements = await readAccountEntitlements(db, uid);
      const currentPaidVf = Math.max(0, Number(currentEntitlements.paidVfBalance || 0));
      await writeAccountEntitlements(db, uid, {
        ...currentEntitlements,
        uid,
        paidVfBalance: currentPaidVf + SIGNUP_BONUS_VF,
        updatedAt: now.toISOString(),
      }, now.toISOString());

      const txId = `signup_bonus_${uid}_${Date.now()}`;
      await db.execute({
        sql: 'INSERT INTO transactions (id, user_id, type, amount, status, timestamp, metadata, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        args: [txId, uid, 'signup_bonus', SIGNUP_BONUS_VF, 'completed', now.toISOString(), JSON.stringify({ reason: 'New user signup bonus' }), now.getTime()]
      });

      await db.execute('COMMIT');
      return { credited: true, amount: SIGNUP_BONUS_VF };
    } catch (e) {
      await db.execute('ROLLBACK');
      throw e;
    }
  } catch (error) {
    log.error('signup_bonus_failed', {
      uid,
      error: (error as Error).message,
    });
    return { credited: false, amount: 0 };
  }
}
