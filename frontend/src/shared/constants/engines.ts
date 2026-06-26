/**
 * Canonical engine order constant.
 *
 * Single source of truth for the display order of TTS engines.
 * Previously duplicated 4 times across the codebase — all usages should
 * import from here.
 */

import type { ActiveTtsEngineKey } from '@/types';

/** All engine IDs in display order (Vector → Prime → Prime V2). */
export const ENGINE_ORDER: ActiveTtsEngineKey[] = ['VECTOR', 'PRIME', 'PRIME_V2'];
