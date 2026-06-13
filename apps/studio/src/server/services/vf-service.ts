import { eq } from 'drizzle-orm'
import { accountEntitlements as baseAccountEntitlements } from '../db/schema'
import type { DrizzleDb } from '../db/drizzleClient'
import { ENGINE_VF_RATES, SUBSCRIPTION_PLANS, normalizePlanKey } from '../../../../../packages/shared/plans'

const accountEntitlements = baseAccountEntitlements as any;

const asNumber = (v: unknown, f = 0): number => { const n = Number(v); return Number.isFinite(n) ? n : f }
const asPositiveNumber = (v: unknown, f = 0): number => Math.max(0, asNumber(v, f))
const asPositiveInt = (v: unknown, f = 0): number => Math.max(0, Math.floor(asNumber(v, f)))
const currentIso = (): string => new Date().toISOString()

export async function readAccountEntitlements(db: DrizzleDb, uid: string): Promise<Record<string, any>> {
  const row = await db.select({ payloadJson: accountEntitlements.payloadJson })
    .from(accountEntitlements)
    .where(eq(accountEntitlements.uid, uid))
    .get()
  if (!row?.payloadJson) return {}
  try { return JSON.parse(row.payloadJson) as Record<string, any> } catch { return {} }
}

export async function writeAccountEntitlements(
  db: DrizzleDb, uid: string, payload: Record<string, any>, ts?: string
): Promise<void> {
  const now = ts || currentIso()
  await db.insert(accountEntitlements).values({
    uid,
    payloadJson: JSON.stringify(payload),
    updatedAt: now,
  }).onConflictDoUpdate({
    target: accountEntitlements.uid,
    set: {
      payloadJson: JSON.stringify(payload),
      updatedAt: now,
    },
  }).run()
}

export async function deductVfFromBalance(
  db: DrizzleDb, uid: string, charCount: number, engine: string
): Promise<{ success: boolean; vfCost: number; remainingVf: number; source: 'plan' | 'paid' | 'split' | 'free_exception' }> {
  const rate = ENGINE_VF_RATES[engine as keyof typeof ENGINE_VF_RATES] ?? 1
  const vfCost = Math.ceil(charCount * rate)

  const entitlements = await readAccountEntitlements(db, uid)
  
  // Resolve plan
  const planName = entitlements.plan || 'Free'
  const planKey = normalizePlanKey(planName)
  const planCfg = (SUBSCRIPTION_PLANS[planKey] || SUBSCRIPTION_PLANS.free) as any;

  // Business Rule: VECTOR engine on Free plan does not consume or check VF balance
  if (planKey === 'free' && engine === 'VECTOR') {
    const currentPaidVf = asPositiveNumber(entitlements.paidVfBalance)
    return { success: true, vfCost: 0, remainingVf: currentPaidVf, source: 'free_exception' }
  }

  const monthlyVfLimit = asPositiveInt(entitlements.monthlyVfLimit, planCfg.monthlyVfLimit)

  // Calendar month boundary check & reset
  const now = new Date()
  const currentMonthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
  const savedMonthKey = entitlements.periodKey || currentMonthKey

  let monthlyVfUsed = asPositiveNumber(entitlements.monthlyVfUsed || 0)
  if (savedMonthKey !== currentMonthKey) {
    monthlyVfUsed = 0 // Reset monthly usage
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

  return {
    success: true,
    vfCost,
    remainingVf: (monthlyVfLimit - nextMonthlyVfUsed) + nextPaidVf,
    source
  }
}
