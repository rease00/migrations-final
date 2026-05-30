import { useCallback } from 'react';
import type { StudioQueueItem, StudioQueueState } from '@/types';
import { useAudioStore } from '@/features/studio/stores/useAudioStore';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';
import { STORAGE_KEYS } from '../../../shared/storage/keys';
import { writeStorageJson, readStorageJson } from '../../../shared/storage/localStore';
import { normalizeStoredStudioQueueState, computeStudioQueueMasterOrder } from '../model/queue';

export function useAudioQueue() {
  const studioQueueState = useAudioStore((s) => s.studioQueueState);
  const setStudioQueueState = useAudioStore((s) => s.setStudioQueueState);
  const studioQueueAudioUrls = useAudioStore((s) => s.studioQueueAudioUrls);
  const setStudioQueueAudioUrls = useAudioStore((s) => s.setStudioQueueAudioUrls);

  const updateQueueState = useCallback(
    (updater: StudioQueueState | null | ((prev: StudioQueueState | null) => StudioQueueState | null)) => {
      setStudioQueueState(updater);
    },
    [setStudioQueueState]
  );

  const clearStudioQueueState = useCallback(() => {
    setStudioQueueState(null);
    setStudioQueueAudioUrls({});
  }, [setStudioQueueState, setStudioQueueAudioUrls]);

  const deleteStudioQueueItem = useCallback(
    (itemId: string) => {
      setStudioQueueState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.filter((item) => item.id !== itemId),
        };
      });
    },
    [setStudioQueueState]
  );

  const retryStudioQueueItem = useCallback(
    (itemId: string) => {
      setStudioQueueState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((item) =>
            item.id === itemId
              ? { ...item, status: 'queued' as const, error: undefined, completedAt: undefined }
              : item
          ),
        };
      });
    },
    [setStudioQueueState]
  );

  const reorderStudioQueueItems = useCallback(
    (startIndex: number, endIndex: number) => {
      setStudioQueueState((prev) => {
        if (!prev) return prev;
        const items = [...prev.items];
        const [removed] = items.splice(startIndex, 1);
        if (removed) items.splice(endIndex, 0, removed);
        const reordered = items.map((item, idx) => ({ ...item, order: idx }));
        return { ...prev, items: reordered };
      });
    },
    [setStudioQueueState]
  );

  const setStudioQueueModeEnabled = useCallback(
    (enabled: boolean) => {
      setStudioQueueState((prev) => {
        if (!prev) return prev;
        return { ...prev, queueModeEnabled: enabled };
      });
    },
    [setStudioQueueState]
  );

  const isStudioQueueModeEnabled = studioQueueState?.queueModeEnabled === true;
  const hasStudioQueueItems = Boolean(studioQueueState?.items.length);

  return {
    studioQueueState,
    setStudioQueueState: updateQueueState,
    studioQueueAudioUrls,
    setStudioQueueAudioUrls,
    clearStudioQueueState,
    deleteStudioQueueItem,
    retryStudioQueueItem,
    reorderStudioQueueItems,
    setStudioQueueModeEnabled,
    isStudioQueueModeEnabled,
    hasStudioQueueItems,
  };
}
