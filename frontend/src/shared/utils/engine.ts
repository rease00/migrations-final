/**
 * Canonical engine normalization utility.
 *
 * Single source of truth for normalizing any engine value (string) to a
 * canonical ActiveTtsEngineKey. Previously duplicated 6 times across the
 * codebase — all usages should import from here.
 *
 * Handles case-insensitive input and whitespace trimming.
 * Falls back to 'VECTOR' for unrecognized values.
 */

import type { ActiveTtsEngineKey } from '@/types';

/**
 * Normalize any engine value to a canonical ActiveTtsEngineKey.
 *
 * @param value - Raw engine value (string, null, undefined, etc.)
 * @returns Canonical engine key — defaults to 'VECTOR' for unrecognized input
 */
export function normalizeActiveEngine(value: unknown): ActiveTtsEngineKey {
  const token = String(value ?? '').trim().toUpperCase();
  if (token === 'PRIME_V2') return 'PRIME_V2';
  return token === 'PRIME' ? 'PRIME' : 'VECTOR';
}
