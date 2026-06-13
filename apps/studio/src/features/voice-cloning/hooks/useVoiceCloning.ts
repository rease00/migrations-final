import { useState, useRef, useCallback, useEffect } from 'react';
import { getSharedAudioContext } from '@/shared/audio/audioContext';
import { arrayBufferToBase64 } from '@/shared/audio/base64';
import {
  cancelVoiceCloneJob,
  fetchVoiceCloneJobStatus,
  fetchVoiceCloneJobStatusByRequest,
  startVoiceCloneRenderJob,
} from '../api';
import { isAbortError } from '../voiceCloneConsent';
import { resolveVoiceClonePlayableAudioUrlWithFallback } from '../audio';
import {
  type VoiceCloneJobRuntimeState,
  type VoiceCloneTaskState,
  type CloningResultState,
  type VoiceCloneTaskKind,
  type VoiceCloneResponse,
} from '../voiceCloneTypes';

export const clampProgress = (value: number): number => Math.max(0, Math.min(100, Number(value) || 0));

export const makeRequestId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `vc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
};

export const measureAudioDurationSec = async (file: File): Promise<number> => {
  try {
    const context = getSharedAudioContext();
    const bytes = await file.arrayBuffer();
    const audioBuffer = await context.decodeAudioData(bytes.slice(0));
    const duration = Number(audioBuffer?.duration || 0);
    if (Number.isFinite(duration) && duration > 0) {
      return Math.max(1, Math.ceil(duration));
    }
  } catch {
    // Fall back to the minimum billable unit when duration detection fails.
  }
  return 1;
};

export const isVoiceCloneJobTerminalStatus = (status: string): boolean => {
  const token = String(status || '').trim().toLowerCase();
  return token === 'completed' || token === 'failed' || token === 'cancelled';
};

export const isVoiceCloneJobReconnectPendingStatus = (status: string): boolean => {
  const token = String(status || '').trim().toLowerCase();
  return token === 'starting' || token === 'queued' || token === 'running';
};

export const isVoiceCloneJobNotFoundError = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'status' in error
    ? Number((error as { status?: unknown }).status) === 404
    : false;

export const isRetryableVoiceCloneConnectionError = (error: unknown): boolean => {
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : 0;
  if (status >= 500) return true;
  const message = String((error as { message?: unknown } | null | undefined)?.message || error || '').trim().toLowerCase();
  return [
    'failed to fetch',
    'fetch failed',
    'networkerror',
    'network error',
    'load failed',
    'econnrefused',
    'err_connection_refused',
  ].some((token) => message.includes(token));
};

export const buildVoiceCloneTaskState = (
  kind: VoiceCloneTaskKind,
  progress: number,
  stage: string,
  detail: string
): VoiceCloneTaskState => ({
  kind,
  title: kind === 'clone' ? 'Cloning in progress' : 'Stem extraction in progress',
  stage,
  detail,
  progress: clampProgress(progress),
});

export const normalizeVoiceCloneJobRuntimeState = (
  job: any
): VoiceCloneJobRuntimeState | null => {
  if (!job) return null;
  const requestId = String(job.requestId || '').trim();
  const rawKind = String(job.kind || '').trim().toLowerCase();
  const kind = rawKind === 'openvoice' ? 'voice_clone' : rawKind;
  if (!requestId || kind !== 'voice_clone') return null;
  const result = job.result && typeof job.result === 'object'
    ? (job.result as VoiceCloneResponse)
    : undefined;
  const error = job.error && typeof job.error === 'object'
    ? job.error
    : undefined;
  return {
    requestId,
    ...(String(job.jobId || '').trim() ? { jobId: String(job.jobId || '').trim() } : {}),
    kind,
    status: String(job.status || '').trim() || 'starting',
    ...(job.progress && typeof job.progress === 'object' ? { progress: job.progress } : {}),
    ...(result ? { result } : {}),
    ...(error ? { error } : {}),
  };
};

export const mergeVoiceCloneRuntimeJobState = (
  job: any,
  fallback: VoiceCloneJobRuntimeState | null
): VoiceCloneJobRuntimeState | null => {
  const normalized = normalizeVoiceCloneJobRuntimeState(job);
  if (normalized) return normalized;
  if (!fallback) return null;
  const nextStatus = String(job?.status || '').trim();
  const nextJobId = String(job?.jobId || '').trim();
  const rawKind = String(job?.kind || '').trim().toLowerCase();
  const nextKind = rawKind === 'openvoice' ? 'voice_clone' : rawKind;
  const merged: VoiceCloneJobRuntimeState = {
    ...fallback,
    ...(nextStatus ? { status: nextStatus } : {}),
    ...(nextJobId ? { jobId: nextJobId } : {}),
  };
  if (nextKind === 'voice_clone') {
    merged.kind = nextKind as VoiceCloneJobRuntimeState['kind'];
  }
  return merged;
};

export const buildVoiceCloneTaskFromRuntimeJob = (
  job: VoiceCloneJobRuntimeState,
  isOnline: boolean
): VoiceCloneTaskState => {
  const status = String(job.status || '').trim().toLowerCase();
  const progress = clampProgress(Number(job.progress?.percent || (status === 'starting' ? 8 : status === 'queued' ? 16 : status === 'running' ? 56 : 100)));
  if (!isOnline && isVoiceCloneJobReconnectPendingStatus(status)) {
    return buildVoiceCloneTaskState(
      'clone',
      progress,
      'Waiting for connection',
      'The browser is offline. Your cached inputs will reconnect automatically when the network returns.'
    );
  }
  if (status === 'starting') {
    return buildVoiceCloneTaskState(
      'clone',
      progress,
      'Restoring reconnect-safe request',
      'Checking whether the backend already has this request, then resubmitting only if needed.'
    );
  }
  if (status === 'queued' || status === 'running') {
    return buildVoiceCloneTaskState(
      'clone',
      progress,
      String(job.progress?.stage || 'Processing voice clone').trim() || 'Processing voice clone',
      String(job.progress?.detail || 'The backend is keeping this voice clone available for reconnect and refresh recovery.').trim()
        || 'The backend is keeping this voice clone available for reconnect and refresh recovery.'
    );
  }
  if (status === 'completed') {
    return buildVoiceCloneTaskState('clone', 100, 'Completed', 'The finished voice clone is ready to preview.');
  }
  if (status === 'cancelled') {
    return buildVoiceCloneTaskState('clone', progress, 'Cancelled', 'The active voice clone run was cancelled.');
  }
  return buildVoiceCloneTaskState(
    'clone',
    progress,
    'Clone failed',
    String(job.error?.message || job.error?.detail || 'Voice cloning failed.').trim() || 'Voice cloning failed.'
  );
};

export const getVoiceCloneJobFailureMessage = (job: VoiceCloneJobRuntimeState | null): string => {
  if (!job) return 'Voice cloning failed.';
  if (String(job.status || '').trim().toLowerCase() === 'cancelled') {
    return 'Cloning cancelled.';
  }
  return String(job.error?.message || job.error?.detail || 'Voice cloning failed.').trim() || 'Voice cloning failed.';
};

export const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  return String(error ?? 'Unknown error');
};

interface UseVoiceCloningProps {
  backendBaseUrl?: string;
  referenceAudio: File | null;
  targetAudio: File | null;
  cloneConsentAccepted: boolean;
  cloneSafetyAccepted: boolean;
  refreshEntitlements: () => Promise<void>;
  getVoiceCloneAccessBlockMessage: () => string;
  isVoiceCloneRuntimeReady: boolean;
  isCloneWorkspaceHydrated: boolean;
}

export const useVoiceCloning = ({
  backendBaseUrl,
  referenceAudio,
  targetAudio,
  cloneConsentAccepted,
  cloneSafetyAccepted,
  refreshEntitlements,
  getVoiceCloneAccessBlockMessage,
  isVoiceCloneRuntimeReady,
  isCloneWorkspaceHydrated,
}: UseVoiceCloningProps) => {
  const [isCloning, setIsCloning] = useState(false);
  const [voiceCloneTask, setVoiceCloneTask] = useState<VoiceCloneTaskState | null>(null);
  const [isVoiceCloneCancelling, setIsVoiceCloneCancelling] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [result, setResult] = useState<CloningResultState | null>(null);
  const [activeCloneJob, setActiveCloneJob] = useState<VoiceCloneJobRuntimeState | null>(null);

  const voiceCloneTaskControllerRef = useRef<AbortController | null>(null);
  const cloneJobRecoveryInFlightRef = useRef(false);
  const cloneRecoveryRestartedRequestsRef = useRef<Set<string>>(new Set());
  const cloneSubmitLockRef = useRef(false);
  const handledTerminalCloneRequestRef = useRef('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cloneSubmitLockRef.current = false;
      voiceCloneTaskControllerRef.current?.abort();
      voiceCloneTaskControllerRef.current = null;
    };
  }, []);

  const clearResult = useCallback(() => {
    setErrorMessage('');
    setResult(null);
  }, []);

  const clearVoiceCloneTask = useCallback(() => {
    voiceCloneTaskControllerRef.current = null;
    setVoiceCloneTask(null);
    setIsVoiceCloneCancelling(false);
  }, []);

  const updateVoiceCloneTask = useCallback((nextStage: Partial<VoiceCloneTaskState>): void => {
    if (!mountedRef.current) return;
    setVoiceCloneTask((current) => {
      if (!current) return current;
      return {
        ...current,
        ...nextStage,
        progress: nextStage.progress === undefined ? current.progress : clampProgress(nextStage.progress),
      };
    });
  }, []);

  const startVoiceCloneTask = useCallback((
    kind: VoiceCloneTaskKind,
    progress: number,
    stage: string,
    detail: string
  ): AbortController => {
    voiceCloneTaskControllerRef.current?.abort();
    const controller = new AbortController();
    voiceCloneTaskControllerRef.current = controller;
    setIsVoiceCloneCancelling(false);
    setVoiceCloneTask(buildVoiceCloneTaskState(kind, progress, stage, detail));
    return controller;
  }, []);

  const cancelVoiceCloneTask = useCallback(() => {
    if (isVoiceCloneCancelling) return;
    const controller = voiceCloneTaskControllerRef.current;
    if (controller && !controller.signal.aborted) {
      controller.abort();
    }
    const runtimeJob = activeCloneJob;
    if (!runtimeJob) {
      if (!controller || controller.signal.aborted) return;
      setIsVoiceCloneCancelling(true);
      updateVoiceCloneTask({
        stage: 'Cancelling request...',
        detail: 'Stopping the active root request and clearing pending output.',
        progress: 95,
      });
      return;
    }

    setIsVoiceCloneCancelling(true);
    setVoiceCloneTask(buildVoiceCloneTaskState(
      'clone',
      95,
      'Cancelling request...',
      'Requesting backend cancellation and preserving reconnect-safe state.'
    ));

    const finishLocalCancel = (message: string, options?: { clearActiveJob?: boolean }): void => {
      if (!mountedRef.current) return;
      handledTerminalCloneRequestRef.current = '';
      if (options?.clearActiveJob ?? true) {
        setActiveCloneJob(null);
      }
      setIsCloning(false);
      clearVoiceCloneTask();
      setErrorMessage(message);
    };

    void (async () => {
      try {
        let safeJobId = String(runtimeJob.jobId || '').trim();
        if (!safeJobId) {
          const byRequest = await fetchVoiceCloneJobStatusByRequest(
            runtimeJob.requestId,
            backendBaseUrl ? { baseUrl: backendBaseUrl } : undefined
          );
          safeJobId = String(byRequest.jobId || '').trim();
        }
        if (!safeJobId) {
          finishLocalCancel('Cloning cancelled.');
          return;
        }
        const cancelled = await cancelVoiceCloneJob(
          safeJobId,
          backendBaseUrl ? { baseUrl: backendBaseUrl } : undefined
        );
        if (!mountedRef.current) return;
        handledTerminalCloneRequestRef.current = '';
        setErrorMessage('');
        setIsCloning(false);
        clearVoiceCloneTask();
        const nextRuntimeJob = mergeVoiceCloneRuntimeJobState(cancelled, runtimeJob);
        if (!nextRuntimeJob) {
          finishLocalCancel('Cloning cancelled.');
          return;
        }
        setActiveCloneJob(nextRuntimeJob);
      } catch (error) {
        if (isAbortError(error) || isVoiceCloneJobNotFoundError(error)) {
          finishLocalCancel('Cloning cancelled.');
          return;
        }
        if (isRetryableVoiceCloneConnectionError(error)) {
          if (!mountedRef.current) return;
          const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
          setIsCloning(true);
          setErrorMessage('Connection interrupted while sending cancel. Keeping the request active until backend confirmation.');
          setVoiceCloneTask(buildVoiceCloneTaskFromRuntimeJob(runtimeJob, isOnline));
          return;
        }
        finishLocalCancel(getErrorMessage(error));
      } finally {
        if (!mountedRef.current) return;
        setIsVoiceCloneCancelling(false);
      }
    })();
  }, [activeCloneJob, backendBaseUrl, clearVoiceCloneTask, isVoiceCloneCancelling, updateVoiceCloneTask]);

  const finalizeCloneJobSuccess = useCallback(async (job: VoiceCloneJobRuntimeState): Promise<void> => {
    const response = job.result;
    if (!response) {
      throw new Error('Voice clone job completed without a result payload.');
    }

    const contentType = String(response.artifact?.contentType || targetAudio?.type || referenceAudio?.type || 'audio/wav').trim() || 'audio/wav';
    const resolvedUrl = await resolveVoiceClonePlayableAudioUrlWithFallback(response, contentType, {
      ...(backendBaseUrl ? { backendBaseUrl } : {}),
    });
    setResult({
      previewUrl: resolvedUrl,
      downloadUrl: resolvedUrl,
      fileName: targetAudio?.name || 'voice-clone.wav',
      response,
      cloneMode: 'seed_vc',
    });
    await refreshEntitlements().catch(() => undefined);

    setErrorMessage('');
    setIsCloning(false);
    clearVoiceCloneTask();
    setActiveCloneJob(null);
  }, [backendBaseUrl, clearVoiceCloneTask, referenceAudio, refreshEntitlements, targetAudio]);

  const submitCloneJob = useCallback(async (
    requestId: string,
    signal?: AbortSignal
  ): Promise<any> => {
    if (!referenceAudio || !targetAudio) {
      throw new Error('Upload both reference audio and target audio before cloning.');
    }

    const referenceAudioBase64 = await referenceAudio.arrayBuffer().then((buffer) => arrayBufferToBase64(buffer));
    const targetAudioFile = targetAudio;
    const [sourceAudioBase64, durationSec] = await Promise.all([
      targetAudioFile.arrayBuffer().then((buffer) => arrayBufferToBase64(buffer)),
      measureAudioDurationSec(targetAudioFile),
    ]);
    const requestOptions = backendBaseUrl
      ? { baseUrl: backendBaseUrl, ...(signal ? { signal } : {}) }
      : (signal ? { signal } : undefined);
    return await startVoiceCloneRenderJob(
      {
        mode: 'vc',
        seedVcVersion: 'v2',
        durationSec,
        language: 'EN',
        text: '',
        sourceVoiceId: '',
        sourceVoiceName: `Seed VC V2`,
        sourceVoiceEngine: '',
        referenceAudioBase64,
        referenceAudioName: referenceAudio.name || 'reference-audio.wav',
        referenceAudioUrl: '',
        sourceAudioBase64,
        sourceAudioName: targetAudioFile.name || 'target-audio.wav',
        extractSourceVocals: true,
        sourceSeparationModel: 'htdemucs_ft',
        sourceSeparationDevice: 'gpu_preferred',
        speed: 1,
        requestId,
        traceId: requestId,
        regionHint: '',
        regionSource: `frontend_seed_vc_v2`,
        costMultiplier: 1,
      },
      requestOptions
    );
  }, [backendBaseUrl, referenceAudio, targetAudio]);

  useEffect(() => {
    if (!activeCloneJob) return;
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    setVoiceCloneTask(buildVoiceCloneTaskFromRuntimeJob(activeCloneJob, isOnline));
    setIsCloning(isVoiceCloneJobReconnectPendingStatus(activeCloneJob.status));
    if (isVoiceCloneJobReconnectPendingStatus(activeCloneJob.status)) {
      setErrorMessage((current) => (/connection interrupted/i.test(current) ? current : ''));
    }
  }, [activeCloneJob]);

  useEffect(() => {
    if (!activeCloneJob || !isVoiceCloneJobTerminalStatus(activeCloneJob.status)) return;
    if (handledTerminalCloneRequestRef.current === activeCloneJob.requestId) return;
    handledTerminalCloneRequestRef.current = activeCloneJob.requestId;
    cloneRecoveryRestartedRequestsRef.current.delete(String(activeCloneJob.requestId || '').trim());
    if (String(activeCloneJob.status || '').trim().toLowerCase() === 'completed') {
      void finalizeCloneJobSuccess(activeCloneJob).catch((error) => {
        if (!mountedRef.current) return;
        setIsCloning(false);
        clearVoiceCloneTask();
        setActiveCloneJob(null);
        setErrorMessage(getErrorMessage(error));
      });
      return;
    }
    setIsCloning(false);
    clearVoiceCloneTask();
    setActiveCloneJob(null);
    setErrorMessage(getVoiceCloneJobFailureMessage(activeCloneJob));
  }, [activeCloneJob, clearVoiceCloneTask, finalizeCloneJobSuccess]);

  useEffect(() => {
    if (!isCloneWorkspaceHydrated || !activeCloneJob || isVoiceCloneJobTerminalStatus(activeCloneJob.status)) {
      return undefined;
    }

    let cancelled = false;
    const syncJob = async (): Promise<void> => {
      if (cancelled || cloneJobRecoveryInFlightRef.current) return;
      const requestId = String(activeCloneJob.requestId || '').trim();
      if (!requestId) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setVoiceCloneTask(buildVoiceCloneTaskFromRuntimeJob(activeCloneJob, false));
        return;
      }
      cloneJobRecoveryInFlightRef.current = true;
      const controller = new AbortController();
      voiceCloneTaskControllerRef.current = controller;
      try {
        const nextJob = activeCloneJob.jobId
          ? await fetchVoiceCloneJobStatus(
              activeCloneJob.jobId,
              backendBaseUrl ? { baseUrl: backendBaseUrl, signal: controller.signal } : { signal: controller.signal }
            )
          : await fetchVoiceCloneJobStatusByRequest(
              requestId,
              backendBaseUrl ? { baseUrl: backendBaseUrl, signal: controller.signal } : { signal: controller.signal }
            );
        if (cancelled) return;
        setErrorMessage('');
        setActiveCloneJob((current) => mergeVoiceCloneRuntimeJobState(nextJob, current || activeCloneJob));
      } catch (error) {
        if (cancelled || isAbortError(error)) {
          return;
        }
        if (
          isVoiceCloneJobNotFoundError(error) &&
          referenceAudio &&
          targetAudio
        ) {
          try {
            if (String(activeCloneJob.jobId || '').trim()) {
              const byRequestJob = await fetchVoiceCloneJobStatusByRequest(
                requestId,
                backendBaseUrl ? { baseUrl: backendBaseUrl, signal: controller.signal } : { signal: controller.signal }
              );
              if (cancelled) return;
              setErrorMessage('');
              setActiveCloneJob((current) => mergeVoiceCloneRuntimeJobState(byRequestJob, current || activeCloneJob));
              return;
            }
          } catch (lookupError) {
            if (cancelled || isAbortError(lookupError)) {
              return;
            }
            if (!isVoiceCloneJobNotFoundError(lookupError)) {
              if (isRetryableVoiceCloneConnectionError(lookupError)) {
                setErrorMessage('Connection interrupted. Your cached clone request will retry automatically.');
                return;
              }
              setIsCloning(false);
              clearVoiceCloneTask();
              setActiveCloneJob(null);
              setErrorMessage(getErrorMessage(lookupError));
              return;
            }
          }
          if (cloneRecoveryRestartedRequestsRef.current.has(requestId)) {
            setErrorMessage('Clone recovery is in progress. Waiting for provider status without creating duplicate jobs.');
            return;
          }
          cloneRecoveryRestartedRequestsRef.current.add(requestId);
          setErrorMessage('Clone recovery is waiting for the existing provider job to reappear. No duplicate render will be created.');
          return;
        }
        if (isRetryableVoiceCloneConnectionError(error)) {
          setErrorMessage('Connection interrupted. Your cached clone request will retry automatically.');
          return;
        }
        setIsCloning(false);
        clearVoiceCloneTask();
        setActiveCloneJob(null);
        setErrorMessage(getErrorMessage(error));
      } finally {
        cloneJobRecoveryInFlightRef.current = false;
        if (voiceCloneTaskControllerRef.current === controller) {
          voiceCloneTaskControllerRef.current = null;
        }
      }
    };

    void syncJob();
    const timer = window.setInterval(() => {
      void syncJob();
    }, 2500); // VOICE_CLONE_JOB_POLL_INTERVAL_MS
    const handleOnline = () => {
      void syncJob();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('online', handleOnline);
    };
  }, [
    activeCloneJob,
    backendBaseUrl,
    clearVoiceCloneTask,
    isCloneWorkspaceHydrated,
    referenceAudio,
    targetAudio,
  ]);

  const handleSubmit = useCallback(async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (cloneSubmitLockRef.current) return;
    cloneSubmitLockRef.current = true;
    if (isCloning || voiceCloneTask || isVoiceCloneCancelling || (activeCloneJob && !isVoiceCloneJobTerminalStatus(activeCloneJob.status))) {
      cloneSubmitLockRef.current = false;
      return;
    }
    if (!isVoiceCloneRuntimeReady) {
      setErrorMessage('Voice Clone runtime is not ready. Wait for readiness, then retry.');
      cloneSubmitLockRef.current = false;
      return;
    }
    if (!referenceAudio || !targetAudio) {
      setErrorMessage('Upload both reference audio and target audio before cloning.');
      cloneSubmitLockRef.current = false;
      return;
    }
    if (!cloneConsentAccepted || !cloneSafetyAccepted) {
      setErrorMessage('Confirm consent and responsible-use attestations before cloning.');
      cloneSubmitLockRef.current = false;
      return;
    }
    const accessBlockMessage = getVoiceCloneAccessBlockMessage();
    if (accessBlockMessage) {
      setErrorMessage(accessBlockMessage);
      cloneSubmitLockRef.current = false;
      return;
    }

    const requestId = makeRequestId();
    handledTerminalCloneRequestRef.current = '';
    setIsCloning(true);
    setErrorMessage('');
    setResult(null);
    setActiveCloneJob({
      requestId,
      kind: 'voice_clone',
      status: 'starting',
    });
    const controller = startVoiceCloneTask(
      'clone',
      8,
      'Validating input',
      'Checking the root request, consent, and runtime readiness.'
    );
    const ensureTaskActive = (): void => {
      if (controller.signal.aborted) {
        throw new DOMException('The operation was aborted.', 'AbortError');
      }
    };

    try {
      ensureTaskActive();
      updateVoiceCloneTask({
        progress: 16,
        stage: 'Preparing reconnect-safe request',
        detail: 'Encoding the current inputs so the backend can restore the clone after refresh or connection loss.',
      });
      const job = await submitCloneJob(requestId, controller.signal);
      ensureTaskActive();
      setErrorMessage('');
      setActiveCloneJob(
        normalizeVoiceCloneJobRuntimeState(job) || {
          requestId,
          ...(String(job.jobId || '').trim() ? { jobId: String(job.jobId || '').trim() } : {}),
          kind: 'voice_clone',
          status: String(job.status || '').trim() || 'queued',
        }
      );
    } catch (error) {
      if (!mountedRef.current) return;
      if (isAbortError(error)) {
        setActiveCloneJob(null);
        setIsCloning(false);
        clearVoiceCloneTask();
        setErrorMessage('Cloning cancelled.');
        return;
      }
      if (isRetryableVoiceCloneConnectionError(error)) {
        setErrorMessage('Connection interrupted. Your cached clone request will retry automatically.');
        return;
      }
      setActiveCloneJob(null);
      setIsCloning(false);
      clearVoiceCloneTask();
      setErrorMessage(getErrorMessage(error));
    } finally {
      cloneSubmitLockRef.current = false;
    }
  }, [
    clearVoiceCloneTask,
    cloneConsentAccepted,
    cloneSafetyAccepted,
    getVoiceCloneAccessBlockMessage,
    isVoiceCloneRuntimeReady,
    isCloning,
    voiceCloneTask,
    isVoiceCloneCancelling,
    activeCloneJob,
    referenceAudio,
    startVoiceCloneTask,
    submitCloneJob,
    targetAudio,
    updateVoiceCloneTask,
  ]);

  return {
    isCloning,
    voiceCloneTask,
    isVoiceCloneCancelling,
    errorMessage,
    result,
    activeCloneJob,
    setErrorMessage,
    setResult,
    setActiveCloneJob,
    clearResult,
    handleSubmit,
    cancelVoiceCloneTask,
    startVoiceCloneTask,
    updateVoiceCloneTask,
    clearVoiceCloneTask,
  };
};
