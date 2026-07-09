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

export type ManagedTtsEngine = 'VECTOR' | 'PRIME' | 'NOVA';

// ── Constants ────────────────────────────────────────────────────────────

/** All engine IDs in display order. */
export const ALL_ENGINE_IDS: readonly ManagedTtsEngine[] = ['VECTOR', 'PRIME', 'NOVA'] as const;

/** Human-readable display names — used by both server and client UI. */
export const ENGINE_DISPLAY_NAMES: Record<ManagedTtsEngine, string> = {
  VECTOR: 'Vector',
  PRIME: 'Prime',
  NOVA: 'NOVA',
} as const;

// ── Normalization ────────────────────────────────────────────────────────

export const normalizeManagedTtsEngine = (value: unknown): ManagedTtsEngine => {
  const token = String(value || '').trim().toUpperCase();
  if (token === 'NOVA') return 'NOVA';
  return token === 'PRIME' ? 'PRIME' : 'VECTOR';
};
