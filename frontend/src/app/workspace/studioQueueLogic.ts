import { GenerationSettings, StudioQueueItem, StudioQueueState, StudioSingleInflightGenerationLedger } from '@/types';
import { resolveEngineToken } from '@/shared/workspace/mainAppHelpers';
import { createSynthesisTraceId } from '@services/synthesisContractService';
import { formatGenerationDuration } from './studioUtils';
import { hashStudioQueueSource, createStudioQueueState, normalizeStoredStudioQueueState } from '@/features/studio/model/queue';
import { clearStudioQueueAudioCache, deleteStudioQueueAudioBlob, readStudioQueueAudioBlob, storeStudioQueueAudioBlob } from '@services/studioQueueCacheService';
import { STORAGE_KEYS } from '@/shared/storage/keys';
import { readStorageJson, removeStorageKey, writeStorageJson, writeStorageString } from '@/shared/storage/localStore';
import { STUDIO_QUEUE_INTER_PART_DELAY_MS, TRANSIENT_GENERATION_RETRY_MAX, TRANSIENT_GENERATION_RETRY_DELAY_MS, STUDIO_EDITOR_HARD_CAP } from './studioTypes';
import { checkStudioGenerationBudget, checkStudioQueueBudget } from './studioGenerationBudget';

export interface ObjectUrlRegistry {
  register(url: string): void;
  revoke(url: string): void;
}

export interface Ref<T> {
  current: T;
}

export const resetStudioQueueOutputState = async (
  clearCache: boolean,
  clearStudioQueueCooldownTimerFn: () => void,
  queueMasterRebuildTimerRef: Ref<number | null>,
  studioObjectUrlRegistryRef: Ref<ObjectUrlRegistry>,
  studioQueueAudioUrlsRef: Ref<Record<string, string>>,
  setStudioQueueAudioUrlsFn: (urls: Record<string, string>) => void,
  masterQueueAudioUrlRef: Ref<string | null>,
  setGeneratedAudioUrlManagedFn: (url: string | null) => void
) => {
  clearStudioQueueCooldownTimerFn();
  if (queueMasterRebuildTimerRef.current) {
    window.clearTimeout(queueMasterRebuildTimerRef.current);
    queueMasterRebuildTimerRef.current = null;
  }
  Object.values(studioQueueAudioUrlsRef.current).forEach((url) => studioObjectUrlRegistryRef.current.revoke(url));
  studioQueueAudioUrlsRef.current = {};
  setStudioQueueAudioUrlsFn({});
  if (masterQueueAudioUrlRef.current) {
    studioObjectUrlRegistryRef.current.revoke(masterQueueAudioUrlRef.current);
    masterQueueAudioUrlRef.current = null;
  }
  setGeneratedAudioUrlManagedFn(null);
  if (clearCache) {
    await clearStudioQueueAudioCache().catch(() => undefined);
  }
};

export const rebuildStudioQueueMasterAudio = async (
  stateOverride: StudioQueueState | null | undefined,
  studioQueueStateRef: Ref<StudioQueueState | null>,
  studioObjectUrlRegistryRef: Ref<ObjectUrlRegistry>,
  masterQueueAudioUrlRef: Ref<string | null>,
  setGeneratedAudioUrlManagedFn: (url: string | null) => void,
  updateStudioQueueStateFn: (updater: (prev: StudioQueueState | null) => StudioQueueState | null) => void
): Promise<string | null> => {
  const sourceState = stateOverride || studioQueueStateRef.current;
  const completedItems = [...(sourceState?.items || [])]
    .sort((left, right) => left.order - right.order)
    .filter((item) => item.status === 'completed' && item.audioCacheKey);
  if (completedItems.length === 0) {
    if (masterQueueAudioUrlRef.current) {
      studioObjectUrlRegistryRef.current.revoke(masterQueueAudioUrlRef.current);
      masterQueueAudioUrlRef.current = null;
    }
    setGeneratedAudioUrlManagedFn(null);
    updateStudioQueueStateFn((prev) => prev ? { ...prev, masterStatus: 'idle' } : prev);
    return null;
  }

  updateStudioQueueStateFn((prev) => prev ? { ...prev, masterStatus: 'building' } : prev);
  const blobs: Blob[] = [];
  for (const item of completedItems) {
    const blob = await readStudioQueueAudioBlob(item.audioCacheKey || '').catch(() => null);
    if (blob) blobs.push(blob);
  }
  if (blobs.length === 0) {
    updateStudioQueueStateFn((prev) => prev ? { ...prev, masterStatus: 'idle' } : prev);
    return null;
  }

  const { mergeStudioQueueAudioBlobs, buildStudioQueueBlobUrl } = await import('@services/studioQueueAudioService');
  const mergedBlob = await mergeStudioQueueAudioBlobs(blobs);
  const nextUrl = buildStudioQueueBlobUrl(mergedBlob);
  if (masterQueueAudioUrlRef.current) {
    studioObjectUrlRegistryRef.current.revoke(masterQueueAudioUrlRef.current);
  }
  masterQueueAudioUrlRef.current = nextUrl;
  if (nextUrl) {
    studioObjectUrlRegistryRef.current.register(nextUrl);
  }
  setGeneratedAudioUrlManagedFn(nextUrl);
  updateStudioQueueStateFn((prev) => prev ? { ...prev, masterStatus: nextUrl ? 'ready' : 'idle' } : prev);
  return nextUrl;
};

export const scheduleStudioQueueMasterRebuild = (
  stateOverride: StudioQueueState | null | undefined,
  queueMasterRebuildTimerRef: { current: number | null },
  rebuildStudioQueueMasterAudioFn: (stateOverride?: StudioQueueState | null) => Promise<string | null>
) => {
  if (queueMasterRebuildTimerRef.current) window.clearTimeout(queueMasterRebuildTimerRef.current);
  queueMasterRebuildTimerRef.current = window.setTimeout(() => {
    void rebuildStudioQueueMasterAudioFn(stateOverride);
  }, 180);
};

export const setStudioQueueModeEnabled = (
  enabled: boolean,
  studioQueueSourceHash: string,
  updateStudioQueueStateFn: (updater: (prev: StudioQueueState | null) => StudioQueueState | null) => void
) => {
  updateStudioQueueStateFn((prev) => {
    if (!prev) {
      return {
        items: [],
        activeItemId: undefined,
        masterOrder: '',
        masterStatus: 'idle',
        queueModeEnabled: enabled,
        sourceHash: studioQueueSourceHash,
      };
    }
    return { ...prev, queueModeEnabled: enabled };
  });
};

export const clearStudioQueueState = async (
  resetStudioQueueOutputStateFn: (clearCache: boolean) => Promise<void>,
  updateStudioQueueStateFn: (updater: (prev: StudioQueueState | null) => StudioQueueState | null) => void
) => {
  await resetStudioQueueOutputStateFn(true);
  updateStudioQueueStateFn((prev) => prev ? {
    ...prev,
    items: [],
    activeItemId: undefined,
    masterOrder: '',
    masterStatus: 'idle',
  } : null);
};

export const deleteStudioQueueItem = async (
  itemId: string,
  studioQueueStateRef: { current: StudioQueueState | null },
  replaceStudioQueueItemAudioUrlFn: (itemId: string, url: string | null) => void,
  updateStudioQueueStateFn: (updater: (prev: StudioQueueState | null) => StudioQueueState | null) => void,
  scheduleStudioQueueMasterRebuildFn?: () => void
) => {
  const currentItem = studioQueueStateRef.current?.items.find((item) => item.id === itemId);
  if (currentItem?.audioCacheKey) {
    await deleteStudioQueueAudioBlob(currentItem.audioCacheKey).catch(() => undefined);
  }
  replaceStudioQueueItemAudioUrlFn(itemId, null);
  updateStudioQueueStateFn((prev) => {
    if (!prev) return prev;
    const items = prev.items.filter((item) => item.id !== itemId);
    return { ...prev, items };
  });
  if (typeof scheduleStudioQueueMasterRebuildFn === 'function') {
    scheduleStudioQueueMasterRebuildFn();
  }
};

export const reorderStudioQueueItems = (
  sourceIndex: number,
  targetIndex: number,
  updateStudioQueueStateFn: (updater: (prev: StudioQueueState | null) => StudioQueueState | null) => void,
  scheduleStudioQueueMasterRebuildFn?: () => void
) => {
  updateStudioQueueStateFn((prev) => {
    if (!prev) return prev;
    const items = [...prev.items].sort((left, right) => left.order - right.order);
    const [moved] = items.splice(sourceIndex, 1);
    if (!moved) return prev;
    items.splice(targetIndex, 0, moved);
    return {
      ...prev,
      items: items.map((item, index) => ({ ...item, order: index })),
    };
  });
  if (typeof scheduleStudioQueueMasterRebuildFn === 'function') {
    scheduleStudioQueueMasterRebuildFn();
  }
};