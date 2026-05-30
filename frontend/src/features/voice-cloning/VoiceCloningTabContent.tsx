import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Download,
  FileAudio,
  Gauge,
  LibraryBig,
  Loader2,
  Mic2,
  Music2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/components/Button';
import { SectionCard } from '@/components/SectionCard';
import { UnifiedAudioDropzone } from './UnifiedAudioDropzone';
import { VoiceClonePreviewPlayer } from './VoiceClonePreviewPlayer';
import { VoiceCloneTaskProgressCard } from './VoiceCloneTaskProgressCard';
import { useUser } from '@/contexts/UserContext';
import { getSharedAudioContext } from '../../../src/shared/audio/audioContext';
import { arrayBufferToBase64 } from '../../../src/shared/audio/base64';
import { audioBufferToWav } from '../../../src/shared/audio/wav';
import { resolvePublicVoiceLabel } from '../../../src/shared/voices/voicePublicName';
import { useManagedTabs } from '../../../src/shared/ui/tabs';
import type { ClonedVoice, TtsEngineKey, VoiceOption } from '@/types';
import { resolveVoiceClonePlayableAudioUrlWithFallback } from './audio';
const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  return String(error ?? 'Unknown error');
};
import {
  formatVoiceCloneStatusRetryDelayLabel,
  resolveVoiceCloneStatusRetryDelayMs,
  VOICE_CLONE_STATUS_RETRY_INTERVAL_MS,
} from './voiceCloneStatusRetry';
import {
  VOICE_CLONE_CONSENT_STORAGE_KEY,
  hasPersistedVoiceCloneConsent,
  isAbortError,
  persistVoiceCloneConsentAcceptance,
  readVoiceCloneConsentStore,
  resolveVoiceCloneConsentUserKey,
  writeVoiceCloneConsentStore,
} from './voiceCloneConsent';
import {
  toAudioFileName,
  useFilePreviewUrl,
} from './voiceCloneUtils';
import {
  cancelVoiceCloneJob,
  fetchVoiceCloneStatus,
  fetchVoiceCloneJobStatus,
  fetchVoiceCloneJobStatusByRequest,
  separateVoiceAndBackgroundWithDemucs,
  startVoiceCloneRenderJob,
  type VoiceCloneJobError,
  type VoiceCloneJobProgress,
  type VoiceCloneJobStatusResponse,
  type VoiceCloneRenderResponse,
} from './api';
import {
  getVoiceCloneProviderDisplayStatus,
  type VoiceCloneBenchmarkStatusResponse,
} from './openvoiceTypes';
import {
  buildVoiceCloneStemSeparationRequest,
  getVoiceCloneStemExtractionMaxBytes,
  isFullDurationTrimRange,
} from './stemSeparation';
import {
  deleteVoiceCloneWorkspaceFile,
  readVoiceCloneWorkspaceDraft,
  readVoiceCloneWorkspaceFile,
  type PersistedVoiceCloneActiveJob,
  type PersistedVoiceCloneFileRef,
  type PersistedVoiceCloneResult,
  writeVoiceCloneWorkspaceDraft,
  storeVoiceCloneWorkspaceFile,
} from './workspacePersistence';

interface VoiceCloningTabContentProps {
  backendBaseUrl?: string | undefined;
  selectedEngine?: TtsEngineKey;
  voiceLibraryVoices?: VoiceOption[];
  voicePreviewState?: { id: string; status: 'loading' | 'playing' } | null;
  onPreviewVoice?: (voiceId: string, name: string) => Promise<void> | void;
  layout?: 'stacked' | 'workspace';
  denseTabs?: boolean;
  showRail?: boolean;
  diagnosticsExpanded?: boolean;
  onDiagnosticsExpandedChange?: (expanded: boolean) => void;
}

type VoiceCloneResponse = VoiceCloneRenderResponse;
type SeedVcVersion = 'v1' | 'v2';

interface CloningResultState {
  previewUrl: string;
  downloadUrl: string;
  fileName: string;
  response: VoiceCloneResponse;
  cloneMode: 'seed_vc' | 'modal_vc';
}

interface StemExtractionResultState {
  vocalsPreviewUrl: string;
  vocalsDownloadUrl: string;
  vocalsFileName: string;
  backgroundPreviewUrl: string;
  backgroundDownloadUrl: string;
  backgroundFileName: string;
  durationSec: number;
  consumedVcUnits: number;
  chargedInr: number;
}

interface TrimmedStemExtractionResultState {
  vocalsPreviewUrl: string;
  vocalsDownloadUrl: string;
  vocalsFileName: string;
  backgroundPreviewUrl: string;
  backgroundDownloadUrl: string;
  backgroundFileName: string;
  startSec: number;
  endSec: number;
}

interface TrimmedSourceMixState {
  previewUrl: string;
  startSec: number;
  endSec: number;
}

const PAID_VOICE_CLONE_PLANS = new Set(['Launcher', 'Starter', 'Creator', 'Pro', 'Scale', 'Enterprise']);

type VoiceUtilityTab = 'clone' | 'separate' | 'library';
type VoiceCloneTaskKind = 'clone' | 'separate';

interface VoiceCloneTaskState {
  kind: VoiceCloneTaskKind;
  title: string;
  stage: string;
  detail: string;
  progress: number;
}

interface VoiceCloneJobRuntimeState extends PersistedVoiceCloneActiveJob {
  progress?: VoiceCloneJobProgress;
  result?: VoiceCloneResponse;
  error?: VoiceCloneJobError;
}

const VOICE_UTILITY_TAB_ITEMS: Array<{ id: VoiceUtilityTab }> = [
  { id: 'clone' },
  { id: 'library' },
];

const TRIM_DURATION_EPSILON = 0.001;
const MAX_STEM_EXTRACTION_SOURCE_BYTES = getVoiceCloneStemExtractionMaxBytes();
const VOICE_CLONE_STATUS_EVENT_REFRESH_COOLDOWN_MS = 5_000;
const VOICE_CLONE_JOB_POLL_INTERVAL_MS = 2_500;
const VOICE_LIBRARY_CARD_RENDER_STYLE: React.CSSProperties = {
  contentVisibility: 'auto',
  containIntrinsicSize: '110px 140px',
};
type VoiceUtilityTabStatusTone = 'ready' | 'usable' | 'down';

const getVoiceUtilityTabDotClass = (tone: VoiceUtilityTabStatusTone): string => {
  if (tone === 'usable') return 'bg-emerald-500';
  if (tone === 'ready') return 'bg-amber-500';
  return 'bg-red-500';
};

const getVoiceUtilityTabStatusLabel = (tone: VoiceUtilityTabStatusTone): string => {
  if (tone === 'usable') return 'Can start using';
  if (tone === 'ready') return 'Ready';
  return 'Server down';
};

const clampProgress = (value: number): number => Math.max(0, Math.min(100, Number(value) || 0));

const buildVoiceCloneTaskState = (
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

const isVoiceCloneJobTerminalStatus = (status: string): boolean => {
  const token = String(status || '').trim().toLowerCase();
  return token === 'completed' || token === 'failed' || token === 'cancelled';
};

const isVoiceCloneJobReconnectPendingStatus = (status: string): boolean => {
  const token = String(status || '').trim().toLowerCase();
  return token === 'starting' || token === 'queued' || token === 'running';
};

const isVoiceCloneJobNotFoundError = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'status' in error
    ? Number((error as { status?: unknown }).status) === 404
    : false;

const isRetryableVoiceCloneConnectionError = (error: unknown): boolean => {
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

const normalizeVoiceCloneJobRuntimeState = (
  job: VoiceCloneJobStatusResponse | PersistedVoiceCloneActiveJob | null | undefined
): VoiceCloneJobRuntimeState | null => {
  if (!job) return null;
  const requestId = String(job.requestId || '').trim();
  const rawKind = String((job as { kind?: unknown }).kind || '').trim().toLowerCase();
  const kind = rawKind === 'openvoice' ? 'voice_clone' : rawKind;
  if (!requestId || kind !== 'voice_clone') return null;
  const typedJob = job as VoiceCloneJobStatusResponse;
  const result = typedJob.result && typeof typedJob.result === 'object'
    ? (typedJob.result as VoiceCloneResponse)
    : undefined;
  const error = typedJob.error && typeof typedJob.error === 'object'
    ? typedJob.error
    : undefined;
  return {
    requestId,
    ...(String((job as { jobId?: unknown }).jobId || '').trim() ? { jobId: String((job as { jobId?: unknown }).jobId || '').trim() } : {}),
    kind,
    status: String(job.status || '').trim() || 'starting',
    ...(typedJob.progress && typeof typedJob.progress === 'object' ? { progress: typedJob.progress } : {}),
    ...(result ? { result } : {}),
    ...(error ? { error } : {}),
  };
};

const mergeVoiceCloneRuntimeJobState = (
  job: VoiceCloneJobStatusResponse | PersistedVoiceCloneActiveJob | null | undefined,
  fallback: VoiceCloneJobRuntimeState | null
): VoiceCloneJobRuntimeState | null => {
  const normalized = normalizeVoiceCloneJobRuntimeState(job);
  if (normalized) return normalized;
  if (!fallback) return null;
  const nextStatus = String((job as { status?: unknown } | null | undefined)?.status || '').trim();
  const nextJobId = String((job as { jobId?: unknown } | null | undefined)?.jobId || '').trim();
  const rawKind = String((job as { kind?: unknown } | null | undefined)?.kind || '').trim().toLowerCase();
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

const buildVoiceCloneTaskFromRuntimeJob = (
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

const getVoiceCloneJobFailureMessage = (job: VoiceCloneJobRuntimeState | null): string => {
  if (!job) return 'Voice cloning failed.';
  if (String(job.status || '').trim().toLowerCase() === 'cancelled') {
    return 'Cloning cancelled.';
  }
  return String(job.error?.message || job.error?.detail || 'Voice cloning failed.').trim() || 'Voice cloning failed.';
};

const toPersistedCloningResult = (result: CloningResultState | null): PersistedVoiceCloneResult | null => {
  if (!result) return null;
  const response = result.response && typeof result.response === 'object'
    ? ({ ...result.response } as VoiceCloneResponse & { audioBase64?: string })
    : ({} as VoiceCloneResponse & { audioBase64?: string });
  delete response.audioBase64;
  return {
    previewUrl: String(result.previewUrl || '').trim(),
    downloadUrl: String(result.downloadUrl || '').trim(),
    fileName: String(result.fileName || '').trim() || 'voice-clone.wav',
    response,
    cloneMode: result.cloneMode,
  };
};





const makeRequestId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `vc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
};

const measureAudioDurationSec = async (file: File): Promise<number> => {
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

const measureAudioDurationSecPrecise = async (file: File): Promise<number> => {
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

const formatFileSize = (file: File | null): string => {
  if (!file) return 'No file selected';
  const sizeKb = Math.max(1, Math.round(file.size / 1024));
  return `${sizeKb.toLocaleString()} KB`;
};

const formatDuration = (durationSec: number): string => {
  const safeDuration = Math.max(0, Number(durationSec || 0));
  const wholeSeconds = Math.round(safeDuration);
  const minutes = Math.floor(wholeSeconds / 60);
  const seconds = wholeSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

const formatBytes = (bytes: number): string => {
  const safeBytes = Math.max(0, Number(bytes || 0));
  if (safeBytes < 1024) return `${safeBytes} B`;
  const kb = safeBytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
};

const deriveStemFileName = (artifactName: string | undefined, fallbackName: string): string => {
  const safeArtifactName = String(artifactName || '').trim();
  return safeArtifactName || fallbackName;
};

const toStemFallbackBaseName = (inputName: string): string => {
  const safeName = String(inputName || '').trim();
  if (!safeName) return 'source-audio';
  const withoutExt = safeName.replace(/\.[^./\\]+$/, '').trim();
  return withoutExt || 'source-audio';
};

const formatTrimSeconds = (seconds: number): string => {
  if (!Number.isFinite(seconds)) return '0';
  const rounded = Math.round(seconds * 1000) / 1000;
  return Number.isInteger(rounded)
    ? String(rounded)
    : String(rounded).replace(/0+$/, '').replace(/\.$/, '');
};

const splitFileName = (fileName: string): { baseName: string; extension: string } => {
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

const formatTrimLabelForFileName = (seconds: number): string =>
  formatTrimSeconds(seconds).replace(/\./g, 'p');

const buildTrimmedStemFileName = (fileName: string, startSec: number, endSec: number): string => {
  const { baseName, extension } = splitFileName(fileName);
  return `${baseName}_trim_${formatTrimLabelForFileName(startSec)}s-${formatTrimLabelForFileName(endSec)}s${extension}`;
};

const validateTrimRange = (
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

const trimAudioBuffer = (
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

const trimAudioUrlToBlob = async (audioUrl: string, startSec: number, endSec: number): Promise<Blob> => {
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

const trimAudioFileToBlob = async (sourceFile: File, startSec: number, endSec: number): Promise<Blob> => {
  const bytes = await sourceFile.arrayBuffer();
  const context = getSharedAudioContext();
  const audioBuffer = await context.decodeAudioData(bytes.slice(0));
  const trimmedBuffer = trimAudioBuffer(audioBuffer, startSec, endSec);
  return audioBufferToWav(trimmedBuffer);
};



export const VoiceCloningTabContent: React.FC<VoiceCloningTabContentProps> = ({
  backendBaseUrl,
  selectedEngine,
  voiceLibraryVoices = [],
  voicePreviewState = null,
  onPreviewVoice,
  layout = 'stacked',
  denseTabs = false,
  showRail = true,
  diagnosticsExpanded,
  onDiagnosticsExpandedChange,
}) => {
  const { user, clonedVoices, stats, refreshEntitlements } = useUser();
  const isWorkspaceLayout = layout === 'workspace';
  const shouldShowWorkspaceRail = isWorkspaceLayout && showRail;
  const isAdminVoiceCloneUser = Boolean(user?.isAdmin || user?.adminActor);
  const isPaidVoiceClonePlan = PAID_VOICE_CLONE_PLANS.has(String(stats?.planName || '').trim());
  const vcSpendableBalance = Math.max(0, Number(stats?.wallet?.vcSpendableBalance || 0));
  const [activeToolTab, setActiveToolTab] = useState<VoiceUtilityTab>('clone');
  const [referenceAudio, setReferenceAudio] = useState<File | null>(null);
  const [targetAudio, setTargetAudio] = useState<File | null>(null);
  const seedVcVersion: SeedVcVersion = 'v2';
  const [isCloning, setIsCloning] = useState(false);
  const [voiceCloneTask, setVoiceCloneTask] = useState<VoiceCloneTaskState | null>(null);
  const [isVoiceCloneCancelling, setIsVoiceCloneCancelling] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [result, setResult] = useState<CloningResultState | null>(null);
  const [activeCloneJob, setActiveCloneJob] = useState<VoiceCloneJobRuntimeState | null>(null);
  const persistedReferenceAudioRef = useRef<PersistedVoiceCloneFileRef | null>(null);
  const persistedTargetAudioRef = useRef<PersistedVoiceCloneFileRef | null>(null);
  const [persistedDraftRevision, setPersistedDraftRevision] = useState(0);
  const [isCloneWorkspaceHydrated, setIsCloneWorkspaceHydrated] = useState(false);
  const [sourceMixAudio, setSourceMixAudio] = useState<File | null>(null);
  const [sourceMixDurationSec, setSourceMixDurationSec] = useState(0);
  const [sourceTrimStartInput, setSourceTrimStartInput] = useState('0');
  const [sourceTrimEndInput, setSourceTrimEndInput] = useState('');
  const [sourceTrimErrorMessage, setSourceTrimErrorMessage] = useState('');
  const [isTrimmingSource, setIsTrimmingSource] = useState(false);
  const [trimmedSourceMix, setTrimmedSourceMix] = useState<TrimmedSourceMixState | null>(null);
  const [isExtractingStems, setIsExtractingStems] = useState(false);
  const [stemErrorMessage, setStemErrorMessage] = useState('');
  const [stemResult, setStemResult] = useState<StemExtractionResultState | null>(null);
  const [trimmedStemResult, setTrimmedStemResult] = useState<TrimmedStemExtractionResultState | null>(null);
  const [stemTrimStartInput, setStemTrimStartInput] = useState('0');
  const [stemTrimEndInput, setStemTrimEndInput] = useState('');
  const [isTrimmingStems, setIsTrimmingStems] = useState(false);
  const [stemTrimErrorMessage, setStemTrimErrorMessage] = useState('');
  
  
  
  
  
  
  
  
  
  const [openVoiceStatus, setOpenVoiceStatus] = useState<VoiceCloneBenchmarkStatusResponse | null>(null);
  const [isLoadingOpenVoiceStatus, setIsLoadingOpenVoiceStatus] = useState(false);
  const [openVoiceStatusError, setOpenVoiceStatusError] = useState('');
  const [openVoiceStatusRetryDelayMs, setOpenVoiceStatusRetryDelayMs] = useState(VOICE_CLONE_STATUS_RETRY_INTERVAL_MS);
  const [cloneConsentAccepted, setCloneConsentAccepted] = useState(false);
  const [cloneSafetyAccepted, setCloneSafetyAccepted] = useState(false);
  const [isCloneConsentPersisted, setIsCloneConsentPersisted] = useState(false);
  const [localRuntimeDiagnosticsExpanded, setLocalRuntimeDiagnosticsExpanded] = useState(false);
  const [voiceLibrarySearch, setVoiceLibrarySearch] = useState('');
  const voiceCloneTaskControllerRef = useRef<AbortController | null>(null);
  const openVoiceStatusLastRefreshAtRef = useRef(Date.now());
  const openVoiceStatusRequestInFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const cloneWorkspaceHydratingRef = useRef(false);
  const cloneJobRecoveryInFlightRef = useRef(false);
  const cloneRecoveryRestartedRequestsRef = useRef<Set<string>>(new Set());
  const cloneSubmitLockRef = useRef(false);
  const handledTerminalCloneRequestRef = useRef('');
  const stemExtractionInFlightRef = useRef<Set<string>>(new Set());
  const stemExtractionRunIdRef = useRef(0);
  const cloneConsentUserKey = useMemo(
    () => resolveVoiceCloneConsentUserKey(user),
    [user]
  );
  const cloneWorkspaceScopeKey = useMemo(
    () => `${cloneConsentUserKey}::voice-clone`,
    [cloneConsentUserKey]
  );

  const showRuntimeDiagnostics = diagnosticsExpanded ?? localRuntimeDiagnosticsExpanded;
  const setRuntimeDiagnosticsExpanded = onDiagnosticsExpandedChange || setLocalRuntimeDiagnosticsExpanded;
  const showRuntimeDiagnosticsUi = false;
  const getVoiceCloneAccessBlockMessage = useCallback((): string => {
    if (isAdminVoiceCloneUser) return '';
    if (!isPaidVoiceClonePlan) {
      return 'Seed VC requires an active paid plan.';
    }
    if (vcSpendableBalance <= 0) {
      return 'VC balance is required before running Seed VC.';
    }
    return '';
  }, [isAdminVoiceCloneUser, isPaidVoiceClonePlan, vcSpendableBalance]);

  useEffect(() => {
    const cloneRecoveryRestartedRequests = cloneRecoveryRestartedRequestsRef;
    const stemExtractionInFlight = stemExtractionInFlightRef;
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cloneSubmitLockRef.current = false;
      voiceCloneTaskControllerRef.current?.abort();
      voiceCloneTaskControllerRef.current = null;
      cloneRecoveryRestartedRequests.current.clear();
      stemExtractionInFlight.current.clear();
    };
  }, []);

  const referencePreviewUrl = useFilePreviewUrl(referenceAudio);
  const targetPreviewUrl = useFilePreviewUrl(targetAudio);
  const sourceMixPreviewUrl = useFilePreviewUrl(sourceMixAudio);

  const voiceUtilityTabs = useManagedTabs<VoiceUtilityTab>({
    items: VOICE_UTILITY_TAB_ITEMS,
    activeId: activeToolTab,
    onChange: setActiveToolTab,
    label: 'Voice tools',
    idBase: 'voice-tools',
  });

  const isVoiceCloneRuntimeReady = Boolean(openVoiceStatus?.ready);
  const isActiveClonePending = Boolean(activeCloneJob && !isVoiceCloneJobTerminalStatus(activeCloneJob.status));
  const isVoiceCloneActionBusy = Boolean(voiceCloneTask) || isCloning || isExtractingStems || isVoiceCloneCancelling || isActiveClonePending || cloneSubmitLockRef.current;
  const canStartCloning = useMemo(
    () => Boolean(
      referenceAudio
      && targetAudio
      && !isVoiceCloneActionBusy
      && isVoiceCloneRuntimeReady
      && cloneConsentAccepted
      && cloneSafetyAccepted
    ),
    [cloneConsentAccepted, cloneSafetyAccepted, isVoiceCloneRuntimeReady, isVoiceCloneActionBusy, referenceAudio, targetAudio]
  );

  const canExtractStems = useMemo(
    () => Boolean(sourceMixAudio && !isVoiceCloneActionBusy),
    [isVoiceCloneActionBusy, sourceMixAudio]
  );
  const openVoiceProviderStatus = useMemo(
    () => getVoiceCloneProviderDisplayStatus(openVoiceStatus),
    [openVoiceStatus]
  );
  const shouldPrepareVoiceLibrary = activeToolTab === 'library';
  const voiceLibraryCatalog = useMemo(() => {
    if (!shouldPrepareVoiceLibrary) return [];
    const primaryCatalog = Array.isArray(voiceLibraryVoices) && voiceLibraryVoices.length > 0
      ? voiceLibraryVoices
      : clonedVoices;
    const dedup = new Map<string, VoiceOption>();
    for (const voice of primaryCatalog || []) {
      const voiceId = String(voice?.id || '').trim();
      if (!voiceId || dedup.has(voiceId)) continue;
      dedup.set(voiceId, voice);
    }
    return Array.from(dedup.values()).sort((a, b) =>
      String(a.name || a.id || '').localeCompare(String(b.name || b.id || ''), undefined, { sensitivity: 'base' })
    );
  }, [clonedVoices, shouldPrepareVoiceLibrary, voiceLibraryVoices]);
  const deferredVoiceLibrarySearch = useDeferredValue(voiceLibrarySearch);
  const normalizedVoiceLibrarySearch = useMemo(
    () => String(deferredVoiceLibrarySearch || '').trim().toLowerCase(),
    [deferredVoiceLibrarySearch]
  );
  const filteredVoiceLibraryCatalog = useMemo(() => {
    if (!shouldPrepareVoiceLibrary) return [];
    if (!normalizedVoiceLibrarySearch) return voiceLibraryCatalog;
    return voiceLibraryCatalog.filter((voice) => {
      const searchable = [
        resolvePublicVoiceLabel(voice.name, voice.geminiVoiceName, voice.id) || voice.name || voice.id || '',
        voice.id,
        voice.geminiVoiceName,
        voice.gender,
        voice.accent,
        voice.country,
        voice.ageGroup,
        voice.engine || selectedEngine || '',
        voice.accessTier || '',
        voice.isCloned ? 'cloned' : '',
      ]
        .map((value) => String(value || '').toLowerCase())
        .join(' ');
      return searchable.includes(normalizedVoiceLibrarySearch);
    });
  }, [normalizedVoiceLibrarySearch, selectedEngine, shouldPrepareVoiceLibrary, voiceLibraryCatalog]);
  const maleVoiceLibraryCatalog = useMemo(
    () => filteredVoiceLibraryCatalog.filter((voice) => String(voice.gender || '').trim().toLowerCase() === 'male'),
    [filteredVoiceLibraryCatalog]
  );
  const femaleVoiceLibraryCatalog = useMemo(
    () => filteredVoiceLibraryCatalog.filter((voice) => {
      const normalizedGender = String(voice.gender || '').trim().toLowerCase();
      return normalizedGender === 'female';
    }),
    [filteredVoiceLibraryCatalog]
  );
  const voiceLibraryAuditSummary = useMemo(() => {
    let freeCount = 0;
    let proCount = 0;
    let clonedCount = 0;
    for (const voice of filteredVoiceLibraryCatalog) {
      const tier = String(voice.accessTier || '').trim().toLowerCase();
      if (tier === 'pro' || voice.isPlanRestricted) {
        proCount += 1;
      } else {
        freeCount += 1;
      }
      if (voice.isCloned) clonedCount += 1;
    }
    return {
      totalCount: voiceLibraryCatalog.length,
      filteredCount: filteredVoiceLibraryCatalog.length,
      freeCount,
      proCount,
      clonedCount,
    };
  }, [filteredVoiceLibraryCatalog, voiceLibraryCatalog.length]);
  const sourceTrimValidationMessage = useMemo(() => {
    if (!sourceMixAudio || sourceMixDurationSec <= 0) return '';
    return validateTrimRange(sourceTrimStartInput, sourceTrimEndInput, sourceMixDurationSec);
  }, [sourceMixAudio, sourceMixDurationSec, sourceTrimEndInput, sourceTrimStartInput]);
  const canApplySourceTrim = Boolean(
    sourceMixAudio
    && sourceMixDurationSec > 0
    && !isTrimmingSource
    && !isVoiceCloneActionBusy
    && !sourceTrimValidationMessage
  );

  const activeStemResult = trimmedStemResult || stemResult;
  const stemTrimValidationMessage = useMemo(() => {
    if (!stemResult) return '';
    return validateTrimRange(stemTrimStartInput, stemTrimEndInput, stemResult.durationSec);
  }, [stemResult, stemTrimEndInput, stemTrimStartInput]);
  const canApplyStemTrim = Boolean(
    stemResult && !isTrimmingStems && !isVoiceCloneActionBusy && !stemTrimValidationMessage
  );
  const refreshVoiceCloneStatus = useCallback(async (showLoading = true): Promise<void> => {
    if (openVoiceStatusRequestInFlightRef.current) {
      return;
    }
    openVoiceStatusLastRefreshAtRef.current = Date.now();
    openVoiceStatusRequestInFlightRef.current = true;
    if (showLoading) {
      setIsLoadingOpenVoiceStatus(true);
    }
    try {
      const status = await fetchVoiceCloneStatus(
        backendBaseUrl ? { baseUrl: backendBaseUrl } : undefined
      );
      if (!mountedRef.current) {
        return;
      }
      setOpenVoiceStatus(status);
      setOpenVoiceStatusError('');
      setOpenVoiceStatusRetryDelayMs(resolveVoiceCloneStatusRetryDelayMs(status));
    } catch (error) {
      if (!mountedRef.current) {
        return;
      }
      setOpenVoiceStatus(null);
      setOpenVoiceStatusError(getErrorMessage(error));
      setOpenVoiceStatusRetryDelayMs(resolveVoiceCloneStatusRetryDelayMs(null, error));
    } finally {
      openVoiceStatusRequestInFlightRef.current = false;
      if (showLoading) {
        if (mountedRef.current) {
          setIsLoadingOpenVoiceStatus(false);
        }
      }
    }
  }, [backendBaseUrl]);

  useEffect(() => {
    const isPersisted = hasPersistedVoiceCloneConsent(cloneConsentUserKey);
    setIsCloneConsentPersisted(isPersisted);
    setCloneConsentAccepted(isPersisted);
    setCloneSafetyAccepted(isPersisted);
  }, [cloneConsentUserKey]);

  useEffect(() => {
    if (isCloneConsentPersisted || !cloneConsentAccepted || !cloneSafetyAccepted) return;
    void persistVoiceCloneConsentAcceptance(cloneConsentUserKey);
    setIsCloneConsentPersisted(true);
  }, [cloneConsentUserKey, cloneConsentAccepted, cloneSafetyAccepted, isCloneConsentPersisted]);

  useEffect(() => {
    let cancelled = false;
    cloneWorkspaceHydratingRef.current = true;
    setIsCloneWorkspaceHydrated(false);

    const draft = readVoiceCloneWorkspaceDraft(cloneWorkspaceScopeKey);
    if (!draft) {
      setReferenceAudio(null);
      setTargetAudio(null);
      persistedReferenceAudioRef.current = null;
      persistedTargetAudioRef.current = null;
      setPersistedDraftRevision((value) => value + 1);
      setResult(null);
      setErrorMessage('');
      setActiveCloneJob(null);
      handledTerminalCloneRequestRef.current = '';
      cloneWorkspaceHydratingRef.current = false;
      setIsCloneWorkspaceHydrated(true);
      return () => {
        cancelled = true;
      };
    }

    void Promise.all([
      readVoiceCloneWorkspaceFile(draft.referenceAudio || null),
      readVoiceCloneWorkspaceFile(draft.targetAudio || null),
    ]).then(([referenceFile, targetFile]) => {
      if (cancelled) return;
      setReferenceAudio(referenceFile);
      setTargetAudio(targetFile);
      persistedReferenceAudioRef.current = draft.referenceAudio || null;
      persistedTargetAudioRef.current = draft.targetAudio || null;
      setPersistedDraftRevision((value) => value + 1);
      setResult((draft.result as CloningResultState | null) || null);
      setErrorMessage(String(draft.errorMessage || '').trim());
      setActiveCloneJob(normalizeVoiceCloneJobRuntimeState(draft.activeJob || null));
      handledTerminalCloneRequestRef.current = '';
    }).catch(() => {
      if (cancelled) return;
      setReferenceAudio(null);
      setTargetAudio(null);
      persistedReferenceAudioRef.current = null;
      persistedTargetAudioRef.current = null;
      setPersistedDraftRevision((value) => value + 1);
      setResult(null);
      setErrorMessage('');
      setActiveCloneJob(null);
    }).finally(() => {
      if (cancelled) return;
      cloneWorkspaceHydratingRef.current = false;
      setIsCloneWorkspaceHydrated(true);
    });

    return () => {
      cancelled = true;
    };
  }, [cloneWorkspaceScopeKey]);

  useEffect(() => {
    if (!isCloneWorkspaceHydrated || cloneWorkspaceHydratingRef.current) return;
    let cancelled = false;
    if (!referenceAudio) {
      const previousReferenceAudioRef = persistedReferenceAudioRef.current;
      void deleteVoiceCloneWorkspaceFile(previousReferenceAudioRef).catch(() => {
        // Best effort cleanup only.
      });
      persistedReferenceAudioRef.current = null;
      setPersistedDraftRevision((value) => value + 1);
      return () => {
        cancelled = true;
      };
    }
    void storeVoiceCloneWorkspaceFile(cloneWorkspaceScopeKey, 'reference', referenceAudio)
      .then((fileRef) => {
        if (!cancelled) {
          persistedReferenceAudioRef.current = fileRef;
          setPersistedDraftRevision((value) => value + 1);
        }
      })
      .catch(() => {
        if (!cancelled) {
          persistedReferenceAudioRef.current = null;
          setPersistedDraftRevision((value) => value + 1);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [cloneWorkspaceScopeKey, isCloneWorkspaceHydrated, referenceAudio]);

  useEffect(() => {
    if (!isCloneWorkspaceHydrated || cloneWorkspaceHydratingRef.current) return;
    let cancelled = false;
    if (!targetAudio) {
      const previousTargetAudioRef = persistedTargetAudioRef.current;
      void deleteVoiceCloneWorkspaceFile(previousTargetAudioRef).catch(() => {
        // Best effort cleanup only.
      });
      persistedTargetAudioRef.current = null;
      setPersistedDraftRevision((value) => value + 1);
      return () => {
        cancelled = true;
      };
    }
    void storeVoiceCloneWorkspaceFile(cloneWorkspaceScopeKey, 'target', targetAudio)
      .then((fileRef) => {
        if (!cancelled) {
          persistedTargetAudioRef.current = fileRef;
          setPersistedDraftRevision((value) => value + 1);
        }
      })
      .catch(() => {
        if (!cancelled) {
          persistedTargetAudioRef.current = null;
          setPersistedDraftRevision((value) => value + 1);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [cloneWorkspaceScopeKey, isCloneWorkspaceHydrated, targetAudio]);

  useEffect(() => {
    if (!isCloneWorkspaceHydrated || cloneWorkspaceHydratingRef.current) return;
    writeVoiceCloneWorkspaceDraft(cloneWorkspaceScopeKey, {
      referenceAudio: persistedReferenceAudioRef.current,
      targetAudio: persistedTargetAudioRef.current,
      result: toPersistedCloningResult(result),
      activeJob: activeCloneJob ? {
        requestId: activeCloneJob.requestId,
        ...(activeCloneJob.jobId ? { jobId: activeCloneJob.jobId } : {}),
        kind: activeCloneJob.kind,
        status: activeCloneJob.status,
      } : null,
      errorMessage,
    });
  }, [
    activeCloneJob,
    cloneWorkspaceScopeKey,
    errorMessage,
    isCloneWorkspaceHydrated,
    persistedDraftRevision,
    result,
  ]);

  const clearResult = useCallback(() => {
    setErrorMessage('');
    setResult(null);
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
  ): Promise<VoiceCloneJobStatusResponse> => {
    if (!referenceAudio || !targetAudio) {
      throw new Error('Upload both reference audio and target audio before cloning.');
    }

    const referenceAudioBase64 = await referenceAudio.arrayBuffer().then((buffer) => arrayBufferToBase64(buffer));
    const targetAudioFile = targetAudio;
    if (!targetAudioFile) {
      throw new Error('Upload both reference audio and target audio before cloning.');
    }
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
        seedVcVersion,
        durationSec,
        language: 'EN',
        text: '',
        sourceVoiceId: '',
        sourceVoiceName: `Seed VC ${seedVcVersion.toUpperCase()}`,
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
        regionSource: `frontend_seed_vc_${seedVcVersion}`,
        costMultiplier: 1,
      },
      requestOptions
    );
  }, [backendBaseUrl, referenceAudio, seedVcVersion, targetAudio]);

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
        isVoiceCloneJobNotFoundError(error)
        && referenceAudio
        && targetAudio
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
    }, VOICE_CLONE_JOB_POLL_INTERVAL_MS);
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
    submitCloneJob,
    targetAudio,
  ]);



  useEffect(() => {
    return () => {
      if (!stemResult) return;
      if (stemResult.vocalsPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(stemResult.vocalsPreviewUrl);
      }
      if (stemResult.backgroundPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(stemResult.backgroundPreviewUrl);
      }
    };
  }, [stemResult]);

  useEffect(() => {
    return () => {
      if (!trimmedStemResult) return;
      if (trimmedStemResult.vocalsPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(trimmedStemResult.vocalsPreviewUrl);
      }
      if (trimmedStemResult.backgroundPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(trimmedStemResult.backgroundPreviewUrl);
      }
    };
  }, [trimmedStemResult]);

  useEffect(() => {
    return () => {
      if (!trimmedSourceMix) return;
      if (trimmedSourceMix.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(trimmedSourceMix.previewUrl);
      }
    };
  }, [trimmedSourceMix]);

  useEffect(() => {
    void refreshVoiceCloneStatus(true);
  }, [refreshVoiceCloneStatus]);

  useEffect(() => {
    if (isVoiceCloneRuntimeReady) {
      return undefined;
    }
    if (openVoiceStatusRetryDelayMs <= 0) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      if (openVoiceStatusRequestInFlightRef.current) return;
      if (Date.now() - openVoiceStatusLastRefreshAtRef.current < openVoiceStatusRetryDelayMs) return;
      void refreshVoiceCloneStatus(false);
    }, openVoiceStatusRetryDelayMs);
    return () => {
      window.clearInterval(timer);
    };
  }, [isVoiceCloneRuntimeReady, openVoiceStatusRetryDelayMs, refreshVoiceCloneStatus]);

  useEffect(() => {
    if (isVoiceCloneRuntimeReady) {
      return undefined;
    }

    const refreshOnVisibilityOrFocus = (): void => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      const eventRefreshCooldownMs = Math.max(openVoiceStatusRetryDelayMs, VOICE_CLONE_STATUS_EVENT_REFRESH_COOLDOWN_MS);
      if (Date.now() - openVoiceStatusLastRefreshAtRef.current < eventRefreshCooldownMs) {
        return;
      }
      if (openVoiceStatusRequestInFlightRef.current) {
        return;
      }
      void refreshVoiceCloneStatus(false);
    };

    window.addEventListener('focus', refreshOnVisibilityOrFocus);
    window.addEventListener('online', refreshOnVisibilityOrFocus);
    document.addEventListener('visibilitychange', refreshOnVisibilityOrFocus);

    return () => {
      window.removeEventListener('focus', refreshOnVisibilityOrFocus);
      window.removeEventListener('online', refreshOnVisibilityOrFocus);
      document.removeEventListener('visibilitychange', refreshOnVisibilityOrFocus);
    };
  }, [isVoiceCloneRuntimeReady, openVoiceStatusRetryDelayMs, refreshVoiceCloneStatus]);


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

  const handleReferenceChange = useCallback((files: File[]) => {
    if (isVoiceCloneActionBusy) return;
    setReferenceAudio(files[0] || null);
    clearResult();
  }, [clearResult, isVoiceCloneActionBusy]);

  const handleTargetChange = useCallback((files: File[]) => {
    if (isVoiceCloneActionBusy) return;
    setTargetAudio(files[0] || null);
    clearResult();
  }, [clearResult, isVoiceCloneActionBusy]);

  const handleSourceMixChange = useCallback((files: File[]) => {
    if (isVoiceCloneActionBusy) return;
    setSourceMixAudio(files[0] || null);
    setSourceTrimErrorMessage('');
    setTrimmedSourceMix(null);
    clearStemResult();
  }, [clearStemResult, isVoiceCloneActionBusy]);

  const handleSubmit = useCallback(async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (cloneSubmitLockRef.current) return;
    cloneSubmitLockRef.current = true;
    if (isVoiceCloneActionBusy) {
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
    isVoiceCloneActionBusy,
    referenceAudio,
    startVoiceCloneTask,
    submitCloneJob,
    targetAudio,
    updateVoiceCloneTask,
  ]);

  const handleApplySourceTrim = useCallback(async () => {
    if (isVoiceCloneActionBusy) return;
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
          URL.revokeObjectURL(previous.previewUrl);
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
      const trimmedPreviewUrl = URL.createObjectURL(trimmedBlob);
      setTrimmedSourceMix((previous) => {
        if (previous?.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(previous.previewUrl);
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
  }, [isVoiceCloneActionBusy, sourceMixAudio, sourceMixDurationSec, sourceTrimEndInput, sourceTrimStartInput]);

  const handleExtractStems = useCallback(async (event: React.FormEvent<HTMLFormElement>) => {
    let extractionFingerprint = '';
    let extractionRunId = 0;
    event.preventDefault();
    if (isVoiceCloneActionBusy) return;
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
          `Source upload is ${formatBytes(sourceMixAudio.size)}. Compress the source mix or choose a shorter clip so the compressed upload stays under ${formatBytes(MAX_STEM_EXTRACTION_SOURCE_BYTES)}.`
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
    clearVoiceCloneTask,
    getVoiceCloneAccessBlockMessage,
    isVoiceCloneActionBusy,
    refreshEntitlements,
    sourceMixAudio,
    sourceMixDurationSec,
    sourceTrimEndInput,
    sourceTrimStartInput,
    sourceTrimValidationMessage,
    startVoiceCloneTask,
    trimmedSourceMix,
    updateVoiceCloneTask,
  ]);

  const handleApplyStemTrim = useCallback(async () => {
    if (isVoiceCloneActionBusy) return;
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
      const vocalsTrimmedUrl = URL.createObjectURL(vocalsBlob);
      const backgroundTrimmedUrl = URL.createObjectURL(backgroundBlob);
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
  }, [isVoiceCloneActionBusy, stemResult, stemTrimEndInput, stemTrimStartInput]);

  const workspaceResultSummary = useMemo(() => {
    if (voiceCloneTask) {
      return {
        title: voiceCloneTask.title,
        detail: voiceCloneTask.detail,
        status: `${Math.round(voiceCloneTask.progress)}%`,
      };
    }

    if (activeToolTab === 'library') {
      if (voiceLibraryAuditSummary.totalCount <= 0) {
        return {
          title: 'Waiting for voice catalog',
          detail: 'Voice options will appear here after the current engine catalog loads.',
          status: String(selectedEngine || 'Library').trim() || 'Library',
        };
      }
      return {
        title: 'Voice library ready',
        detail: `${voiceLibraryAuditSummary.filteredCount} voices visible (${voiceLibraryAuditSummary.freeCount} free, ${voiceLibraryAuditSummary.proCount} pro, ${voiceLibraryAuditSummary.clonedCount} cloned).`,
        status: `${voiceLibraryAuditSummary.filteredCount}/${voiceLibraryAuditSummary.totalCount}`,
      };
    }

    if (activeToolTab === 'clone') {
      if (!result) {
        return {
          title: 'Waiting for source files',
          detail: 'Upload reference and target audio to run Seed VC v2 voice and accent conversion.',
          status: openVoiceProviderStatus.readyLabel,
        };
      }
      return {
        title: 'Clone ready',
        detail: 'Converted audio is ready to preview and download.',
        status: String(result.response.status || 'Ready').trim() || 'Ready',
      };
    }

    if (!stemResult) {
      return {
        title: 'Waiting for source mix',
        detail: 'Upload a mixed track, optionally trim the range, then extract vocals and background.',
        status: 'Demucs',
      };
    }

    return {
      title: 'Extraction ready',
      detail: `Processed duration ${formatDuration(stemResult.durationSec)}.`,
      status: 'Ready',
    };
  }, [
    activeToolTab,
    openVoiceProviderStatus.readyLabel,
    result,
    seedVcVersion,
    selectedEngine,
    stemResult,
    voiceCloneTask,
    voiceLibraryAuditSummary,
  ]);

  const cloneTabStatusTone: VoiceUtilityTabStatusTone =
    (!isVoiceCloneRuntimeReady)
      ? 'down'
      : canStartCloning
        ? 'usable'
        : 'ready';

  return (
    <div
      className={`${isWorkspaceLayout ? `vf-voice-clone-layout ${shouldShowWorkspaceRail ? '' : 'vf-voice-clone-layout--single'}`.trim() : 'space-y-2.5 sm:space-y-3'} vf-voice-clone-shell`.trim()}
      data-voice-clone-layout={isWorkspaceLayout ? 'workspace' : 'stacked'}
    >
      <div className={`vf-voice-clone-main max-w-[800px] mx-auto w-full ${isWorkspaceLayout ? 'pb-28 sm:pb-32' : ''}`}>
        <SectionCard className="p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-5">
          <div className="flex items-start gap-2 sm:gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 via-indigo-500 to-fuchsia-500 text-white shadow-[0_18px_40px_rgba(99,102,241,0.28)] ring-1 ring-white/10 sm:h-10 sm:w-10 sm:rounded-[1rem]">
              <Mic2 size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <h2 className="text-[14px] font-semibold text-slate-900 sm:text-[15px]">
                  Seed VC v2
                </h2>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-100 bg-indigo-50/60 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 backdrop-blur-sm sm:px-3 sm:py-1 transition-all duration-300 hover:bg-indigo-100/80 shadow-sm" data-testid="vc-balance-badge">
                  <Coins size={12} className="text-indigo-500 animate-pulse" />
                  <span>VC Balance:</span>
                  <span className="font-bold font-mono text-indigo-900">{vcSpendableBalance.toLocaleString()} VC</span>
                </div>
              </div>
              <p className="mt-0.5 max-w-2xl text-[10px] leading-4 text-slate-600 sm:text-[11px] sm:leading-5">
                Seed VC v2 keeps the same two-file workflow and is tuned for stronger source-trait suppression with better accent transfer.
              </p>
            </div>
          </div>
          <div className="grid gap-3 sm:gap-4 grid-cols-1 md:grid-cols-2 w-full">
            <UnifiedAudioDropzone
              accept="audio/*"
              file={referenceAudio}
              previewUrl={referencePreviewUrl}
              label="Drop reference audio"
              hint="Reference voice used by Seed VC v2 for the converted tone and accent target."
              className="px-2 py-2 sm:px-3 sm:py-3"
              disabled={isVoiceCloneActionBusy}
              onFilesSelected={handleReferenceChange}
              tone="source"
              chipLabel="Source"
            />
            <UnifiedAudioDropzone
              accept="audio/*"
              file={targetAudio}
              previewUrl={targetPreviewUrl}
              label="Drop target audio"
              hint="Source clip that Seed VC v2 will convert while preserving the content."
              className="px-2 py-2 sm:px-3 sm:py-3"
              disabled={isVoiceCloneActionBusy}
              onFilesSelected={handleTargetChange}
              tone="source"
              chipLabel="Source"
            />
          </div>

          {showRuntimeDiagnosticsUi ? (
          <section className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[10px] leading-4 text-slate-800 sm:rounded-2xl sm:px-4 sm:py-3 sm:text-xs sm:leading-5">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 text-left"
              onClick={() => setRuntimeDiagnosticsExpanded(!showRuntimeDiagnostics)}
              aria-expanded={showRuntimeDiagnostics}
            >
              <div>
                <div className="text-[9px] uppercase tracking-wide text-slate-500 sm:text-[10px]">Runtime diagnostics</div>
                <div className="mt-0.5 text-[12px] font-semibold text-slate-900 sm:text-[13px]">
                  {isLoadingOpenVoiceStatus ? 'Checking availability...' : openVoiceProviderStatus.readyLabel}
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 sm:text-[11px]">
                {showRuntimeDiagnostics ? 'Hide details' : 'Show details'}
                {showRuntimeDiagnostics ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </span>
            </button>

            {showRuntimeDiagnostics ? (
              <div className="mt-2.5 space-y-2">
                <div className="grid gap-1.5 text-[10px] text-slate-700 sm:grid-cols-3 sm:text-[11px]">
                  <div>
                    <div className="text-[10px] uppercase tracking-wide text-slate-500 sm:text-[11px]">Provider</div>
                    <div className="mt-0.5 font-semibold text-slate-900">
                      {isLoadingOpenVoiceStatus ? 'Loading...' : openVoiceProviderStatus.activeProviderLabel}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wide text-slate-500 sm:text-[11px]">Readiness</div>
                    <div className="mt-0.5 font-semibold text-slate-900">{openVoiceProviderStatus.readyLabel}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wide text-slate-500 sm:text-[11px]">Device</div>
                    <div className="mt-0.5 font-semibold text-slate-900">{openVoiceProviderStatus.device}</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    icon={<RefreshCw size={14} className={isLoadingOpenVoiceStatus ? 'animate-spin' : ''} />}
                    disabled={isLoadingOpenVoiceStatus}
                    onClick={() => {
                      void refreshVoiceCloneStatus(true);
                    }}
                  >
                    {isLoadingOpenVoiceStatus ? 'Checking Availability...' : 'Check Availability'}
                  </Button>
                  {!isVoiceCloneRuntimeReady ? (
                    <span className="text-[10px] text-slate-500 sm:text-[11px]">
                      Availability checks auto-retry every {formatVoiceCloneStatusRetryDelayLabel(openVoiceStatusRetryDelayMs)} while the provider is not ready.
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
          </section>
          ) : null}

          {showRuntimeDiagnosticsUi && openVoiceStatusError ? (
            <div className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-2 text-[10px] leading-4 text-gray-700 sm:rounded-2xl sm:px-4 sm:py-3 sm:text-sm sm:leading-5">
              {openVoiceStatusError}
            </div>
          ) : null}

          {!isCloneConsentPersisted ? (
            <div className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-2 text-[10px] leading-4 text-gray-800 sm:rounded-2xl sm:px-4 sm:py-3 sm:text-xs sm:leading-5">
              <p className="font-semibold text-gray-900">Voice-cloning safety and consent</p>
              <p className="mt-1 leading-4 text-gray-700 sm:hidden">
                Confirm you own this voice and have permission to clone or convert it. Non-consensual use is prohibited.
              </p>
              <div className="hidden sm:block">
                <p className="mt-1 leading-6 text-gray-700">
                  You must have explicit consent and legal rights to clone or convert this voice. Impersonation, fraud, and non-consensual cloning are prohibited.
                </p>
                <p className="mt-1 leading-6 text-gray-700">
                  Uploaded references are used for processing and artifact generation. Delete generated artifacts from your runs/history when no longer needed.
                </p>
                <p className="mt-1 leading-6 text-gray-700">
                  If a misuse incident occurs, escalate through admin moderation and disable the offending voice immediately.
                </p>
              </div>
              <div className="mt-2 grid gap-1.5 sm:mt-3 sm:grid-cols-2 sm:gap-2">
                <label
                  className={`group relative flex min-h-10 cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] transition sm:min-h-11 sm:gap-3 sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm ${
                    cloneConsentAccepted
                      ? 'border-cyan-400/55 bg-cyan-500/10 text-slate-100 shadow-[0_0_0_1px_rgba(34,211,238,0.15)]'
                      : 'border-white/10 bg-white/[0.03] text-slate-200 hover:border-cyan-400/35 hover:bg-white/[0.06]'
                  }`}
                >
                  <input
                    checked={cloneConsentAccepted}
                    onChange={(event) => setCloneConsentAccepted(event.target.checked)}
                    type="checkbox"
                    className="peer absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
                  />
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition sm:h-6 sm:w-6 ${
                      cloneConsentAccepted
                        ? 'border-cyan-400 bg-cyan-400 text-slate-950 shadow-[0_0_0_1px_rgba(34,211,238,0.24)]'
                        : 'border-white/15 bg-slate-950/65 text-transparent group-hover:border-cyan-400/55'
                    }`}
                  >
                    <CheckCircle2 size={12} className={cloneConsentAccepted ? '' : 'opacity-0'} />
                  </span>
                  <span className="pointer-events-none relative z-10 pt-0.5 leading-4">I confirm I own this voice or have explicit permission to clone it.</span>
                </label>
                <label
                  className={`group relative flex min-h-10 cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] transition sm:min-h-11 sm:gap-3 sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm ${
                    cloneSafetyAccepted
                      ? 'border-cyan-400/55 bg-cyan-500/10 text-slate-100 shadow-[0_0_0_1px_rgba(34,211,238,0.15)]'
                      : 'border-white/10 bg-white/[0.03] text-slate-200 hover:border-cyan-400/35 hover:bg-white/[0.06]'
                  }`}
                >
                  <input
                    checked={cloneSafetyAccepted}
                    onChange={(event) => setCloneSafetyAccepted(event.target.checked)}
                    type="checkbox"
                    className="peer absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
                  />
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition sm:h-6 sm:w-6 ${
                      cloneSafetyAccepted
                        ? 'border-cyan-400 bg-cyan-400 text-slate-950 shadow-[0_0_0_1px_rgba(34,211,238,0.24)]'
                        : 'border-white/15 bg-slate-950/65 text-transparent group-hover:border-cyan-400/55'
                    }`}
                  >
                    <CheckCircle2 size={12} className={cloneSafetyAccepted ? '' : 'opacity-0'} />
                  </span>
                  <span className="pointer-events-none relative z-10 pt-0.5 leading-4">I will not use cloned output for impersonation, fraud, or harmful deception.</span>
                </label>
              </div>
            </div>
          ) : null}

          {voiceCloneTask ? (
            <VoiceCloneTaskProgressCard
              title={voiceCloneTask.title}
              stage={voiceCloneTask.stage}
              detail={voiceCloneTask.detail}
              progress={voiceCloneTask.progress}
              tone={voiceCloneTask.kind === 'clone' ? 'clone' : 'separate'}
              isCancelling={isVoiceCloneCancelling}
              onCancel={cancelVoiceCloneTask}
            />
          ) : null}

          <form className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pt-2" onSubmit={handleSubmit}>
            <div className="text-[10px] leading-4 text-slate-500 sm:text-[11px] sm:leading-5">
              Seed VC v2 is billed by the backend and uses the same two-file conversion flow with upgraded conversion behavior.
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                className="sm:min-w-36"
                disabled={!canStartCloning}
                isLoading={isCloning}
                icon={!isCloning ? <Sparkles size={14} /> : undefined}
                type="submit"
                variant="primary"
              >
                Start Seed VC v2
              </Button>
            </div>
          </form>

          {errorMessage ? (
            <div
              className={`rounded-lg px-2 py-1.5 text-[10px] sm:rounded-2xl sm:px-4 sm:py-3 sm:text-sm ${
                /cancelled|canceled/i.test(errorMessage)
                  ? 'border border-slate-200 bg-slate-50 text-slate-700'
                  : 'border border-rose-200 bg-rose-50 text-rose-800'
              }`}
              role={/cancelled|canceled/i.test(errorMessage) ? 'status' : 'alert'}
            >
              {errorMessage}
            </div>
          ) : null}
        </SectionCard>
      </div>

      {!isWorkspaceLayout && activeToolTab === 'clone' && result ? (
        <SectionCard className="p-3 sm:p-3.5">
          <div className="flex items-start justify-between gap-2.5 sm:gap-3">
            <div>
              <h3 className="text-[14px] font-semibold text-slate-900 sm:text-[15px]">Cloning result</h3>
              <p className="mt-0.5 text-[10px] leading-4 text-slate-600 sm:text-[11px] sm:leading-5">
                The converted audio is ready to preview and download.
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500 sm:text-[11px]">
                VC used: {Math.max(0, Number(result.response.consumedVcUnits || result.response.vcBilling?.consumedUnits || 0)).toFixed(2)} units
              </p>
            </div>
            {result.response.status ? (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 sm:px-2.5 sm:py-1 sm:text-[11px]">
                {result.response.status}
              </span>
            ) : null}
          </div>

          <VoiceClonePreviewPlayer
            label="Output audio"
            name={result.fileName || 'Generated output'}
            meta={result.response.artifact?.downloadUrl
              ? 'Backend artifact URL available'
              : 'Inline audio data generated locally'}
            previewUrl={result.previewUrl}
            fallback="Output was generated, but no preview URL was returned by the backend."
            tone="output"
            downloadUrl={result.downloadUrl}
            downloadFileName={result.fileName}
            downloadLabel="Download"
          />
        </SectionCard>
      ) : null}

      {!isWorkspaceLayout && activeToolTab === 'separate' && stemResult ? (
        <SectionCard className="p-3.5 sm:p-4">
          <div className="flex items-start justify-between gap-2.5 sm:gap-3">
            <div>
              <h3 className="text-[14px] font-semibold text-slate-900 sm:text-[15px]">Extraction result</h3>
              <p className="mt-0.5 text-[10px] leading-4 text-slate-600 sm:text-[11px] sm:leading-5">
                Voice and background stems are ready to preview and download.
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500 sm:text-[11px]">
                Processed duration: {formatDuration(stemResult.durationSec)}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500 sm:text-[11px]">
                VC used: {Math.max(0, Number(stemResult.consumedVcUnits || 0)).toFixed(2)} units
                {Number(stemResult.chargedInr || 0) > 0
                  ? ` | Cost: Rs ${Math.max(0, Number(stemResult.chargedInr || 0)).toFixed(2)}`
                  : ''}
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 sm:px-2.5 sm:py-1 sm:text-[11px]">
              Ready
            </span>
          </div>

          <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 sm:rounded-2xl sm:px-4 sm:py-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[12px] font-semibold text-slate-800 sm:text-sm">Trim both stems together</div>
                <p className="mt-0.5 text-[10px] text-slate-500 sm:text-xs">
                  Apply one trim range to the vocals and background outputs at the same time.
                </p>
              </div>
              <div className="text-[10px] text-slate-500 sm:text-[11px]">
                Duration: {formatDuration(stemResult.durationSec)}
              </div>
            </div>

            <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1 block text-[10px] font-medium text-slate-600 sm:text-[11px]">Trim start (seconds)</span>
                <input
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[12px] text-slate-900 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-offset-2 transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
                  disabled={isVoiceCloneActionBusy}
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  type="number"
                  value={stemTrimStartInput}
                  onChange={(event) => setStemTrimStartInput(event.target.value)}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-medium text-slate-600 sm:text-[11px]">Trim end (seconds)</span>
                <input
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[12px] text-slate-900 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-offset-2 transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
                  disabled={isVoiceCloneActionBusy}
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  type="number"
                  value={stemTrimEndInput}
                  onChange={(event) => setStemTrimEndInput(event.target.value)}
                />
              </label>
              <div className="flex items-end">
                <Button
                  className="w-full"
                  disabled={!canApplyStemTrim}
                  isLoading={isTrimmingStems}
                  type="button"
                  variant="primary"
                  onClick={handleApplyStemTrim}
                >
                  Apply trim
                </Button>
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-500 sm:text-[11px]">
              {trimmedStemResult ? (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 sm:px-2.5 sm:py-1">
                  Trim applied: {formatTrimSeconds(trimmedStemResult.startSec)}s - {formatTrimSeconds(trimmedStemResult.endSec)}s
                </span>
              ) : (
                <span>Trim will update both preview and download links once applied.</span>
              )}
            </div>

            {stemTrimValidationMessage || stemTrimErrorMessage ? (
              <div className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[10px] text-rose-800 sm:rounded-xl sm:text-sm" role="alert">
                {stemTrimErrorMessage || stemTrimValidationMessage}
              </div>
            ) : null}
          </div>

          <div className="mt-2.5 grid gap-2 sm:gap-2.5 lg:grid-cols-2">
            <VoiceClonePreviewPlayer
              label="Voice stem"
              name={activeStemResult?.vocalsFileName || stemResult.vocalsFileName}
              meta={formatDuration(stemResult.durationSec)}
              previewUrl={activeStemResult?.vocalsPreviewUrl || stemResult.vocalsPreviewUrl}
              fallback="Vocals are ready, but no preview URL was returned."
              tone="stem"
              downloadUrl={activeStemResult?.vocalsDownloadUrl || stemResult.vocalsDownloadUrl}
              downloadFileName={activeStemResult?.vocalsFileName || stemResult.vocalsFileName}
              downloadLabel="Download vocals"
            />
            <VoiceClonePreviewPlayer
              label="Background stem"
              name={activeStemResult?.backgroundFileName || stemResult.backgroundFileName}
              meta={formatDuration(stemResult.durationSec)}
              previewUrl={activeStemResult?.backgroundPreviewUrl || stemResult.backgroundPreviewUrl}
              fallback="Background is ready, but no preview URL was returned."
              tone="stem"
              downloadUrl={activeStemResult?.backgroundDownloadUrl || stemResult.backgroundDownloadUrl}
              downloadFileName={activeStemResult?.backgroundFileName || stemResult.backgroundFileName}
              downloadLabel="Download background"
            />
          </div>
        </SectionCard>
      ) : null}

      {shouldShowWorkspaceRail ? (
        <aside className="vf-voice-clone-rail">
          <div className="vf-voice-clone-rail-card">
            <div className="vf-voice-clone-rail-head">
              <div>
                <p className="vf-voices-kicker">Session status</p>
                <h3 className="vf-voice-clone-rail-title">{workspaceResultSummary.title}</h3>
              </div>
              <span className="vf-voice-clone-status-chip">{workspaceResultSummary.status}</span>
            </div>
            <p className="vf-voice-clone-rail-copy">{workspaceResultSummary.detail}</p>
          </div>

          <div className="vf-voice-clone-rail-card">
            <div className="vf-voice-clone-rail-head">
              <h3 className="vf-voice-clone-rail-title">Preview sources</h3>
            </div>
            <div className="vf-voice-clone-preview-stack">
              <VoiceClonePreviewPlayer
                label="Reference audio"
                name={referenceAudio?.name || 'Not selected'}
                meta={formatFileSize(referenceAudio)}
                previewUrl={referencePreviewUrl}
                fallback="Upload a reference clip to preview it here."
                tone="source"
              />
              <VoiceClonePreviewPlayer
                label="Target audio"
                name={targetAudio?.name || 'Not selected'}
                meta={formatFileSize(targetAudio)}
                previewUrl={targetPreviewUrl}
                fallback="Upload a target clip to preview it here."
                tone="source"
              />
            </div>
          </div>

          {result ? (
            <div className="vf-voice-clone-rail-card">
              <div className="vf-voice-clone-rail-head">
                <h3 className="vf-voice-clone-rail-title">Latest output</h3>
                {result.response.status ? <span className="vf-voice-clone-status-chip">{result.response.status}</span> : null}
              </div>
              <VoiceClonePreviewPlayer
                label="Output audio"
                name={result.fileName || 'Generated output'}
                meta={result.response.status ? `Status: ${String(result.response.status)}` : 'Rendered preview'}
                previewUrl={result.previewUrl}
                fallback="Output was generated, but no preview URL was returned by the backend."
                tone="output"
                downloadUrl={result.downloadUrl}
                downloadFileName={result.fileName}
                downloadLabel="Download output"
              />
            </div>
          ) : null}

          {showRuntimeDiagnosticsUi ? (
            <div className="vf-voice-clone-rail-card">
              <button
                type="button"
                className="vf-voice-clone-rail-toggle"
                onClick={() => setRuntimeDiagnosticsExpanded(!showRuntimeDiagnostics)}
                aria-expanded={showRuntimeDiagnostics}
              >
                <div>
                  <p className="vf-voices-kicker">Diagnostics</p>
                  <h3 className="vf-voice-clone-rail-title">{isLoadingOpenVoiceStatus ? 'Checking availability...' : openVoiceProviderStatus.readyLabel}</h3>
                </div>
                {showRuntimeDiagnostics ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {showRuntimeDiagnostics ? (
                <div className="vf-voice-clone-diagnostics">
                  <div className="vf-voice-clone-preview-card">
                    <div className="vf-voice-clone-preview-label">Provider</div>
                    <div className="vf-voice-clone-preview-name">{isLoadingOpenVoiceStatus ? 'Loading...' : openVoiceProviderStatus.activeProviderLabel}</div>
                  </div>
                  <div className="vf-voice-clone-preview-card">
                    <div className="vf-voice-clone-preview-label">Device</div>
                    <div className="vf-voice-clone-preview-name">{openVoiceProviderStatus.device}</div>
                  </div>
                  <div className="vf-voice-clone-inline-actions">
                    <Button
                      type="button"
                      variant="secondary"
                      icon={<RefreshCw size={14} className={isLoadingOpenVoiceStatus ? 'animate-spin' : ''} />}
                      disabled={isLoadingOpenVoiceStatus}
                      onClick={() => {
                        void refreshVoiceCloneStatus(true);
                      }}
                    >
                      Check Availability
                    </Button>
                  </div>
                  {openVoiceStatusError ? <div className="vf-voice-clone-warning">{openVoiceStatusError}</div> : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </aside>
      ) : null}

    </div>
  );
};
