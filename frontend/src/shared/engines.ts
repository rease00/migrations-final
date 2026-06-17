/**
 * Shared engine type definitions and constants.
 *
 * Extracted from `@/server/tts/runtimePolicy` so that client-safe code
 * (engine display names, auto-select logic, plan configs) can import
 * these without pulling the entire server-side engine config into the
 * client bundle.
 *
 * SERVER-ONLY code (e.g. runtime orchestration, Vertex AI wiring) should
 * continue importing from `@/server/tts/runtimePolicy` which re-exports
 * these types and adds server-only data.
 */

// ── Types ────────────────────────────────────────────────────────────────

export type ManagedTtsEngine = 'VECTOR' | 'PRIME' | 'PRIME_V2';

// ── Constants ────────────────────────────────────────────────────────────

/** All engine IDs in display order. */
export const ALL_ENGINE_IDS: readonly ManagedTtsEngine[] = ['VECTOR', 'PRIME', 'PRIME_V2'] as const;

/** Human-readable display names — used by both server and client UI. */
export const ENGINE_DISPLAY_NAMES: Record<ManagedTtsEngine, string> = {
  VECTOR: 'Vector',
  PRIME: 'Prime',
  PRIME_V2: 'Prime V2',
} as const;

// ── Normalization ────────────────────────────────────────────────────────

export const normalizeManagedTtsEngine = (value: unknown): ManagedTtsEngine => {
  const token = String(value || '').trim().toUpperCase();
  if (token === 'PRIME_V2') return 'PRIME_V2';
  return token === 'PRIME' ? 'PRIME' : 'VECTOR';
};
