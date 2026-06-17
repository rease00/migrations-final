import { type ManagedTtsEngine, normalizeManagedTtsEngine, ENGINE_DISPLAY_NAMES } from '@/shared/engines';
import type { GenerationSettings } from '@/types';

type ActiveTtsEngineKey = ManagedTtsEngine;

const normalizeActiveEngine = (engine: GenerationSettings['engine']): ActiveTtsEngineKey =>
  normalizeManagedTtsEngine(engine);

// Re-export for backward compatibility — client-safe, no server data.
export { ENGINE_DISPLAY_NAMES };

export const ENGINE_COMPACT_LABELS: Record<ActiveTtsEngineKey, string> = {
  VECTOR: 'Vector',
  PRIME: 'Prime',
  PRIME_V2: 'Prime V2',
};

export const ENGINE_RUNTIME_SUBLABELS: Record<ActiveTtsEngineKey, string> = {
  VECTOR: 'Vector voice engine',
  PRIME: 'Prime voice engine',
  PRIME_V2: 'Prime V2 next-gen voice engine',
};

const TTS_ENGINE_TEXT_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bvector runtime\b/gi, 'Vector Runtime'],
  [/\bprime runtime\b/gi, 'Prime Runtime'],
  [/\bvector\b/gi, 'Vector'],
  [/\bprime\b/gi, 'Prime'],
];

export const getEngineDisplayName = (engine: GenerationSettings['engine']): string =>
  ENGINE_DISPLAY_NAMES[normalizeActiveEngine(engine)] || 'Vector';

export const getEngineCompactLabel = (engine: GenerationSettings['engine']): string =>
  ENGINE_COMPACT_LABELS[normalizeActiveEngine(engine)] || getEngineDisplayName(engine);

export const getEngineRuntimeLabel = (engine: GenerationSettings['engine']): string =>
  `${getEngineDisplayName(engine)} Runtime`;

export const getEngineRuntimeSubLabel = (engine: GenerationSettings['engine']): string =>
  ENGINE_RUNTIME_SUBLABELS[normalizeActiveEngine(engine)] || 'Voice engine';

export const sanitizeTtsEngineText = (input: string): string => {
  let value = String(input || '');
  for (const [pattern, replacement] of TTS_ENGINE_TEXT_REPLACEMENTS) {
    value = value.replace(pattern, replacement);
  }
  return value;
};
