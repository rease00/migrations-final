export type StudioDirectorOptionKey = 'expressiveEmotion' | 'autoRewrite';
export type StudioDirectorModeState = Record<StudioDirectorOptionKey, boolean>;
export interface StudioDirectorPreviewState {
  sourceText: string;
  previewText: string;
  castNames: string[];
  mood?: string;
  modeLabel: string;
  patchedLineCount: number;
}

export type VoiceSampleSource = {
  url: string;
  needsCleanup: boolean;
};

export type VoiceSampleCacheEntry = {
  source?: VoiceSampleSource;
  inFlight?: Promise<VoiceSampleSource>;
};

export const DEFAULT_STUDIO_DIRECTOR_MODE_STATE: StudioDirectorModeState = {
  expressiveEmotion: false,
  autoRewrite: false,
};

import { parseMultiSpeakerScript } from './mainAppHelpers';
export const EMPTY_PARSED_STUDIO_SCRIPT = parseMultiSpeakerScript('');

export const STUDIO_DIRECTOR_OPTION_ITEMS: Array<{
  key: StudioDirectorOptionKey;
  label: string;
  compactLabel: string;
  title: string;
}> = [
  {
    key: 'expressiveEmotion',
    label: 'Expressive Emotion',
    compactLabel: 'Expressive',
    title: 'Use stronger, more vivid emotion labels when the source supports them.',
  },
  {
    key: 'autoRewrite',
    label: 'Auto',
    compactLabel: 'Auto',
    title: 'Rewrite the same script into the cleaner AI Director pass shown in the preview while preserving meaning.',
  },
];

import { type GenerationSettings } from '@/types';
import { type ActiveTtsEngineKey } from '@/types';
import { type StudioQueueItem } from '@/types';
import { type StudioSingleInflightGenerationLedger } from '@/types';
import { type ClonedVoice } from '@/types';
import { type VoiceOption } from '@/types';
import { type StudioEditorMode } from '@/types';
import { type EngineRuntimeUiState, type EngineRuntimeUiStatus, type EngineRuntimeMetadata } from '@/shared/runtime/runtimeStatusMapping';
import { type UiBrandThemeId } from '@/shared/theme/brandThemes';

export type UiTheme = 'light' | 'dark' | 'system';
export type UiMotionLevel = 'off' | 'balanced' | 'rich';
export type EngineRuntimeState = EngineRuntimeUiState;
export type EngineRuntimeStatus = EngineRuntimeUiStatus;
export type SelectedEngineTelemetryKind = 'pending' | 'network' | 'local' | 'error';

export interface SelectedEngineTelemetry {
  kind: SelectedEngineTelemetryKind;
  label: string;
  detail: string;
  latencyMs: number | null;
  measuredAtMs: number;
  samples: number[];
}

export type VoiceLanguageBucket = 'hi' | 'en' | 'other' | 'multi';
export type HealthSeverity = 'ok' | 'warn' | 'error';
export type AssistantApplyMode = 'replace' | 'append';
export type StudioGenerateSpeechOptions = {
  context?: 'studio' | 'preview' | 'asyncJob';
  preferLiveChunks?: boolean;
  requestId?: string;
  traceId?: string;
  speakerVcReferenceMap?: Record<string, SpeakerVcReference>;
};
export type VoiceCloneTarget = {
  speakerName: string | undefined;
  characterId: string | undefined;
  voiceId: string;
  sourceVoiceLabel: string;
  sourceVoiceEngine: string;
  sourceVoiceUrl: string;
  sourceVoiceUrlNeedsCleanup: boolean;
};

export interface SpeakerVcReference {
  referenceArtifactId?: string | undefined;
  referenceAudioUrl: string;
  referenceAudioName: string;
  sourceVoiceId: string;
  sourceVoiceName: string;
  sourceVoiceEngine: string;
  consumedVcUnits: number;
  updatedAt: number;
}

export type SpeakerVcReferenceStore = Record<string, Record<string, SpeakerVcReference>>;

export const SPEAKER_VC_REFERENCE_OWNER_GUEST = '__guest__';
export const MAX_SPEAKER_VC_REFERENCE_ENTRIES = 64;

export const FRONTEND_PROXY_POLICY_PATTERNS = [
  'backend path is not allowed by proxy policy',
  'backend method is not allowed by proxy policy',
  'backend proxy requires authentication for write methods',
];

export const RUNTIME_EXPLICIT_PERMISSION_SIGNAL_PATTERNS = [
  'uid_not_allowlisted',
  'missing permission',
  'permission denied',
  'ops.mutate',
  'x-admin-unlock',
  'admin session unlock',
  'admin-unlock',
];

export const AUTH_OR_PROFILE_SIGNAL_PATTERNS = [
  'authentication required',
  'missing bearer token',
  'invalid auth token',
  'unauthorized',
  'status code 401',
  '(401)',
  'status code 428',
  '(428)',
  'complete your user id',
  'complete your userid',
  'requireduserid',
];

export const BILLING_OR_QUOTA_SIGNAL_PATTERNS = [
  'billing',
  'checkout',
  'coupon',
  'low balance',
  'not enough vf',
  'rate limit',
  'quota',
];

export const RESTRICTED_COPY_PATTERNS = [
  'this action is restricted for your account permissions.',
  'this action is restricted for your current account permissions.',
];

export const TTS_GATEWAY_JOB_PROGRESS_EVENT = 'voiceflow:tts-gateway-job-progress';
export const TTS_GATEWAY_AUDIO_CHUNK_EVENT = 'voiceflow:tts-gateway-audio-chunk';
export const TTS_RUNTIME_DIAGNOSTICS_EVENT = 'voiceflow:tts-runtime-diagnostics';

export const ENGINE_ORDER: ActiveTtsEngineKey[] = ['VECTOR', 'PRIME'];

export const FALLBACK_RUNTIME_URLS: Record<ActiveTtsEngineKey, string> = {
  PRIME: 'http://127.0.0.1:7810',
  VECTOR: 'http://127.0.0.1:7810',
};

export const SIMULATED_GENERATION_TICK_MS = 200;
export const EMPTY_RUNTIME_CATALOG: Record<ActiveTtsEngineKey, VoiceOption[]> = { PRIME: [], VECTOR: [] };

import { VOICES } from '@/constants';
export const DEFAULT_GEM_VOICE_ID = VOICES[0]?.id ?? 'gem_default_voice';
export const BUILT_IN_VOICE_IDS = new Set([...VOICES.map((voice) => voice.id)]);

export const FREE_TIER_ALLOWED_VOICE_IDS: Record<ActiveTtsEngineKey, string[]> = {
  PRIME: ['v2', 'v4', 'v6', 'v8', 'v10', 'v1', 'v3', 'v5', 'v7', 'v9'],
  VECTOR: ['v2', 'v4', 'v6', 'v8', 'v10', 'v1', 'v3', 'v5', 'v7', 'v9'],
};

export const STUDIO_CUSTOM_MUSIC_TRACK_ID = 'm_custom_upload';
export const STUDIO_CUSTOM_MUSIC_MAX_FILE_BYTES = 40 * 1024 * 1024;
export const STUDIO_CUSTOM_MUSIC_FILE_ACCEPT = 'audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac';

export type CustomStudioMusicTrackUpload = {
  name: string;
  url: string;
  sizeBytes: number;
  mimeType: string;
};

export const DEFAULT_SETTINGS: GenerationSettings = {
  voiceId: DEFAULT_GEM_VOICE_ID,
  speed: 1.0,
  pitch: 'Medium',
  language: 'Auto',
  emotion: 'Neutral',
  style: 'default',
  emotionRefId: '',
  emotionStrength: 0.35,
  engine: 'PRIME',
  helperProvider: 'GEMINI',
  assistantProviderControlsEnabled: false,
  preferUserGeminiKey: false,
  perplexityApiKey: '',
  localLlmUrl: 'http://localhost:5000',
  geminiApiKey: '',
  backendApiKey: '',
  voiceModel: '',
  geminiTtsServiceUrl: FALLBACK_RUNTIME_URLS.PRIME,
  uiMotionLevel: 'rich',
  musicTrackId: 'm_none',
  musicVolume: 0.3,
  speechVolume: 1.0,
  autoEnhance: true,
  useModelSourceSeparation: true,
  preserveDubVoiceTone: false,
  multiSpeakerEnabled: true,
  speakerMapping: {},
  autoPlayGeneratedAudio: true,
};

export const RETRYABLE_GENERATION_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);
export const RETRYABLE_GENERATION_TOKENS = [
  'chunk_failed',
  'generation_failed',
  'poll_failed',
  'upstream',
  'timeout',
  'timed out',
  'rate limit',
  'quota',
  'capacity',
  'overload',
];
export const NON_RETRYABLE_GENERATION_TOKENS = [
  'authentication',
  'unauthorized',
  'forbidden',
  'missing bearer token',
  'invalid auth token',
  'requireduserid',
  'required user id',
  'billing',
  'insufficient',
  'wallet',
  'balance',
];

export const STUDIO_OBJECT_URL_REGISTRY_MAX = 64;
export const STUDIO_SINGLE_RUN_CHAR_CAP = 8000;
export const STUDIO_EDITOR_HARD_CAP = 50000;
export const STUDIO_DRAFT_PERSIST_DEBOUNCE_MS = 450;
export const STUDIO_QUEUE_INTER_PART_DELAY_MS = 3000;
export const TRANSIENT_GENERATION_RETRY_MAX = 1;
export const TRANSIENT_GENERATION_RETRY_DELAY_MS = 700;
export const SINGLE_INFLIGHT_AUTO_RESUME_MAX_AGE_MS = 10 * 60 * 1000;
export const GENERATION_STALL_TIMEOUT_MS = 90000;
export const VOICE_GENERATION_DELAY_NOTICE = "Voice generation may take a little longer right now. We'll start it as soon as a server is free.";
export const RUNTIME_AUTO_SELECT_SESSION_FLAG = 'vf_runtime_auto_select_lowest_engine_v4';
export const DEV_SESSION_HEARTBEAT_ENDPOINT = '/api/dev/session';
export const DEV_SESSION_HEARTBEAT_INTERVAL_MS = 15000;
export const DEV_SESSION_STORAGE_KEY = 'vf_dev_session_id_v1';
export const DEV_SESSION_LAST_HEARTBEAT_AT_KEY = 'vf_dev_session_heartbeat_at_v1';
export const UI_FONT_SCALE_DEFAULT = 1;
export const LIVE_AUDIO_CHUNK_STATE_CAP = 48;

export interface GenerationTimingSnapshot {
  mode: 'single' | 'queue';
  startedAtMs: number;
  firstAudioAtMs: number;
  completedAtMs: number;
  timeToFirstAudioMs: number;
  totalGenerationMs: number;
  partCount?: number;
  partDurationsMs?: number[];
  coldStart?: boolean;
}

export interface AssistantRequestOptions {
  applyToEditor?: boolean;
  applyMode?: AssistantApplyMode;
  historyText?: string;
}

export interface AssistantQuickAction {
  id: string;
  label: string;
  prompt: string;
  applyToEditor: boolean;
  applyMode: AssistantApplyMode;
  requiresContext?: boolean;
}

export interface BackendHealthState {
  ok: boolean;
  summary: string;
  severity: HealthSeverity;
}

export interface RuntimeAccessProbe {
  ok: boolean;
  detail: string;
  checkedAt: number;
}

export interface TtsAccessState {
  blocked: boolean;
  detail: string;
  checkedAt: number;
}

export interface RuntimeDiagnosticsEventDetail {
  traceId?: string;
  engine?: string;
  runtimeLabel?: string;
  retryChunks?: number;
  qualityGuardRecoveries?: number;
  splitChunks?: number;
  recoveryUsed?: boolean;
}

export interface GatewayJobProgressEventDetail {
  jobId?: string;
  requestId?: string;
  status?: string;
  engine?: string;
  queueAgeMs?: number;
  queueDepth?: number;
  stage?: string;
  progressPct?: number;
  selectedRegion?: string;
  cloudTtsLocation?: string;
  vertexLocation?: string;
  regionHint?: string;
  regionSource?: string;
}

export interface GatewayAudioChunkEventDetail {
  jobId?: string;
  requestId?: string;
  index?: number;
  engine?: string;
  contentType?: string;
  durationMs?: number;
  textChars?: number;
  traceId?: string;
  speakerId?: string;
  voiceId?: string;
  turnIndex?: number;
  sessionEpoch?: number;
  resumeAttempt?: number;
  fallbackUsed?: boolean;
  speakerIndex?: number;
  dialogIndex?: number | null;
  dialogChunkIndex?: number;
  stageIndex?: number;
  stageCharCap?: number;
  audioBase64?: string;
  audioObjectUrl?: string;
}

export interface LiveAudioChunkItem {
  jobId: string;
  index: number;
  engine: string;
  contentType: string;
  durationMs: number;
  textChars: number;
  traceId: string;
  speakerId?: string;
  voiceId?: string;
  turnIndex?: number;
  sessionEpoch?: number;
  resumeAttempt?: number;
  fallbackUsed?: boolean;
  speakerIndex?: number;
  dialogIndex?: number | null;
  dialogChunkIndex?: number;
  stageIndex?: number;
  stageCharCap?: number;
  audioBase64?: string;
  audioObjectUrl?: string;
}