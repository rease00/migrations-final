import { useCallback, useRef } from 'react';
import { useAudioStore } from '@/features/studio/stores/useAudioStore';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';
import { 
  StudioQueueState, 
  StudioQueueItem 
} from '@/types';
import { 
  computeStudioQueueMasterOrder 
} from '@/features/studio/model/queue';
import { 
  clearStudioQueueAudioCache, 
  deleteStudioQueueAudioBlob, 
  readStudioQueueAudioBlob 
} from '@services/studioQueueCacheService';
import { 
  STUDIO_OBJECT_URL_REGISTRY_MAX 
} from '../studioTypes';
import { createStudioObjectUrlRegistry } from '@services/studioObjectUrlRegistry';

export const useStudioQueue = () => {
  const {
    studioQueueState,
    setStudioQueueState,
    studioQueueAudioUrls,
    setStudioQueueAudioUrls,
    setGeneratedAudioUrl,
    setAudioPlayerAutoplayNonce,
  } = useAudioStore();

  const {
    managedActiveEngine,
    settings,
  } = useStudioStore();

  const studioQueueStateRef = useRef<StudioQueueState | null>(studioQueueState);
  studioQueueStateRef.current = studioQueueState;

  const studioQueueAudioUrlsRef = useRef<Record<string, string>>(studioQueueAudioUrls);
  studioQueueAudioUrlsRef.current = studioQueueAudioUrls;

  const masterQueueAudioUrlRef = useRef<string | null>(null);
  const queueMasterRebuildTimerRef = useRef<number | null>(null);
  const studioQueueCooldownTimerRef = useRef<number | null>(null);

  const studioObjectUrlRegistryRef = useRef(
    createStudioObjectUrlRegistry({ maxTracked: STUDIO_OBJECT_URL_REGISTRY_MAX })
  );

  const setGeneratedAudioUrlManaged = useCallback((nextUrl: string | null) => {
    setGeneratedAudioUrl((previousUrl) => {
      studioObjectUrlRegistryRef.current.replace(previousUrl as string | null, nextUrl);
      return nextUrl;
    });
    if (nextUrl) {
      setAudioPlayerAutoplayNonce((previous) => previous + 1);
    }
  }, [setGeneratedAudioUrl, setAudioPlayerAutoplayNonce]);

  const updateStudioQueueState = useCallback((
    updater: (prev: StudioQueueState | null) => StudioQueueState | null
  ) => {
    setStudioQueueState((prev) => {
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
  }, [setStudioQueueState]);

  const replaceStudioQueueItemAudioUrl = useCallback((itemId: string, nextUrl: string | null) => {
    setStudioQueueAudioUrls((prev) => {
      const current = prev[itemId];
      studioObjectUrlRegistryRef.current.replace(current as string | null, nextUrl);
      const next = { ...prev };
      if (nextUrl) next[itemId] = nextUrl;
      else delete next[itemId];
      return next;
    });
  }, [setStudioQueueAudioUrls]);

  const clearStudioQueueCooldownTimer = useCallback(() => {
    if (studioQueueCooldownTimerRef.current) {
      window.clearTimeout(studioQueueCooldownTimerRef.current);
      studioQueueCooldownTimerRef.current = null;
    }
  }, []);

  const resetStudioQueueOutputState = useCallback(async (clearCache = false) => {
    clearStudioQueueCooldownTimer();
    if (queueMasterRebuildTimerRef.current) {
      window.clearTimeout(queueMasterRebuildTimerRef.current);
      queueMasterRebuildTimerRef.current = null;
    }
    Object.values(studioQueueAudioUrlsRef.current).forEach((url) => studioObjectUrlRegistryRef.current.revoke(url));
    studioQueueAudioUrlsRef.current = {};
    setStudioQueueAudioUrls({});
    if (masterQueueAudioUrlRef.current) {
      studioObjectUrlRegistryRef.current.revoke(masterQueueAudioUrlRef.current);
      masterQueueAudioUrlRef.current = null;
    }
    setGeneratedAudioUrlManaged(null);
    if (clearCache) {
      await clearStudioQueueAudioCache().catch(() => undefined);
    }
  }, [clearStudioQueueCooldownTimer, setGeneratedAudioUrlManaged, setStudioQueueAudioUrls]);

  const rebuildStudioQueueMasterAudio = useCallback(async (
    stateOverride?: StudioQueueState | null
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
      setGeneratedAudioUrlManaged(null);
      updateStudioQueueState((prev) => prev ? { ...prev, masterStatus: 'idle' } : prev);
      return null;
    }

    updateStudioQueueState((prev) => prev ? { ...prev, masterStatus: 'building' } : prev);
    const blobs: Blob[] = [];
    for (const item of completedItems) {
      const blob = await readStudioQueueAudioBlob(item.audioCacheKey || '').catch(() => null);
      if (blob) blobs.push(blob);
    }
    if (blobs.length === 0) {
      updateStudioQueueState((prev) => prev ? { ...prev, masterStatus: 'idle' } : prev);
      return null;
    }

    const { mergeStudioQueueAudioBlobs, buildStudioQueueBlobUrl } = await import('@services/studioQueueAudioService');
    const mergedBlob = await mergeStudioQueueAudioBlobs(blobs);
    const nextUrl = buildStudioQueueBlobUrl(mergedBlob);
    if (masterQueueAudioUrlRef.current) {
      studioObjectUrlRegistryRef.current.revoke(masterQueueAudioUrlRef.current);
    }
    masterQueueAudioUrlRef.current = nextUrl;
    studioObjectUrlRegistryRef.current.register(nextUrl);
    setGeneratedAudioUrlManaged(nextUrl);
    updateStudioQueueState((prev) => prev ? { ...prev, masterStatus: nextUrl ? 'ready' : 'idle' } : prev);
    return nextUrl;
  }, [setGeneratedAudioUrlManaged, updateStudioQueueState]);

  const scheduleStudioQueueMasterRebuild = useCallback((stateOverride?: StudioQueueState | null) => {
    if (queueMasterRebuildTimerRef.current) window.clearTimeout(queueMasterRebuildTimerRef.current);
    queueMasterRebuildTimerRef.current = window.setTimeout(() => {
      void rebuildStudioQueueMasterAudio(stateOverride);
    }, 180);
  }, [rebuildStudioQueueMasterAudio]);

  const clearStudioQueueState = useCallback(async () => {
    await resetStudioQueueOutputState(true);
    updateStudioQueueState((prev) => prev ? {
      ...prev,
      items: [],
      activeItemId: undefined,
      masterOrder: '',
      masterStatus: 'idle',
    } : null);
  }, [resetStudioQueueOutputState, updateStudioQueueState]);

  const deleteStudioQueueItem = useCallback(async (itemId: string) => {
    const currentItem = studioQueueStateRef.current?.items.find((item) => item.id === itemId);
    if (currentItem?.audioCacheKey) {
      await deleteStudioQueueAudioBlob(currentItem.audioCacheKey).catch(() => undefined);
    }
    replaceStudioQueueItemAudioUrl(itemId, null);
    updateStudioQueueState((prev) => {
      if (!prev) return prev;
      const items = prev.items.filter((item) => item.id !== itemId);
      return { ...prev, items };
    });
    scheduleStudioQueueMasterRebuild();
  }, [replaceStudioQueueItemAudioUrl, scheduleStudioQueueMasterRebuild, updateStudioQueueState]);

  const reorderStudioQueueItems = useCallback((sourceIndex: number, targetIndex: number) => {
    updateStudioQueueState((prev) => {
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
    scheduleStudioQueueMasterRebuild();
  }, [scheduleStudioQueueMasterRebuild, updateStudioQueueState]);

  return {
    studioQueueState,
    studioQueueAudioUrls,
    updateStudioQueueState,
    replaceStudioQueueItemAudioUrl,
    resetStudioQueueOutputState,
    rebuildStudioQueueMasterAudio,
    scheduleStudioQueueMasterRebuild,
    clearStudioQueueState,
    deleteStudioQueueItem,
    reorderStudioQueueItems,
    clearStudioQueueCooldownTimer,
    studioQueueStateRef,
    masterQueueAudioUrlRef,
    studioQueueAudioUrlsRef,
    studioObjectUrlRegistryRef,
    studioQueueCooldownTimerRef,
    queueMasterRebuildTimerRef,
    setGeneratedAudioUrlManaged,
  };
};
