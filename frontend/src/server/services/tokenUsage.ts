/**
 * Shared text character usage tracking.
 *
 * Records text input consumption into the monthly_tokens table.
 * Used by both TTS and AI generation routes to enforce monthly limits.
 */

import { getTursoClient } from '@/shared/db/client';
import { execute } from '@/shared/db/queries';

/**
 * Record text character consumption for monthly usage tracking.
 * Inserts into monthly_tokens (uid, month) and atomically increments `used`.
 *
 * @param uid       - Authenticated user ID
 * @param charCount - Number of text characters consumed
 */
export async function recordTokenUsage(uid: string, charCount: number): Promise<void> {
  if (charCount <= 0) return;
  const monthKey = new Date().toISOString().slice(0, 7);
  const db = getTursoClient();
  await execute(
    db,
    `INSERT INTO monthly_tokens (uid, month, used) VALUES (?, ?, ?)
     ON CONFLICT(uid, month) DO UPDATE SET used = used + ?`,
    [uid, monthKey, charCount, charCount],
  );
}
