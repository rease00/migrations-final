/**
 * Canonical plan key normalization utility.
 *
 * Single source of truth for normalizing any plan-key string to a
 * canonical key. Previously duplicated 3 times across the codebase —
 * all usages should import from here.
 *
 * Handles case-insensitive input, whitespace trimming, and alias mapping
 * (e.g. 'plus', 'pro-plus' → 'creator_pro'). Falls back to 'free' for
 * unrecognized values.
 */

/**
 * Normalize any plan-key string to a canonical key.
 * Returns 'free' for any unrecognized value.
 *
 * @param value - Raw plan key (string, null, undefined, etc.)
 * @returns Canonical plan key — defaults to 'free' for unrecognized input
 */
export function normalizePlanKey(value: unknown): 'free' | 'starter' | 'creator' | 'pro' | 'creator_pro' | 'business' {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === 'free' || raw === 'starter' || raw === 'creator' || raw === 'pro' || raw === 'creator_pro' || raw === 'business') {
    return raw as 'free' | 'starter' | 'creator' | 'pro' | 'creator_pro' | 'business';
  }
  if (raw === 'plus' || raw === 'pro-plus' || raw === 'pro_plus' || raw === 'scale') return 'creator_pro';
  return 'free';
}
