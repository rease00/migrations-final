import { GenerationSettings, StudioQueueItem, StudioQueueState } from '@/types';
import { sanitizeUiText } from '@/shared/ui/terminology';
import { GENERATION_STALL_TIMEOUT_MS, SIMULATED_GENERATION_TICK_MS } from './studioTypes';
import { computeStudioQueueMasterOrder } from '@/features/studio/model/queue';

export const clearGenerationWatchdog = (
  generationWatchdogTimerRef: { current: number | null }
) => {
  if (generationWatchdogTimerRef.current) {
    window.clearTimeout(generationWatchdogTimerRef.current);
    generationWatchdogTimerRef.current = null;
  }
};

export const abortGenerationStall = (
  generationAbortController: { current: AbortController | null },
  clearGenerationWatchdogFn: () => void,
  syncActiveGatewayIdsFn: (requestId: string, jobId?: string) => void,
  setLiveAudioChunksFn: (chunks: []) => void,
  progressTimerRef: { current: ReturnType<typeof setInterval> | null },
  setProcessingStageFn: (stage: string) => void
) => {
  if (!generationAbortController.current) return;
  clearGenerationWatchdogFn();
  generationAbortController.current.abort();
  generationAbortController.current = null;
  syncActiveGatewayIdsFn('', '');
  setLiveAudioChunksFn([]);
  if (progressTimerRef.current) {
    clearInterval(progressTimerRef.current);
    progressTimerRef.current = null;
  }
  setProcessingStageFn(sanitizeUiText('Generation timed out while waiting for runtime response.'));
};

export const markGenerationActivity = (
  generationActivityAtRef: { current: number },
  generationAbortController: { current: AbortController | null },
  clearGenerationWatchdogFn: () => void,
  generationWatchdogTimerRef: { current: number | null },
  abortGenerationStallFn: () => void
) => {
  generationActivityAtRef.current = Date.now();
  if (!generationAbortController.current) return;
  clearGenerationWatchdogFn();
  generationWatchdogTimerRef.current = window.setTimeout(() => {
    if (!generationAbortController.current) return;
    if (Date.now() - generationActivityAtRef.current < GENERATION_STALL_TIMEOUT_MS) return;
    abortGenerationStallFn();
  }, GENERATION_STALL_TIMEOUT_MS);
};

export const clearStudioQueueCooldownTimer = (
  studioQueueCooldownTimerRef: { current: number | null }
) => {
  if (studioQueueCooldownTimerRef.current) {
    window.clearTimeout(studioQueueCooldownTimerRef.current);
    studioQueueCooldownTimerRef.current = null;
  }
};

export const waitForStudioQueueCooldownTick = (
  delayMs: number,
  signal: AbortSignal,
  clearStudioQueueCooldownTimerFn: () => void,
  studioQueueCooldownTimerRef: { current: number | null }
): Promise<void> => (
  new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Queue cooldown cancelled.', 'AbortError'));
      return;
    }
    clearStudioQueueCooldownTimerFn();
    const handleAbort = () => {
      clearStudioQueueCooldownTimerFn();
      reject(new DOMException('Queue cooldown cancelled.', 'AbortError'));
    };
    signal.addEventListener('abort', handleAbort, { once: true });
    studioQueueCooldownTimerRef.current = window.setTimeout(() => {
      studioQueueCooldownTimerRef.current = null;
      signal.removeEventListener('abort', handleAbort);
      resolve();
    }, Math.max(0, delayMs));
  })
);

export const startGenerationWatchdog = (
  clearGenerationWatchdogFn: () => void,
  generationActivityAtRef: { current: number },
  generationWatchdogTimerRef: { current: number | null },
  generationAbortController: { current: AbortController | null },
  abortGenerationStallFn: () => void
) => {
  clearGenerationWatchdogFn();
  generationActivityAtRef.current = Date.now();
  generationWatchdogTimerRef.current = window.setTimeout(() => {
    if (!generationAbortController.current) return;
    if (Date.now() - generationActivityAtRef.current < GENERATION_STALL_TIMEOUT_MS) return;
    abortGenerationStallFn();
  }, GENERATION_STALL_TIMEOUT_MS);
};

export const setLiveProgress = (
  nextProgress: number,
  stageMessage: string | undefined,
  setProgressFn: (value: React.SetStateAction<number>) => void,
  markGenerationActivityFn: () => void,
  setProcessingStageFn: (stage: string) => void
) => {
  const safe = Math.max(0, Math.min(99, Math.round(nextProgress)));
  setProgressFn((prev: number) => Math.max(prev, safe));
  markGenerationActivityFn();
  if (stageMessage) setProcessingStageFn(sanitizeUiText(stageMessage));
};

export const startSimulation = (
  estSeconds: number,
  startMsg: string,
  mode: 'simulated' | 'live',
  progressTimerRef: { current: ReturnType<typeof setInterval> | null },
  generationStopResetTimerRef: { current: number | null },
  setProgressFn: (value: React.SetStateAction<number>) => void,
  setTimeLeftFn: (value: React.SetStateAction<number>) => void,
  setProcessingStageFn: (stage: string) => void,
  setIsGeneratingFn: (value: boolean) => void,
  markGenerationActivityFn: () => void,
  startGenerationWatchdogFn: () => void,
  SIMULATED_GENERATION_TICK_MS: number
) => {
  if (progressTimerRef.current) clearInterval(progressTimerRef.current);
  if (generationStopResetTimerRef.current !== null) {
    window.clearTimeout(generationStopResetTimerRef.current);
    generationStopResetTimerRef.current = null;
  }

  setProgressFn(0);
  const initialTime = mode === 'simulated' ? estSeconds : 0;
  setTimeLeftFn(initialTime);
  setProcessingStageFn(sanitizeUiText(startMsg));
  setIsGeneratingFn(true);
  markGenerationActivityFn();
  startGenerationWatchdogFn();
  if (mode === 'live') {
    setProgressFn(6);
    return;
  }

  const increment = 90 / Math.max(1, Math.ceil((Math.max(1, estSeconds) * 1000) / SIMULATED_GENERATION_TICK_MS));

  progressTimerRef.current = setInterval(() => {
    setProgressFn((prev: number) => {
      if (prev >= 90) return 90;
      return Math.min(90, prev + increment);
    });
    setTimeLeftFn((prev: number) => Math.max(0, prev - (SIMULATED_GENERATION_TICK_MS / 1000)));
    markGenerationActivityFn();
  }, SIMULATED_GENERATION_TICK_MS);
};

export const stopSimulation = (
  progressTimerRef: { current: ReturnType<typeof setInterval> | null },
  clearGenerationWatchdogFn: () => void,
  setProgressFn: (value: React.SetStateAction<number>) => void,
  setTimeLeftFn: (value: React.SetStateAction<number>) => void,
  generationStopResetTimerRef: { current: number | null },
  setIsGeneratingFn: (value: boolean) => void
) => {
  if (progressTimerRef.current) clearInterval(progressTimerRef.current);
  clearGenerationWatchdogFn();
  setProgressFn(100);
  setTimeLeftFn(0);
  if (generationStopResetTimerRef.current !== null) {
    window.clearTimeout(generationStopResetTimerRef.current);
  }
  generationStopResetTimerRef.current = window.setTimeout(() => {
    generationStopResetTimerRef.current = null;
    setIsGeneratingFn(false);
    setProgressFn(0);
  }, 500);
};

export const findNextStudioQueueProcessItem = (state: StudioQueueState | null | undefined): StudioQueueItem | null => {
  if (!state) return null;
  const sorted = [...state.items].sort((left, right) => left.order - right.order);
  return sorted.find((item) => item.status === 'running' || item.status === 'queued') || null;
};

export const buildStudioGenerationSettings = (
  baseSettings: GenerationSettings,
  managedActiveEngine: GenerationSettings['engine'] | null,
  ttsRuntimeStatus: Record<string, any>
): GenerationSettings => {
  const resolvedEngine = managedActiveEngine || baseSettings.engine;
  return {
    ...baseSettings,
    engine: resolvedEngine,
    runtimeProvider: ttsRuntimeStatus[resolvedEngine]?.provider || '',
    speakerMapping: {
      ...(baseSettings.speakerMapping || {}),
    },
  };
};

export const updateStudioQueueState = (
  updater: (prev: StudioQueueState | null) => StudioQueueState | null,
  setStudioQueueStateFn: (updater: (prev: StudioQueueState | null) => StudioQueueState | null) => void
) => {
  setStudioQueueStateFn((prev) => {
    const next = updater(prev);
    if (!next) return null;
    const items = [...(next.items || [])]
      .sort((left, right) => left.order - right.order)
      .map((item, index) => ({
        ...item,
        order: index,
        label: String(item.label || `Part ${index + 1}`),
      }));
    const activeItemId = items.some((item) => item.id === next.activeItemId)
      ? next.activeItemId
      : items.find((item) => item.status === 'running')?.id
        || items.find((item) => item.status === 'queued')?.id
        || items.find((item) => item.status === 'cooldown')?.id
        || items[0]?.id;
    return {
      ...next,
      items,
      activeItemId,
      masterOrder: computeStudioQueueMasterOrder(items),
    };
  });
};

// ─── Batch Mode Helpers ────────────────────────────────────────────────────

/**
 * Get all queued items that are ready to process in batch mode.
 * Returns up to `parallelLimit` items sorted by order.
 */
export const getBatchReadyItems = (
  state: StudioQueueState | null | undefined,
  parallelLimit: number = 3
): StudioQueueItem[] => {
  if (!state) return [];
  return [...state.items]
    .sort((left, right) => left.order - right.order)
    .filter((item) => item.status === 'queued')
    .slice(0, Math.max(1, parallelLimit));
};

/**
 * Check if batch mode can process more items (not all items are running/done).
 */
export const canProcessBatchItems = (state: StudioQueueState | null | undefined): boolean => {
  if (!state) return false;
  return state.items.some((item) => item.status === 'queued');
};

/**
 * Get batch progress summary.
 */
export const getBatchProgress = (state: StudioQueueState | null | undefined) => {
  if (!state || !state.items.length) {
    return { total: 0, queued: 0, running: 0, done: 0, failed: 0, percent: 0 };
  }
  const total = state.items.length;
  const queued = state.items.filter((i) => i.status === 'queued').length;
  const running = state.items.filter((i) => i.status === 'running').length;
  const done = state.items.filter((i) => i.status === 'completed').length;
  const failed = state.items.filter((i) => i.status === 'failed').length;
  const percent = total > 0 ? Math.round(((done + failed) / total) * 100) : 0;
  return { total, queued, running, done, failed, percent };
};