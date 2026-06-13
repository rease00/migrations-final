import type { TtsEngineKey, VoiceOption } from '@/types';
import type {
  VoiceCloneRenderResponse,
  VoiceCloneJobProgress,
  VoiceCloneJobError,
} from './api';
import type { PersistedVoiceCloneActiveJob } from './workspacePersistence';

export type VoiceCloneResponse = VoiceCloneRenderResponse;
export type SeedVcVersion = 'v1' | 'v2';

export interface CloningResultState {
  previewUrl: string;
  downloadUrl: string;
  fileName: string;
  response: VoiceCloneResponse;
  cloneMode: 'seed_vc' | 'modal_vc';
}

export interface StemExtractionResultState {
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

export interface TrimmedStemExtractionResultState {
  vocalsPreviewUrl: string;
  vocalsDownloadUrl: string;
  vocalsFileName: string;
  backgroundPreviewUrl: string;
  backgroundDownloadUrl: string;
  backgroundFileName: string;
  startSec: number;
  endSec: number;
}

export interface TrimmedSourceMixState {
  previewUrl: string;
  startSec: number;
  endSec: number;
}

export type VoiceUtilityTab = 'clone' | 'separate' | 'library';
export type VoiceCloneTaskKind = 'clone' | 'separate';

export interface VoiceCloneTaskState {
  kind: VoiceCloneTaskKind;
  title: string;
  stage: string;
  detail: string;
  progress: number;
}

export interface VoiceCloneJobRuntimeState extends PersistedVoiceCloneActiveJob {
  progress?: VoiceCloneJobProgress;
  result?: VoiceCloneResponse;
  error?: VoiceCloneJobError;
}

export type VoiceCloneJob = VoiceCloneJobRuntimeState;
export type StemExtractionJob = StemExtractionResultState;

export type VoiceUtilityTabStatusTone = 'ready' | 'usable' | 'down';

export interface VoiceCloningTabContentProps {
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
