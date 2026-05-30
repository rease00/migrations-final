import { useCallback, useRef } from 'react';
import { useAudioStore } from '@/features/studio/stores/useAudioStore';
import { STORAGE_KEYS } from '@/shared/storage/keys';
import { readStorageJson, writeStorageJson, removeStorageKey } from '@/shared/storage/localStore';
import { normalizeStoredSingleInflightGenerationLedger } from '@/app/workspace/studioUtils';
import { createStudioObjectUrlRegistry } from '@services/studioObjectUrlRegistry';
import { STUDIO_OBJECT_URL_REGISTRY_MAX } from '@/app/workspace/studioTypes';
import { StudioSingleInflightGenerationLedger } from '@/types';

export function useTtsRequest(shouldHydrate: boolean) {
  const { setGeneratedAudioUrl, setAudioPlayerAutoplayNonce, setAudioPlayerSessionKey } = useAudioStore();

  const ttsRequestSingleFlightRef = useRef<Map<string, Promise<AudioBuffer>>>(new Map());
  const singleInflightLedgerRef = useRef<StudioSingleInflightGenerationLedger | null>(
    shouldHydrate
      ? normalizeStoredSingleInflightGenerationLedger(readStorageJson(STORAGE_KEYS.studioSingleInflightGeneration))
      : null
  );

  const studioObjectUrlRegistryRef = useRef(
    createStudioObjectUrlRegistry({ maxTracked: STUDIO_OBJECT_URL_REGISTRY_MAX })
  );

  const runSingleFlightTtsRequest = useCallback(async (
    requestId: string,
    run: () => Promise<AudioBuffer>
  ): Promise<AudioBuffer> => {
    const safeRequestId = String(requestId || '').trim();
    if (!safeRequestId) {
      return run();
    }

    const inFlight = ttsRequestSingleFlightRef.current.get(safeRequestId);
    if (inFlight) {
      return inFlight;
    }

    const pending = run().finally(() => {
      if (ttsRequestSingleFlightRef.current.get(safeRequestId) === pending) {
        ttsRequestSingleFlightRef.current.delete(safeRequestId);
      }
    });
    ttsRequestSingleFlightRef.current.set(safeRequestId, pending);
    return pending;
  }, []);

  const setGeneratedAudioUrlManaged = useCallback((nextUrl: string | null) => {
    setGeneratedAudioUrl((previousUrl) => {
      studioObjectUrlRegistryRef.current.replace(previousUrl, nextUrl);
      return nextUrl;
    });
    if (nextUrl) {
      setAudioPlayerAutoplayNonce((previous) => previous + 1);
    }
  }, [setGeneratedAudioUrl, setAudioPlayerAutoplayNonce]);

  const writeSingleInflightGenerationLedger = useCallback((nextLedger: StudioSingleInflightGenerationLedger | null) => {
    singleInflightLedgerRef.current = nextLedger;
    if (!nextLedger) {
      removeStorageKey(STORAGE_KEYS.studioSingleInflightGeneration);
      return;
    }
    writeStorageJson(STORAGE_KEYS.studioSingleInflightGeneration, nextLedger);
  }, []);

  const clearSingleInflightGenerationLedger = useCallback(() => {
    writeSingleInflightGenerationLedger(null);
  }, [writeSingleInflightGenerationLedger]);

  const patchSingleInflightGenerationLedger = useCallback((
    patch: Partial<StudioSingleInflightGenerationLedger>
  ): StudioSingleInflightGenerationLedger | null => {
    const current = singleInflightLedgerRef.current;
    const requestId = String(patch.requestId ?? current?.requestId ?? '').trim();
    const jobId = String(patch.jobId ?? current?.jobId ?? '').trim();
    const textSnapshot = String(patch.textSnapshot ?? current?.textSnapshot ?? '');
    if (!requestId && !jobId) return null;
    const nextLedger: StudioSingleInflightGenerationLedger = {
      mode: 'single',
      ...(requestId ? { requestId } : {}),
      ...(jobId ? { jobId } : {}),
      textSnapshot,
      startedAtMs: Number.isFinite(Number(patch.startedAtMs ?? current?.startedAtMs))
        ? Number(patch.startedAtMs ?? current?.startedAtMs)
        : Date.now(),
    };
    writeSingleInflightGenerationLedger(nextLedger);
    return nextLedger;
  }, [writeSingleInflightGenerationLedger]);

  const syncActiveGatewayIds = useCallback((requestId: string, jobId?: string) => {
    const safeRequestId = String(requestId || '').trim();
    const safeJobId = String(jobId || '').trim();
    const nextSessionKey = safeJobId
      ? `job:${safeJobId}`
      : safeRequestId
        ? `request:${safeRequestId}`
        : '';
    setAudioPlayerSessionKey((previous) => (previous === nextSessionKey ? previous : nextSessionKey));
  }, [setAudioPlayerSessionKey]);

  return {
    ttsRequestSingleFlightRef,
    singleInflightLedgerRef,
    studioObjectUrlRegistryRef,
    runSingleFlightTtsRequest,
    setGeneratedAudioUrlManaged,
    writeSingleInflightGenerationLedger,
    clearSingleInflightGenerationLedger,
    patchSingleInflightGenerationLedger,
    syncActiveGatewayIds,
  };
}
