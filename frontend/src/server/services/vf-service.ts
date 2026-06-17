import { getTursoClient } from '@/shared/db/client';
import type { Client } from '@libsql/client/web';
import { ENGINE_VF_RATES, SUBSCRIPTION_PLANS, normalizePlanKey } from '@/shared/plans';
import { safeJsonParse } from '@/shared/utils/safeJson';
import { createLogger } from '../observability/logger';

const log = createLogger('vf.service');

const asNumber = (v: unknown, f = 0): number => { const n = Number(v); return Number.isFinite(n) ? n : f }
const asPositiveNumber = (v: unknown, f = 0): number => Math.max(0, asNumber(v, f))
const asPositiveInt = (v: unknown, f = 0): number => Math.max(0, Math.floor(asNumber(v, f)))
const currentIso = (): string => new Date().toISOString()

export async function readAccountEntitlements(db: Client, uid: string): Promise<Record<string, any>> {
  const result = await db.execute({
    sql: 'SELECT payload_json FROM account_entitlements WHERE uid = ? LIMIT 1',
    args: [uid]
  });
  const row = result.rows[0] as { payload_json?: string } | undefined;
  if (!row?.payload_json) return {}
  return safeJsonParse(row.payload_json, {});
}

export async function writeAccountEntitlements(
  db: Client, uid: string, payload: Record<string, any>, ts?: string
): Promise<void> {
  const now = ts || currentIso()
  await db.execute({
    sql: `INSERT INTO account_entitlements (uid, payload_json, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(uid) DO UPDATE SET payload_json = ?, updated_at = ?`,
    args: [uid, JSON.stringify(payload), now, JSON.stringify(payload), now]
  })
}

export async function deductVfFromBalance(
  db: Client, uid: string, charCount: number, engine: string
): Promise<{ success: boolean; vfCost: number; remainingVf: number; source: 'plan' | 'paid' | 'split' | 'free_exception' }> {
  const rate = ENGINE_VF_RATES[engine as keyof typeof ENGINE_VF_RATES] ?? 1
  const vfCost = Math.ceil(charCount * rate)

  // Use IMMEDIATE transaction for atomic read-modify-write of the JSON blob.
  // This prevents race conditions where two concurrent requests could both
  // read the same balance and double-spend the same VF credits.
  await db.execute('BEGIN IMMEDIATE');
  try {
    // Re-read inside the transaction to get the latest committed state
    const entitlements = await readAccountEntitlements(db, uid)

    const planName = entitlements.plan || 'Free'
    const planKey = normalizePlanKey(planName)
    const planCfg = (SUBSCRIPTION_PLANS[planKey] || SUBSCRIPTION_PLANS.free) as any;

    if (planKey === 'free' && engine === 'VECTOR') {
      const currentPaidVf = asPositiveNumber(entitlements.paidVfBalance)
      await db.execute('COMMIT');
      return { success: true, vfCost: 0, remainingVf: currentPaidVf, source: 'free_exception' }
    }

    const monthlyVfLimit = asPositiveInt(entitlements.monthlyVfLimit, planCfg.monthlyVfLimit)

    const now = new Date()
    const currentMonthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
    const savedMonthKey = entitlements.periodKey || currentMonthKey

    let monthlyVfUsed = asPositiveNumber(entitlements.monthlyVfUsed || 0)
    if (savedMonthKey !== currentMonthKey) {
      monthlyVfUsed = 0
    }

    const planAllowanceRemaining = Math.max(0, monthlyVfLimit - monthlyVfUsed)
    const currentPaidVf = asPositiveNumber(entitlements.paidVfBalance)

    let nextMonthlyVfUsed = monthlyVfUsed
    let nextPaidVf = currentPaidVf
    let source: 'plan' | 'paid' | 'split' = 'plan'

    if (planAllowanceRemaining >= vfCost) {
      nextMonthlyVfUsed += vfCost
      source = 'plan'
    } else {
      const overflow = vfCost - planAllowanceRemaining
      if (currentPaidVf < overflow) {
        await db.execute('COMMIT');
        return { success: false, vfCost, remainingVf: planAllowanceRemaining + currentPaidVf, source }
      }
      nextMonthlyVfUsed = monthlyVfLimit
      nextPaidVf -= overflow
      source = planAllowanceRemaining > 0 ? 'split' : 'paid'
    }

    const nowIso = now.toISOString()
    await writeAccountEntitlements(db, uid, {
      ...entitlements,
      uid,
      monthlyVfUsed: nextMonthlyVfUsed,
      paidVfBalance: nextPaidVf,
      periodKey: currentMonthKey,
      updatedAt: nowIso
    }, nowIso)

    await db.execute('COMMIT');

    return {
      success: true,
      vfCost,
      remainingVf: (monthlyVfLimit - nextMonthlyVfUsed) + nextPaidVf,
      source
    }
  } catch (e) {
    await db.execute('ROLLBACK');
    throw e;
  }
}
