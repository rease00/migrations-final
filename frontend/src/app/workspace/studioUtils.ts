import { StudioQueueItem, StudioSingleInflightGenerationLedger, GenerationSettings, ActiveTtsEngineKey, VoiceOption } from '@/types';
import { SelectedEngineTelemetry, STUDIO_CUSTOM_MUSIC_TRACK_ID } from './studioTypes';
import { resolveEngineToken, normalizeEngineToken } from '@/shared/workspace/mainAppHelpers';
import { normalizeSpeakerMapKey } from './mainAppHelpers';

export { resolveEngineToken, normalizeEngineToken };

export const createSynthesisTraceId = (): string =>
  `tr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

export const SIMULATED_GENERATION_TICK_MS = 250;

import { sanitizeUiText } from '@/shared/ui/terminology';
import { RUNTIME_AUTO_SELECT_SESSION_FLAG, FRONTEND_PROXY_POLICY_PATTERNS, RESTRICTED_COPY_PATTERNS, RUNTIME_EXPLICIT_PERMISSION_SIGNAL_PATTERNS, AUTH_OR_PROFILE_SIGNAL_PATTERNS, BILLING_OR_QUOTA_SIGNAL_PATTERNS, DEFAULT_SETTINGS, ENGINE_ORDER, RETRYABLE_GENERATION_STATUS_CODES, RETRYABLE_GENERATION_TOKENS, NON_RETRYABLE_GENERATION_TOKENS } from './studioTypes';
import type { EngineRuntimeState, EngineRuntimeStatus } from './studioTypes';
import { STUDIO_SPEECH_GAIN_MAX, STUDIO_SPEECH_GAIN_MIN } from './mainAppHelpers';
import { MUSIC_TRACKS } from '@/constants';
import { STORAGE_KEYS } from '@/shared/storage/keys';
import { readStorageJson, readStorageString, writeStorageJson, writeStorageString, removeStorageKey } from '@/shared/storage/localStore';
import { normalizeAssistantProviderControlsEnabled, normalizePreferUserGeminiKey } from '@/shared/settings/assistantProvider';
import { normalizeEmotionTag, resolveStudioMusicGain, resolveStudioSpeechGain } from './mainAppHelpers';

export const findFirstRecoverableStudioQueueItem = (items: StudioQueueItem[]): StudioQueueItem | null => (
  [...items]
    .sort((left, right) => left.order - right.order)
    .find((item) => item.status === 'failed' || item.status === 'cancelled') || null
);

export const hasRecoverableSingleInflightGenerationState = (
  value: Pick<StudioSingleInflightGenerationLedger, 'requestId' | 'jobId'> | null | undefined
): boolean => {
  const requestId = String(value?.requestId || '').trim();
  const jobId = String(value?.jobId || '').trim();
  return Boolean(requestId || jobId);
};

export const normalizeStudioGenerationLedgerText = (value: string): string => (
  String(value || '').replace(/\s+/g, ' ').trim()
);

export const shouldResumeSingleGenerationFromLedger = (
  currentText: string,
  ledger: Pick<StudioSingleInflightGenerationLedger, 'requestId' | 'jobId' | 'textSnapshot'> | null | undefined
): boolean => {
  if (!hasRecoverableSingleInflightGenerationState(ledger)) return false;
  const normalizedLedgerText = normalizeStudioGenerationLedgerText(String(ledger?.textSnapshot || ''));
  if (!normalizedLedgerText) return true;
  const normalizedCurrentText = normalizeStudioGenerationLedgerText(currentText);
  if (!normalizedCurrentText) return true;
  return normalizedCurrentText === normalizedLedgerText;
};

export const isFalseFrontendOnlyRuntimeRestriction = (input: {
  rawMessage?: unknown;
  publicMessage?: unknown;
}): boolean => {
  const raw = String(input.rawMessage || '').trim().toLowerCase();
  const publicCopy = String(input.publicMessage || '').trim().toLowerCase();
  if (!raw && !publicCopy) return false;

  if (FRONTEND_PROXY_POLICY_PATTERNS.some((token) => raw.includes(token))) {
    return true;
  }

  const hasRestrictedCopy = RESTRICTED_COPY_PATTERNS.some((token) => (
    raw.includes(token) || publicCopy.includes(token)
  ));
  if (!hasRestrictedCopy) return false;

  if (RUNTIME_EXPLICIT_PERMISSION_SIGNAL_PATTERNS.some((token) => raw.includes(token))) {
    return false;
  }
  if (AUTH_OR_PROFILE_SIGNAL_PATTERNS.some((token) => raw.includes(token))) {
    return false;
  }
  if (BILLING_OR_QUOTA_SIGNAL_PATTERNS.some((token) => raw.includes(token))) {
    return false;
  }
  return true;
};

export const buildVoiceSampleSingleFlightKey = (
  voiceId: string,
  engine: GenerationSettings['engine'] = 'PRIME'
): string => {
  const normalizedEngine = resolveEngineToken(engine);
  const normalizedVoiceId = String(voiceId || '').trim();
  return `${normalizedEngine}:${normalizedVoiceId}`;
};

export const normalizeStoredSingleInflightGenerationLedger = (
  value: unknown
): StudioSingleInflightGenerationLedger | null => {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<StudioSingleInflightGenerationLedger>;
  if (candidate.mode !== 'single') return null;
  const requestId = String(candidate.requestId || '').trim();
  const jobId = String(candidate.jobId || '').trim();
  if (!hasRecoverableSingleInflightGenerationState({ requestId, jobId })) return null;
  const textSnapshot = String(candidate.textSnapshot || '');
  const startedAtMs = Number(candidate.startedAtMs || 0);
  return {
    mode: 'single',
    ...(requestId ? { requestId } : {}),
    ...(jobId ? { jobId } : {}),
    textSnapshot,
    startedAtMs: Number.isFinite(startedAtMs) && startedAtMs > 0 ? startedAtMs : Date.now(),
  };
};

export const readBooleanEnv = (value: unknown, fallback: boolean): boolean => {
  const normalized = String(value || '').trim().toLowerCase();
  if (!normalized) return fallback;
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return fallback;
};

export const normalizeSpeakerVcReferenceMap = (value: unknown): Record<string, any> => {
  if (!value || typeof value !== 'object') return {};
  const next: Record<string, any> = {};
  Object.entries(value as Record<string, unknown>).forEach(([rawKey, rawValue]) => {
    const speakerKey = normalizeSpeakerMapKey(String(rawKey || '').trim());
    if (!speakerKey || !rawValue || typeof rawValue !== 'object') return;
    const payload = rawValue as Record<string, unknown>;
    const referenceAudioUrl = String(payload.referenceAudioUrl || '').trim();
    if (!referenceAudioUrl) return;
    next[speakerKey] = {
      referenceArtifactId: String(payload.referenceArtifactId || '').trim() || undefined,
      referenceAudioUrl,
      referenceAudioName: String(payload.referenceAudioName || 'reference.wav').trim() || 'reference.wav',
      sourceVoiceId: String(payload.sourceVoiceId || '').trim(),
      sourceVoiceName: String(payload.sourceVoiceName || '').trim(),
      sourceVoiceEngine: String(payload.sourceVoiceEngine || '').trim(),
      consumedVcUnits: Math.max(0, Number(payload.consumedVcUnits || 0)),
      updatedAt: Math.max(0, Number(payload.updatedAt || Date.now())),
    };
    if (Object.keys(next).length >= 64) return;
  });
  return next;
};

export const hasSpeakerVcReferencePayloadShape = (value: unknown): boolean => {
  if (!value || typeof value !== 'object') return false;
  return Object.values(value as Record<string, unknown>).some((entry) => {
    if (!entry || typeof entry !== 'object') return false;
    return typeof (entry as Record<string, unknown>).referenceAudioUrl === 'string';
  });
};

export const hasRuntimeAutoSelectSessionRun = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(RUNTIME_AUTO_SELECT_SESSION_FLAG) === '1';
  } catch {
    return false;
  }
};

export const markRuntimeAutoSelectSessionRun = (): void => {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(RUNTIME_AUTO_SELECT_SESSION_FLAG, '1');
  } catch {
    // no-op
  }
};

export const clearRuntimeAutoSelectSessionRun = (): void => {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(RUNTIME_AUTO_SELECT_SESSION_FLAG);
  } catch {
    // no-op
  }
};

export const createDevSessionId = (): string =>
  `vf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

export const shouldRetryTransientGenerationError = (errorLike: unknown): boolean => {
  const candidate = errorLike as {
    detail?: Record<string, unknown>;
    cause?: { status?: number; statusCode?: number };
    status?: number;
    statusCode?: number;
    message?: string;
  };
  const detail = (candidate?.detail && typeof candidate.detail === 'object')
    ? candidate.detail
    : {};
  if (detail.retryable === true) return true;

  const statusCode = Number(
    candidate?.statusCode
    || candidate?.status
    || candidate?.cause?.statusCode
    || candidate?.cause?.status
    || detail.statusCode
    || 0
  );
  if (RETRYABLE_GENERATION_STATUS_CODES.has(statusCode)) return true;
  if (statusCode >= 400 && statusCode < 500) return false;

  const combined = sanitizeUiText(
    [
      candidate?.message,
      detail.code,
      detail.reason,
      detail.message,
      detail.error,
      detail.errorCode,
      detail.classification,
    ]
      .map((value) => String(value || '').trim())
      .filter((value) => value.length > 0)
      .join(' ')
      .toLowerCase()
  );
  if (!combined) return false;
  if (NON_RETRYABLE_GENERATION_TOKENS.some((token) => combined.includes(token))) {
    return false;
  }
  return RETRYABLE_GENERATION_TOKENS.some((token) => combined.includes(token));
};

export const createAbortError = (): Error => {
  const error = new Error('Operation aborted');
  error.name = 'AbortError';
  return error;
};

export const throwIfSignalAborted = (signal?: AbortSignal): void => {
  if (signal?.aborted) {
    throw createAbortError();
  }
};

export const waitForAbortableDelay = (delayMs: number, signal?: AbortSignal): Promise<void> => {
  const safeDelayMs = Math.max(0, Math.floor(Number(delayMs || 0)));
  throwIfSignalAborted(signal);
  return new Promise<void>((resolve, reject) => {
    const timerId = window.setTimeout(() => {
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
      resolve();
    }, safeDelayMs);
    const onAbort = () => {
      window.clearTimeout(timerId);
      signal?.removeEventListener('abort', onAbort);
      reject(createAbortError());
    };
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
};

export const awaitAbortablePromise = async <T,>(promise: Promise<T>, signal?: AbortSignal): Promise<T> => {
  if (!signal) return promise;
  throwIfSignalAborted(signal);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(createAbortError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', onAbort);
    });
  });
};

export const createSelectedEngineTelemetry = (
  overrides: Partial<SelectedEngineTelemetry> = {}
): SelectedEngineTelemetry => ({
  kind: 'pending',
  label: 'Pending',
  detail: 'Latency probe pending.',
  latencyMs: null,
  measuredAtMs: 0,
  samples: [],
  ...overrides,
});

export const createInitialSelectedEngineTelemetry = (): Record<ActiveTtsEngineKey, SelectedEngineTelemetry> => ({
  PRIME: createSelectedEngineTelemetry(),
  VECTOR: createSelectedEngineTelemetry(),
});

const ENGINE_RUNTIME_STATE_SET: ReadonlySet<string> = new Set([
  'checking',
  'starting',
  'warming',
  'online',
  'offline',
  'not_configured',
  'standby',
]);

export const normalizeEngineRuntimeState = (
  rawState: unknown,
  fallback: EngineRuntimeState = 'offline'
): EngineRuntimeState => {
  const token = String(rawState || '').trim().toLowerCase() as EngineRuntimeState;
  return (ENGINE_RUNTIME_STATE_SET as ReadonlySet<string>).has(token) ? token : fallback;
};

export const cleanRuntimeMetadataField = (value: unknown): string => String(value || '').trim();

export const mergeRuntimeStatus = (
  current: EngineRuntimeStatus | undefined,
  patch: Partial<EngineRuntimeStatus>
): EngineRuntimeStatus => {
  const state = patch.state ?? current?.state ?? 'offline';
  const detail = sanitizeUiText(String(patch.detail ?? current?.detail ?? 'Runtime status updated.')) || 'Runtime status updated.';
  return {
    state: state as EngineRuntimeState,
    detail,
    provider: cleanRuntimeMetadataField(patch.provider ?? current?.provider),
    lane: cleanRuntimeMetadataField(patch.lane ?? current?.lane),
    selectedRegion: cleanRuntimeMetadataField(patch.selectedRegion ?? current?.selectedRegion),
    modelId: cleanRuntimeMetadataField(patch.modelId ?? current?.modelId),
    runtimeUrl: cleanRuntimeMetadataField(patch.runtimeUrl ?? current?.runtimeUrl),
    healthUrl: cleanRuntimeMetadataField(patch.healthUrl ?? current?.healthUrl),
    cloudTtsLocation: cleanRuntimeMetadataField(patch.cloudTtsLocation ?? current?.cloudTtsLocation),
    vertexLocation: cleanRuntimeMetadataField(patch.vertexLocation ?? current?.vertexLocation),
    regionHint: cleanRuntimeMetadataField(patch.regionHint ?? current?.regionHint),
    regionSource: cleanRuntimeMetadataField(patch.regionSource ?? current?.regionSource),
  };
};

export const normalizeServiceSetting = (value: unknown, fallback: string): string => (
  typeof value === 'string' && value.trim() ? value.trim() : fallback
);

export const normalizeSettings = (input: unknown): GenerationSettings => {
  const value = (input && typeof input === 'object') ? input as Record<string, any> : {};
  const engine = normalizeEngineToken(value.engine, DEFAULT_SETTINGS.engine);
  const defaultVoice = DEFAULT_SETTINGS.voiceId;
  const rawMusicTrackId = typeof value.musicTrackId === 'string'
    ? value.musicTrackId.trim()
    : DEFAULT_SETTINGS.musicTrackId;
  const hasBuiltInMusicTrack = MUSIC_TRACKS.some((track) => track.id === rawMusicTrackId);
  const normalizedMusicTrackId = (
    rawMusicTrackId === STUDIO_CUSTOM_MUSIC_TRACK_ID || hasBuiltInMusicTrack
  )
    ? rawMusicTrackId
    : DEFAULT_SETTINGS.musicTrackId;
  const normalized: GenerationSettings = {
    ...DEFAULT_SETTINGS,
    ...value,
    engine,
    voiceId: typeof value.voiceId === 'string' && value.voiceId.trim() ? value.voiceId : defaultVoice,
    speed: typeof value.speed === 'number' ? value.speed : DEFAULT_SETTINGS.speed,
    pitch: value.pitch === 'Low' || value.pitch === 'Medium' || value.pitch === 'High' ? value.pitch : DEFAULT_SETTINGS.pitch,
    language: typeof value.language === 'string' && value.language.trim() ? value.language : DEFAULT_SETTINGS.language,
    emotion: normalizeEmotionTag(String(value.emotion || '')) || (typeof value.emotion === 'string' && value.emotion.trim() ? value.emotion : DEFAULT_SETTINGS.emotion),
    helperProvider: 'GEMINI',
    assistantProviderControlsEnabled: normalizeAssistantProviderControlsEnabled(
      value.assistantProviderControlsEnabled,
      DEFAULT_SETTINGS.assistantProviderControlsEnabled !== false,
    ),
    preferUserGeminiKey: normalizePreferUserGeminiKey(
      value.preferUserGeminiKey,
      DEFAULT_SETTINGS.preferUserGeminiKey === true,
    ),
    geminiApiKey: typeof value.geminiApiKey === 'string' ? value.geminiApiKey.trim() : DEFAULT_SETTINGS.geminiApiKey,
    perplexityApiKey: typeof value.perplexityApiKey === 'string' ? value.perplexityApiKey.trim() : DEFAULT_SETTINGS.perplexityApiKey,
    localLlmUrl: typeof value.localLlmUrl === 'string' && value.localLlmUrl.trim() ? value.localLlmUrl.trim() : DEFAULT_SETTINGS.localLlmUrl,
    speakerMapping: (value.speakerMapping && typeof value.speakerMapping === 'object') ? value.speakerMapping : {},
    style: typeof value.style === 'string' ? value.style : DEFAULT_SETTINGS.style,
    emotionRefId: typeof value.emotionRefId === 'string' ? value.emotionRefId : DEFAULT_SETTINGS.emotionRefId,
    emotionStrength: typeof value.emotionStrength === 'number' ? value.emotionStrength : DEFAULT_SETTINGS.emotionStrength,
    musicTrackId: normalizedMusicTrackId,
    musicVolume: resolveStudioMusicGain(value.musicVolume),
    speechVolume: resolveStudioSpeechGain(value.speechVolume),
    useModelSourceSeparation: typeof value.useModelSourceSeparation === 'boolean'
      ? value.useModelSourceSeparation
      : DEFAULT_SETTINGS.useModelSourceSeparation,
    preserveDubVoiceTone: typeof value.preserveDubVoiceTone === 'boolean'
      ? value.preserveDubVoiceTone
      : DEFAULT_SETTINGS.preserveDubVoiceTone,
  uiMotionLevel:
    value.uiMotionLevel === 'off' || value.uiMotionLevel === 'balanced' || value.uiMotionLevel === 'rich'
      ? value.uiMotionLevel
    : (DEFAULT_SETTINGS.uiMotionLevel || 'rich'),
    multiSpeakerEnabled: typeof value.multiSpeakerEnabled === 'boolean'
      ? value.multiSpeakerEnabled
      : DEFAULT_SETTINGS.multiSpeakerEnabled,
    backendApiKey: typeof value.backendApiKey === 'string' ? value.backendApiKey.trim() : DEFAULT_SETTINGS.backendApiKey,
    voiceModel: typeof value.voiceModel === 'string' ? value.voiceModel : DEFAULT_SETTINGS.voiceModel,
    geminiTtsServiceUrl: normalizeServiceSetting(value.geminiTtsServiceUrl, DEFAULT_SETTINGS.geminiTtsServiceUrl || FALLBACK_RUNTIME_URLS.PRIME),
    autoPlayGeneratedAudio: typeof value.autoPlayGeneratedAudio === 'boolean'
      ? value.autoPlayGeneratedAudio
      : (DEFAULT_SETTINGS.autoPlayGeneratedAudio !== false),
  };

  const validVoiceIds = new Set([
    ...MUSIC_TRACKS.map(v => v.id || ''),
    ...VOICES.map(v => v.id),
    ...((value.clonedVoices || []) as any[]).map(v => v?.id).filter(Boolean),
  ]);

  if (!validVoiceIds.has(normalized.voiceId)) {
    normalized.voiceId = defaultVoice;
  }

  return normalized as any;
};

import { VOICES } from '@/constants';

export const stripSensitiveSettingsForStorage = (value: GenerationSettings): GenerationSettings => ({
  ...value,
  geminiApiKey: '',
  perplexityApiKey: '',
  backendApiKey: '',
  preferUserGeminiKey: false,
});

export const formatGenerationDuration = (ms: number): string => {
  const safeMs = Math.max(0, Math.floor(Number(ms) || 0));
  const totalSeconds = Math.round(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
};

export const describeStudioDirectorModeState = (value: Record<string, boolean>): string => {
  const activeLabels = STUDIO_DIRECTOR_OPTION_ITEMS
    .filter((item) => value[item.key])
    .map((item) => item.label);
  return activeLabels.length > 0 ? activeLabels.join(' + ') : 'Default';
};

import { STUDIO_DIRECTOR_OPTION_ITEMS } from './studioTypes';
import { FALLBACK_RUNTIME_URLS } from './studioTypes';