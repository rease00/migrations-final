import type { GenerationSettings, StudioQueueItem, StudioQueueState } from '@/types';
import { buildSentenceAlignedCharWindows } from '@services/ttsLongTextService';

const CANONICAL_ENGINE_TOKENS = new Set<GenerationSettings['engine']>(['VECTOR', 'PRIME', 'NOVA']);

const normalizeQueueEngineTokenKey = (
  value: unknown,
): string => (
  String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
);

const resolveQueueEngineToken = (value: unknown): string => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const canonical = normalizeQueueEngineTokenKey(raw);
  return CANONICAL_ENGINE_TOKENS.has(canonical as GenerationSettings['engine'])
    ? canonical
    : raw;
};

const normalizeQueueEngineToken = (
  value: unknown,
  fallback: GenerationSettings['engine'] = 'PRIME'
): GenerationSettings['engine'] => {
  const token = resolveQueueEngineToken(value);
  if (token === 'VECTOR' || token === 'PRIME' || token === 'NOVA') return token;
  return fallback;
};

export const canUseStudioQueue = (text: string, maxCharsPerGeneration: number): boolean => (
  String(text || '').trim().length > Math.max(1, Number(maxCharsPerGeneration) || 1)
);

export const hashStudioQueueSource = (text: string): string => {
  const safe = String(text || '');
  let hash = 0;
  for (let index = 0; index < safe.length; index += 1) {
    hash = ((hash << 5) - hash) + safe.charCodeAt(index);
    hash |= 0;
  }
  return `studio_${Math.abs(hash)}`;
};

export const computeStudioQueueMasterOrder = (items: StudioQueueItem[]): string => {
  const visible = [...items]
    .sort((left, right) => left.order - right.order)
    .map((item) => String(item.label || '').replace(/^Part\s+/i, '').trim())
    .filter(Boolean);
  return visible.join('+');
};

export const buildStudioQueueItems = (
  text: string,
  maxCharsPerGeneration: number,
  settings: GenerationSettings,
  queueLimit: number = 0
): StudioQueueItem[] => {
  const engine = resolveQueueEngineToken(settings.engine);
  const normalizedSettings = {
    ...settings,
    engine: (engine || 'PRIME') as GenerationSettings['engine'],
  } as GenerationSettings;
  // 500 char headroom so chunks stay safely under the plan's hard cap
  const effectiveMax = Math.max(500, Number(maxCharsPerGeneration) || 500) - 500;
  let chunks = buildSentenceAlignedCharWindows(text, effectiveMax);

  // Cap chunks to queueLimit by merging trailing chunks
  if (queueLimit > 0 && chunks.length > queueLimit) {
    const safeCap = Math.max(1, Number(maxCharsPerGeneration) || 1);
    const keep = chunks.slice(0, queueLimit);
    const excess = chunks.slice(queueLimit);
    const mergedText = excess.map((c: { text: string }) => c.text).join(' ');
    // Merge excess into the last kept chunk if it fits
    const lastIdx = keep.length - 1;
    const lastChunk = keep[lastIdx];
    if (lastChunk) {
      const candidate = lastChunk.text + ' ' + mergedText;
      if (candidate.length <= safeCap) {
        keep[lastIdx] = { ...lastChunk, text: candidate, charCount: candidate.length, wordCount: candidate.split(/\s+/).length };
      } else {
        // Distribute overflow text across remaining chunks
        let overflow = mergedText;
        let chunkIdx = lastIdx;
        while (overflow.length > 0 && chunkIdx >= 0) {
          const cur = keep[chunkIdx];
          if (cur && cur.text) {
            const room = safeCap - cur.text.length - 1;
            if (room > 0) {
              const take = Math.min(room, overflow.length);
              const newText = cur.text + ' ' + overflow.slice(0, take);
              keep[chunkIdx] = { ...cur, text: newText, charCount: newText.length, wordCount: newText.split(/\s+/).length };
              overflow = overflow.slice(take);
            }
          }
          chunkIdx--;
        }
        if (overflow.length > 0 && keep.length > 0) {
          // Best-effort: append remaining overflow to first chunk
          const firstChunk = keep[0];
          if (firstChunk) {
            const merged = firstChunk.text + ' ' + overflow;
            const capped = merged.length > safeCap ? merged.slice(0, safeCap) : merged;
            keep[0] = { ...firstChunk, text: capped, charCount: capped.length, wordCount: capped.split(/\s+/).length };
          }
        }
      }
    }
    chunks = keep;
  }

  return chunks.map((chunk: any, index: number) => ({
    id: crypto.randomUUID(),
    order: index,
    label: `Part ${index + 1}`,
    status: 'queued',
    sourceText: chunk.text,
    charCount: chunk.charCount,
    audioCacheKey: '',
    settingsSnapshot: JSON.parse(JSON.stringify(normalizedSettings)) as GenerationSettings,
    createdAt: Date.now(),
  }));
};

export const createStudioQueueState = (
  text: string,
  maxCharsPerGeneration: number,
  settings: GenerationSettings,
  queueModeEnabled: boolean,
  queueMode: 'sequential' | 'batch' = 'sequential',
  batchParallelLimit: number = 3,
  queueLimit: number = 0
): StudioQueueState => {
  const items = buildStudioQueueItems(text, maxCharsPerGeneration, settings, queueLimit);
  return {
    items,
    activeItemId: items[0]?.id,
    masterOrder: computeStudioQueueMasterOrder(items),
    masterStatus: 'idle',
    queueModeEnabled,
    queueMode,
    batchParallelLimit,
    sourceHash: hashStudioQueueSource(text),
  };
};

export const getNextQueuedStudioQueueItem = (state: StudioQueueState | null | undefined): StudioQueueItem | null => {
  if (!state) return null;
  const next = [...state.items]
    .sort((left, right) => left.order - right.order)
    .find((item) => item.status === 'queued');
  return next || null;
};

export const normalizeStoredStudioQueueState = (value: unknown): StudioQueueState | null => {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<StudioQueueState>;
  if (!Array.isArray(candidate.items)) return null;
  const items = candidate.items
    .filter((item): item is StudioQueueItem => Boolean(item && typeof item === 'object' && item.id))
    .map((item, index) => ({
      ...item,
      order: Number.isFinite(item.order) ? Number(item.order) : index,
      label: String(item.label || `Part ${index + 1}`),
      status: item.status || 'queued',
      sourceText: String(item.sourceText || ''),
      charCount: Number.isFinite(item.charCount) ? Number(item.charCount) : String(item.sourceText || '').length,
      requestId: typeof item.requestId === 'string' ? (String(item.requestId).trim() || undefined) : undefined,
      audioCacheKey: typeof item.audioCacheKey === 'string' ? item.audioCacheKey : '',
      settingsSnapshot: (() => {
        const base = (item.settingsSnapshot || {
          voiceId: '',
          speed: 1,
          pitch: 'Medium',
          language: 'Auto',
          engine: 'PRIME',
          helperProvider: 'GEMINI',
        }) as GenerationSettings;
        return {
          ...base,
          engine: normalizeQueueEngineToken(base.engine, 'PRIME'),
        } as GenerationSettings;
      })(),
      createdAt: Number.isFinite(item.createdAt) ? Number(item.createdAt) : Date.now(),
      completedAt: Number.isFinite(item.completedAt) ? Number(item.completedAt) : undefined,
    }));
  const normalized: StudioQueueState = {
    items,
    activeItemId: typeof candidate.activeItemId === 'string' ? candidate.activeItemId : items[0]?.id,
    masterOrder: typeof candidate.masterOrder === 'string'
      ? candidate.masterOrder
      : computeStudioQueueMasterOrder(items),
    masterStatus: candidate.masterStatus === 'building' || candidate.masterStatus === 'ready'
      ? candidate.masterStatus
      : 'idle',
    queueModeEnabled: candidate.queueModeEnabled !== false,
    queueMode: candidate.queueMode === 'batch' ? 'batch' : 'sequential',
    batchParallelLimit: typeof candidate.batchParallelLimit === 'number' ? candidate.batchParallelLimit : 3,
    sourceHash: String(candidate.sourceHash || ''),
  };
  return normalized;
};
