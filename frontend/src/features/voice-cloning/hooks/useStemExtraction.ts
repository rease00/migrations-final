import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { getSharedAudioContext } from '@/shared/audio/audioContext';
import { audioBufferToWav } from '@/shared/audio/wav';
import { globalStreamPool } from '@/shared/audio/streamUrlPool';
import {
  separateVoiceAndBackgroundWithDemucs,
} from '../api';
import { isAbortError } from '../voiceCloneConsent';
import { resolveVoiceClonePlayableAudioUrlWithFallback } from '../audio';
import {
  buildVoiceCloneStemSeparationRequest,
  getVoiceCloneStemExtractionMaxBytes,
  isFullDurationTrimRange,
} from '../stemSeparation';
import {
  type VoiceCloneTaskState,
  type StemExtractionResultState,
  type TrimmedStemExtractionResultState,
  type TrimmedSourceMixState,
  type VoiceCloneTaskKind,
} from '../voiceCloneTypes';
import {
  clampProgress,
  makeRequestId,
  buildVoiceCloneTaskState,
  getErrorMessage,
} from './useVoiceCloning';

const TRIM_DURATION_EPSILON = 0.001;
const MAX_STEM_EXTRACTION_SOURCE_BYTES = getVoiceCloneStemExtractionMaxBytes();

export const measureAudioDurationSecPrecise = async (file: File): Promise<number> => {
  try {
    const context = getSharedAudioContext();
    const bytes = await file.arrayBuffer();
    const audioBuffer = await context.decodeAudioData(bytes.slice(0));
    const duration = Number(audioBuffer?.duration || 0);
    if (Number.isFinite(duration) && duration > 0) {
      return duration;
    }
  } catch {
    // Fall back to the minimum duration unit when duration detection fails.
  }
  return 1;
};

export const toStemFallbackBaseName = (inputName: string): string => {
  const safeName = String(inputName || '').trim();
  if (!safeName) return 'source-audio';
  const withoutExt = safeName.replace(/\.[^./\\]+$/, '').trim();
  return withoutExt || 'source-audio';
};

export const deriveStemFileName = (artifactName: string | undefined, fallbackName: string): string => {
  const safeArtifactName = String(artifactName || '').trim();
  return safeArtifactName || fallbackName;
};

export const formatTrimSeconds = (seconds: number): string => {
  if (!Number.isFinite(seconds)) return '0';
  const rounded = Math.round(seconds * 1000) / 1000;
  return Number.isInteger(rounded)
    ? String(rounded)
    : String(rounded).replace(/0+$/, '').replace(/\.$/, '');
};

export const splitFileName = (fileName: string): { baseName: string; extension: string } => {
  const safeName = String(fileName || '').trim();
  if (!safeName) {
    return { baseName: 'audio', extension: '.wav' };
  }

  const match = safeName.match(/^(.*?)(\.[^./\\]+)$/);
  if (!match) {
    return { baseName: safeName, extension: '.wav' };
  }

  return {
    baseName: match[1] || 'audio',
    extension: match[2] || '.wav',
  };
};

export const formatTrimLabelForFileName = (seconds: number): string =>
  formatTrimSeconds(seconds).replace(/\./g, 'p');

export const buildTrimmedStemFileName = (fileName: string, startSec: number, endSec: number): string => {
  const { baseName, extension } = splitFileName(fileName);
  return `${baseName}_trim_${formatTrimLabelForFileName(startSec)}s-${formatTrimLabelForFileName(endSec)}s${extension}`;
};

export const validateTrimRange = (
  startValue: string,
  endValue: string,
  maxDurationSec: number
): string => {
  if (!String(startValue || '').trim() || !String(endValue || '').trim()) {
    return 'Trim start and end are both required.';
  }

  const startSec = Number(startValue);
  const endSec = Number(endValue);

  if (!Number.isFinite(startSec) || !Number.isFinite(endSec)) {
    return 'Trim start and end must both be valid numbers.';
  }

  if (startSec < 0 || endSec < 0) {
    return 'Trim start and end must be 0 or greater.';
  }

  if (startSec >= endSec) {
    return 'Trim start must be before trim end.';
  }

  if (!Number.isFinite(maxDurationSec) || maxDurationSec <= 0) {
    return 'Trim validation is unavailable because the stem duration could not be determined.';
  }

  if (startSec > maxDurationSec + TRIM_DURATION_EPSILON) {
    return `Trim start cannot exceed the stem duration of ${formatTrimSeconds(maxDurationSec)} seconds.`;
  }

  if (endSec > maxDurationSec + TRIM_DURATION_EPSILON) {
    return `Trim end cannot exceed the stem duration of ${formatTrimSeconds(maxDurationSec)} seconds.`;
  }

  return '';
};

export const trimAudioBuffer = (
  audioBuffer: AudioBuffer,
  startSec: number,
  endSec: number
): AudioBuffer => {
  const sampleRate = audioBuffer.sampleRate;
  const safeStartSec = Math.max(0, Math.min(startSec, audioBuffer.duration));
  const safeEndSec = Math.max(safeStartSec, Math.min(endSec, audioBuffer.duration));
  const startFrame = Math.max(0, Math.min(audioBuffer.length, Math.floor(safeStartSec * sampleRate)));
  const endFrame = Math.max(startFrame + 1, Math.min(audioBuffer.length, Math.ceil(safeEndSec * sampleRate)));
  const frameCount = endFrame - startFrame;
  if (frameCount <= 0) {
    throw new Error('Trim range produced an empty audio segment.');
  }

  const context = getSharedAudioContext();
  const trimmedBuffer = context.createBuffer(audioBuffer.numberOfChannels, frameCount, sampleRate);

  for (let channel = 0; channel < audioBuffer.numberOfChannels; channel += 1) {
    const sourceChannelData = audioBuffer.getChannelData(channel).subarray(startFrame, endFrame);
    trimmedBuffer.copyToChannel(sourceChannelData, channel, 0);
  }

  return trimmedBuffer;
};

export const trimAudioUrlToBlob = async (audioUrl: string, startSec: number, endSec: number): Promise<Blob> => {
  const safeUrl = String(audioUrl || '').trim();
  if (!safeUrl) {
    throw new Error('Missing audio URL for trim operation.');
  }

  const response = await fetch(safeUrl);
  if (!response.ok) {
    throw new Error(`Unable to load audio for trimming (${response.status} ${response.statusText}).`);
  }

  const context = getSharedAudioContext();
  const bytes = await response.arrayBuffer();
  const audioBuffer = await context.decodeAudioData(bytes.slice(0));
  const trimmedBuffer = trimAudioBuffer(audioBuffer, startSec, endSec);
  return audioBufferToWav(trimmedBuffer);
};

export const trimAudioFileToBlob = async (sourceFile: File, startSec: number, endSec: number): Promise<Blob> => {
  const bytes = await sourceFile.arrayBuffer();
  const context = getSharedAudioContext();
  const audioBuffer = await context.decodeAudioData(bytes.slice(0));
  const trimmedBuffer = trimAudioBuffer(audioBuffer, startSec, endSec);
  return audioBufferToWav(trimmedBuffer);
};

interface UseStemExtractionProps {
  backendBaseUrl?: string;
  sourceMixAudio: File | null;
  refreshEntitlements: () => Promise<void>;
  getVoiceCloneAccessBlockMessage: () => string;
}

export const useStemExtraction = ({
  backendBaseUrl,
  sourceMixAudio,
  refreshEntitlements,
  getVoiceCloneAccessBlockMessage,
}: UseStemExtractionProps) => {
  const [isExtractingStems, setIsExtractingStems] = useState(false);
  const [stemErrorMessage, setStemErrorMessage] = useState('');
  const [stemResult, setStemResult] = useState<StemExtractionResultState | null>(null);
  const [trimmedStemResult, setTrimmedStemResult] = useState<TrimmedStemExtractionResultState | null>(null);
  const [stemTrimStartInput, setStemTrimStartInput] = useState('0');
  const [stemTrimEndInput, setStemTrimEndInput] = useState('');
  const [isTrimmingStems, setIsTrimmingStems] = useState(false);
  const [stemTrimErrorMessage, setStemTrimErrorMessage] = useState('');

  const [sourceMixDurationSec, setSourceMixDurationSec] = useState(0);
  const [sourceTrimStartInput, setSourceTrimStartInput] = useState('0');
  const [sourceTrimEndInput, setSourceTrimEndInput] = useState('');
  const [sourceTrimErrorMessage, setSourceTrimErrorMessage] = useState('');
  const [isTrimmingSource, setIsTrimmingSource] = useState(false);
  const [trimmedSourceMix, setTrimmedSourceMix] = useState<TrimmedSourceMixState | null>(null);

  const [voiceCloneTask, setVoiceCloneTask] = useState<VoiceCloneTaskState | null>(null);
  const voiceCloneTaskControllerRef = useRef<AbortController | null>(null);
  const stemExtractionInFlightRef = useRef<Set<string>>(new Set());
  const stemExtractionRunIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      voiceCloneTaskControllerRef.current?.abort();
      voiceCloneTaskControllerRef.current = null;
      stemExtractionInFlightRef.current.clear();
    };
  }, []);

  const clearStemResult = useCallback(() => {
    setStemErrorMessage('');
    setStemResult(null);
    setTrimmedStemResult(null);
    setStemTrimStartInput('0');
    setStemTrimEndInput('');
    setStemTrimErrorMessage('');
  }, []);

  const clearVoiceCloneTask = useCallback(() => {
    voiceCloneTaskControllerRef.current = null;
    setVoiceCloneTask(null);
  }, []);

  const cancelStemExtraction = useCallback(() => {
    const controller = voiceCloneTaskControllerRef.current;
    if (controller && !controller.signal.aborted) {
      controller.abort();
    }
    voiceCloneTaskControllerRef.current = null;
    setVoiceCloneTask(null);
    setIsExtractingStems(false);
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
    setVoiceCloneTask(buildVoiceCloneTaskState(kind, progress, stage, detail));
    return controller;
  }, []);

  const sourceTrimValidationMessage = useMemo(() => {
    if (!sourceMixAudio || sourceMixDurationSec <= 0) return '';
    return validateTrimRange(sourceTrimStartInput, sourceTrimEndInput, sourceMixDurationSec);
  }, [sourceMixAudio, sourceMixDurationSec, sourceTrimEndInput, sourceTrimStartInput]);

  const stemTrimValidationMessage = useMemo(() => {
    if (!stemResult) return '';
    return validateTrimRange(stemTrimStartInput, stemTrimEndInput, stemResult.durationSec);
  }, [stemResult, stemTrimEndInput, stemTrimStartInput]);

  useEffect(() => {
    let cancelled = false;
    if (!sourceMixAudio) {
      setSourceMixDurationSec(0);
      setSourceTrimStartInput('0');
      setSourceTrimEndInput('');
      setSourceTrimErrorMessage('');
      setTrimmedSourceMix(null);
      return () => {
        cancelled = true;
      };
    }

    setSourceTrimStartInput('0');
    setSourceTrimEndInput('');
    setSourceTrimErrorMessage('');
    setTrimmedSourceMix(null);
    void measureAudioDurationSecPrecise(sourceMixAudio)
      .then((duration) => {
        if (cancelled) return;
        const safeDuration = Math.max(0.01, Number(duration || 0));
        setSourceMixDurationSec(safeDuration);
        setSourceTrimEndInput(formatTrimSeconds(safeDuration));
      })
      .catch(() => {
        if (cancelled) return;
        setSourceMixDurationSec(0);
        setSourceTrimEndInput('');
      });

    return () => {
      cancelled = true;
    };
  }, [sourceMixAudio]);

  useEffect(() => {
    if (!stemResult) {
      setStemTrimStartInput('0');
      setStemTrimEndInput('');
      setTrimmedStemResult(null);
      return;
    }

    setStemTrimStartInput('0');
    setStemTrimEndInput(formatTrimSeconds(stemResult.durationSec));
    setTrimmedStemResult(null);
    setStemTrimErrorMessage('');
  }, [stemResult]);

  const handleApplySourceTrim = useCallback(async () => {
    if (!sourceMixAudio) {
      setSourceTrimErrorMessage('Upload source mix audio before applying trim.');
      return;
    }

    const validationMessage = validateTrimRange(
      sourceTrimStartInput,
      sourceTrimEndInput,
      sourceMixDurationSec
    );
    if (validationMessage) {
      setSourceTrimErrorMessage(validationMessage);
      return;
    }

    const startSec = Number(sourceTrimStartInput);
    const endSec = Number(sourceTrimEndInput);
    if (isFullDurationTrimRange(startSec, endSec, sourceMixDurationSec)) {
      setTrimmedSourceMix((previous) => {
        if (previous?.previewUrl.startsWith('blob:')) {
          globalStreamPool.release(previous.previewUrl);
        }
        return null;
      });
      setSourceTrimErrorMessage('');
      return;
    }
    setIsTrimmingSource(true);
    setSourceTrimErrorMessage('');
    try {
      const trimmedBlob = await trimAudioFileToBlob(sourceMixAudio, startSec, endSec);
      const trimmedPreviewUrl = globalStreamPool.acquire(trimmedBlob, `stem-trim:${trimmedBlob.size}`);
      setTrimmedSourceMix((previous) => {
        if (previous?.previewUrl.startsWith('blob:')) {
          globalStreamPool.release(previous.previewUrl);
        }
        return {
          previewUrl: trimmedPreviewUrl,
          startSec: Math.max(0, startSec),
          endSec: Math.max(startSec, endSec),
        };
      });
    } catch (error) {
      setSourceTrimErrorMessage(getErrorMessage(error));
    } finally {
      setIsTrimmingSource(false);
    }
  }, [sourceMixAudio, sourceMixDurationSec, sourceTrimEndInput, sourceTrimStartInput]);

  const handleExtractStems = useCallback(async (event: React.FormEvent<HTMLFormElement>) => {
    let extractionFingerprint = '';
    let extractionRunId = 0;
    event.preventDefault();
    if (isExtractingStems) return;
    if (!sourceMixAudio) {
      setStemErrorMessage('Upload a source mix before extracting voice and background stems.');
      return;
    }
    if (sourceTrimValidationMessage) {
      setStemErrorMessage(sourceTrimValidationMessage);
      return;
    }

    try {
      const sourceTrimStartSec = Number(sourceTrimStartInput);
      const sourceTrimEndSec = Number(sourceTrimEndInput);
      const hasExplicitSourceTrim = sourceMixDurationSec > 0 && !isFullDurationTrimRange(
        sourceTrimStartSec,
        sourceTrimEndSec,
        sourceMixDurationSec
      );
      const matchesAppliedTrim = Boolean(
        trimmedSourceMix
        && Math.abs(trimmedSourceMix.startSec - sourceTrimStartSec) <= TRIM_DURATION_EPSILON
        && Math.abs(trimmedSourceMix.endSec - sourceTrimEndSec) <= TRIM_DURATION_EPSILON
      );
      if (hasExplicitSourceTrim && !matchesAppliedTrim) {
        setStemErrorMessage('Click "Apply source trim" before extraction to use this source trim range.');
        return;
      }
      const accessBlockMessage = getVoiceCloneAccessBlockMessage();
      if (accessBlockMessage) {
        setStemErrorMessage(accessBlockMessage);
        return;
      }

      if (sourceMixAudio.size > MAX_STEM_EXTRACTION_SOURCE_BYTES) {
        throw new Error(
          `Source upload is ${sourceMixAudio.size / 1024 / 1024} MB. choose a shorter clip so the compressed upload stays under ${MAX_STEM_EXTRACTION_SOURCE_BYTES / 1024 / 1024} MB.`
        );
      }
      const appliedTrimStart = hasExplicitSourceTrim && matchesAppliedTrim ? sourceTrimStartSec : 0;
      const appliedTrimEnd = hasExplicitSourceTrim && matchesAppliedTrim
        ? sourceTrimEndSec
        : Math.max(0, sourceMixDurationSec);
      extractionFingerprint = [
        sourceMixAudio.name,
        sourceMixAudio.size,
        sourceMixAudio.lastModified,
        appliedTrimStart.toFixed(3),
        appliedTrimEnd.toFixed(3),
      ].join(':');
      if (stemExtractionInFlightRef.current.has(extractionFingerprint)) {
        return;
      }
      stemExtractionInFlightRef.current.add(extractionFingerprint);
      extractionRunId = stemExtractionRunIdRef.current + 1;
      stemExtractionRunIdRef.current = extractionRunId;

      setIsExtractingStems(true);
      setStemErrorMessage('');
      setStemResult(null);
      const controller = startVoiceCloneTask(
        'separate',
        10,
        'Validating source mix',
        'Preparing the trimmed source mix and root extraction request.'
      );
      const ensureTaskActive = (): void => {
        if (controller.signal.aborted) {
          throw new DOMException('The operation was aborted.', 'AbortError');
        }
      };

      const requestId = makeRequestId();
      updateVoiceCloneTask({
        progress: 24,
        stage: 'Encoding source mix',
        detail: 'Compressing the mix before sending it to Demucs.',
      });
      const trimRange = hasExplicitSourceTrim && matchesAppliedTrim
        ? {
            startSec: sourceTrimStartSec,
            endSec: sourceTrimEndSec,
          }
        : null;
      const stemRequest = await buildVoiceCloneStemSeparationRequest({
        sourceAudio: sourceMixAudio,
        requestId,
        sourceSeparationModel: 'htdemucs_ft',
        sourceSeparationDevice: 'gpu_preferred',
        trimRange,
      });
      ensureTaskActive();
      updateVoiceCloneTask({
        progress: 48,
        stage: 'Submitting root request',
        detail: 'Waiting for the backend to separate vocals and background.',
      });
      const response = await separateVoiceAndBackgroundWithDemucs(
        stemRequest,
        backendBaseUrl ? { baseUrl: backendBaseUrl, signal: controller.signal } : { signal: controller.signal }
      );
      ensureTaskActive();
      updateVoiceCloneTask({
        progress: 80,
        stage: 'Resolving output previews',
        detail: 'Preparing the vocals and background players.',
      });
      const [vocalsUrl, backgroundUrl] = await Promise.all([
        resolveVoiceClonePlayableAudioUrlWithFallback(
          response.vocalsArtifact?.downloadUrl
            ? { artifact: { downloadUrl: response.vocalsArtifact.downloadUrl } }
            : null,
          String(response.vocalsArtifact?.contentType || 'audio/wav').trim() || 'audio/wav',
          backendBaseUrl ? { backendBaseUrl, signal: controller.signal } : { signal: controller.signal }
        ),
        resolveVoiceClonePlayableAudioUrlWithFallback(
          response.backgroundArtifact?.downloadUrl
            ? { artifact: { downloadUrl: response.backgroundArtifact.downloadUrl } }
            : null,
          String(response.backgroundArtifact?.contentType || 'audio/wav').trim() || 'audio/wav',
          backendBaseUrl ? { backendBaseUrl, signal: controller.signal } : { signal: controller.signal }
        ),
      ]);
      ensureTaskActive();
      if (!vocalsUrl || !backgroundUrl) {
        throw new Error('Demucs separation completed but no download artifacts were returned.');
      }
      updateVoiceCloneTask({
        progress: 92,
        stage: 'Finalizing stems',
        detail: 'Measuring duration and preparing the output cards.',
      });
      const durationSecFromRuntime = Number(response.runtime?.sourceSeparation?.durationSec || 0);
      const fallbackDurationSec = (hasExplicitSourceTrim && matchesAppliedTrim)
        ? Math.max(0.01, sourceTrimEndSec - sourceTrimStartSec)
        : await measureAudioDurationSecPrecise(sourceMixAudio);
      ensureTaskActive();
      const durationSec = durationSecFromRuntime > 0
        ? durationSecFromRuntime
        : fallbackDurationSec;
      const consumedVcUnits = Math.max(
        0,
        Number(response.consumedVcUnits ?? response.vcBilling?.consumedUnits ?? 0)
      );
      const runtimeRateVcPerMin = Math.max(0.000001, Number(response.vcBilling?.rateVcUnitsPerMin || 1));
      const runtimeRateInrPerMin = Math.max(0, Number(response.vcBilling?.rateInrPerMin || 1));
      const inferredChargedInr = consumedVcUnits > 0
        ? (consumedVcUnits / runtimeRateVcPerMin) * runtimeRateInrPerMin
        : 0;
      const chargedInrFromResponse = Number(response.vcBilling?.chargedInr);
      const chargedInr = Math.max(
        0,
        Number.isFinite(chargedInrFromResponse) && chargedInrFromResponse > 0
          ? chargedInrFromResponse
          : inferredChargedInr
      );
      if (extractionRunId !== stemExtractionRunIdRef.current) {
        return;
      }
      const sourceBaseName = toStemFallbackBaseName(sourceMixAudio.name);
      setStemResult({
        vocalsPreviewUrl: vocalsUrl,
        vocalsDownloadUrl: vocalsUrl,
        vocalsFileName: deriveStemFileName(
          response.vocalsArtifact?.fileName,
          `${sourceBaseName}_vocals.wav`
        ),
        backgroundPreviewUrl: backgroundUrl,
        backgroundDownloadUrl: backgroundUrl,
        backgroundFileName: deriveStemFileName(
          response.backgroundArtifact?.fileName,
          `${sourceBaseName}_background.wav`
        ),
        durationSec,
        consumedVcUnits,
        chargedInr,
      });
      setTrimmedStemResult(null);
      void refreshEntitlements().catch(() => undefined);
    } catch (error) {
      if (!mountedRef.current) return;
      if (extractionRunId > 0 && extractionRunId !== stemExtractionRunIdRef.current) {
        return;
      }
      if (isAbortError(error)) {
        setStemErrorMessage('Stem extraction cancelled.');
      } else {
        setStemErrorMessage(getErrorMessage(error));
      }
    } finally {
      if (extractionFingerprint) {
        stemExtractionInFlightRef.current.delete(extractionFingerprint);
      }
      if (!mountedRef.current) return;
      if (extractionRunId === 0 || extractionRunId === stemExtractionRunIdRef.current) {
        setIsExtractingStems(false);
        clearVoiceCloneTask();
      }
    }
  }, [
    backendBaseUrl,
    getVoiceCloneAccessBlockMessage,
    isExtractingStems,
    refreshEntitlements,
    sourceMixAudio,
    sourceMixDurationSec,
    sourceTrimEndInput,
    sourceTrimStartInput,
    sourceTrimValidationMessage,
    trimmedSourceMix,
  ]);

  const handleApplyStemTrim = useCallback(async () => {
    if (!stemResult) {
      setStemTrimErrorMessage('Extract stems before applying trim.');
      return;
    }

    const validationMessage = validateTrimRange(
      stemTrimStartInput,
      stemTrimEndInput,
      stemResult.durationSec
    );
    if (validationMessage) {
      setStemTrimErrorMessage(validationMessage);
      return;
    }

    const startSec = Number(stemTrimStartInput);
    const endSec = Number(stemTrimEndInput);

    setIsTrimmingStems(true);
    setStemTrimErrorMessage('');

    try {
      const [vocalsBlob, backgroundBlob] = await Promise.all([
        trimAudioUrlToBlob(stemResult.vocalsDownloadUrl, startSec, endSec),
        trimAudioUrlToBlob(stemResult.backgroundDownloadUrl, startSec, endSec),
      ]);
      const vocalsTrimmedUrl = globalStreamPool.acquire(vocalsBlob, `stem-vocals:${vocalsBlob.size}`);
      const backgroundTrimmedUrl = globalStreamPool.acquire(backgroundBlob, `stem-bg:${backgroundBlob.size}`);
      const trimmedFileNameStart = Math.max(0, startSec);
      const trimmedFileNameEnd = Math.max(trimmedFileNameStart, endSec);

      setTrimmedStemResult({
        vocalsPreviewUrl: vocalsTrimmedUrl,
        vocalsDownloadUrl: vocalsTrimmedUrl,
        vocalsFileName: buildTrimmedStemFileName(
          stemResult.vocalsFileName,
          trimmedFileNameStart,
          trimmedFileNameEnd
        ),
        backgroundPreviewUrl: backgroundTrimmedUrl,
        backgroundDownloadUrl: backgroundTrimmedUrl,
        backgroundFileName: buildTrimmedStemFileName(
          stemResult.backgroundFileName,
          trimmedFileNameStart,
          trimmedFileNameEnd
        ),
        startSec: trimmedFileNameStart,
        endSec: trimmedFileNameEnd,
      });
    } catch (error) {
      setStemTrimErrorMessage(getErrorMessage(error));
    } finally {
      setIsTrimmingStems(false);
    }
  }, [stemResult, stemTrimEndInput, stemTrimStartInput]);

  return {
    isExtractingStems,
    stemErrorMessage,
    stemResult,
    trimmedStemResult,
    stemTrimStartInput,
    stemTrimEndInput,
    isTrimmingStems,
    stemTrimErrorMessage,
    sourceMixDurationSec,
    sourceTrimStartInput,
    sourceTrimEndInput,
    sourceTrimErrorMessage,
    isTrimmingSource,
    trimmedSourceMix,
    voiceCloneTask,
    setStemErrorMessage,
    setStemTrimStartInput,
    setStemTrimEndInput,
    setSourceTrimStartInput,
    setSourceTrimEndInput,
    setSourceTrimErrorMessage,
    handleApplySourceTrim,
    handleExtractStems,
    handleApplyStemTrim,
    clearStemResult,
    clearVoiceCloneTask,
    cancelStemExtraction,
  };
};
