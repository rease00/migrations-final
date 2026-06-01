/**
 * Signup Bonus — Credit 1,000 VF to new users on first login.
 * Idempotent: checks transaction history before crediting.
 */

import { db } from '../server/db/drizzleClient';
import { users as userProfiles, transactions } from '../server/db/schema';
import { eq, and, sql } from 'drizzle-orm';

const SIGNUP_BONUS_VF = 1000;

export async function creditSignupBonus(uid: string): Promise<{ credited: boolean; amount: number }> {
  try {
    // 1. Check if the user has already received the signup bonus
    const existing = await db.select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, uid),
          eq(transactions.type, 'signup_bonus')
        )
      )
      .limit(1)
      .get();

    if (existing) {
      return { credited: false, amount: 0 };
    }

    const now = new Date();

    // 2. Perform credit operation in a single atomic transaction
    return await db.transaction(async (tx) => {
      // Get current profile
      const profile = await tx.select({ vffBalance: userProfiles.vffBalance })
        .from(userProfiles)
        .where(eq(userProfiles.uid, uid))
        .get();

      if (!profile) {
        throw new Error(`User profile not found for uid: ${uid}`);
      }

      // Update balance
      await tx.update(userProfiles)
        .set({
          vffBalance: sql`${userProfiles.vffBalance} + ${SIGNUP_BONUS_VF}`,
          updatedAt: now,
        })
        .where(eq(userProfiles.uid, uid))
        .run();

      // Record transaction
      const txId = `signup_bonus_${uid}_${Date.now()}`;
      await tx.insert(transactions).values({
        id: txId,
        userId: uid,
        type: 'signup_bonus',
        amount: SIGNUP_BONUS_VF,
        tokenType: 'VF',
        status: 'completed',
        timestamp: now.toISOString(),
        metadata: JSON.stringify({ reason: 'New user signup bonus' }),
        createdAt: now,
      }).run();

      return { credited: true, amount: SIGNUP_BONUS_VF };
    });
  } catch (error) {
    console.error(`[creditSignupBonus] Failed to credit signup bonus for ${uid}:`, error);
    return { credited: false, amount: 0 };
  }
}
