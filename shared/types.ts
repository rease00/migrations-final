export interface User {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  emailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Voice {
  id: string;
  name: string;
  description?: string;
  userId: string;
  audioSample?: string;
  isCloned: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Book {
  id: string;
  title: string;
  description?: string;
  coverImage?: string;
  userId: string;
  chapterCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Chapter {
  id: string;
  bookId: string;
  title: string;
  content: string;
  order: number;
  audioUrl?: string;
  duration?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface AudioGeneration {
  id: string;
  userId: string;
  type: 'tts' | 'voice-clone' | 'book-chapter';
  input: string;
  voiceId?: string;
  outputUrl?: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  createdAt: Date;
  completedAt?: Date;
}

export interface StudioProject {
  id: string;
  name: string;
  description?: string;
  userId: string;
  projectType: 'audio-book' | 'podcast' | 'voice-clone' | 'other';
  status: 'draft' | 'in-progress' | 'completed' | 'published';
  createdAt: Date;
  updatedAt: Date;
}

export interface QueueItem {
  id: string;
  projectId: string;
  audioData: string;
  priority: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  retries: number;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  timestamp: string;
}

// ─── Frontend Domain Types ──────────────────────────────────────────

export enum AppScreen {
  ONBOARDING = 'ONBOARDING',
  LOGIN = 'LOGIN',
  USER_ID_SETUP = 'USER_ID_SETUP',
  MAIN = 'MAIN',
  PROFILE = 'PROFILE',
}

export type TtsEngineKey = 'VECTOR' | 'PRIME';
export type ActiveTtsEngineKey = TtsEngineKey;

export interface VoiceOption {
  id: string;
  name: string;
  gender: 'Male' | 'Female' | 'Unknown';
  accent: string;
  geminiVoiceName: string;
  country?: string;
  ageGroup?: string;
  engine?: TtsEngineKey;
  source?: string;
  isDownloaded?: boolean;
  isCloned?: boolean;
  previewUrl?: string;
  accessTier?: 'free' | 'pro';
  isPlanRestricted?: boolean;
}

export interface ClonedVoice extends VoiceOption {
  originalSampleUrl: string;
  dateCreated: number;
  description: string;
  referenceText?: string;
  referenceAudioUrl?: string;
  referenceAudioName?: string;
  referenceArtifactId?: string;
  sourceVoiceId?: string;
  sourceVoiceName?: string;
  sourceVoiceEngine?: TtsEngineKey | string;
}

export interface GenerationSettings {
  voiceId: string;
  speed: number;
  pitch: 'Low' | 'Medium' | 'High';
  language: string;
  emotion?: string;
  style?: string;
  emotionRefId?: string;
  emotionStrength?: number;
  engine: TtsEngineKey;
  helperProvider: 'GEMINI' | 'PERPLEXITY' | 'LOCAL' | 'OAI';
  assistantProviderControlsEnabled?: boolean;
  perplexityApiKey?: string;
  oaiApiKey?: string;
  localLlmUrl?: string;
  geminiApiKey?: string;
  preferUserGeminiKey?: boolean;
  backendApiKey?: string;
  voiceModel?: string;
  geminiTtsServiceUrl?: string;
  runtimeProvider?: string;
  musicTrackId?: string;
  musicVolume?: number;
  speechVolume?: number;
  autoEnhance?: boolean;
  useModelSourceSeparation?: boolean;
  preserveDubVoiceTone?: boolean;
  multiSpeakerEnabled?: boolean;
  speakerMapping?: Record<string, string>;
  uiMotionLevel?: 'off' | 'balanced' | 'rich';
  autoPlayGeneratedAudio?: boolean;
}

export interface VfEngineUsage {
  chars: number;
  vf: number;
}

export interface VfUsageWindow {
  key: string;
  totalChars: number;
  totalVf: number;
  byEngine: Record<ActiveTtsEngineKey, VfEngineUsage>;
}

export interface VfUsageStats {
  unit: 'VF';
  rates: Record<ActiveTtsEngineKey, number>;
  daily: VfUsageWindow;
  monthly: VfUsageWindow;
  lifetime: VfUsageWindow;
  lastRecordedAt?: number;
}

export interface UserWalletStats {
  monthlyFreeRemaining: number;
  monthlyFreeLimit: number;
  vffBalance: number;
  paidVfBalance: number;
  vcFreeBalance?: number;
  vcGrantedBalance?: number;
  vcPaidBalance?: number;
  vcSpendableBalance?: number;
  spendableNowByEngine: Record<ActiveTtsEngineKey, number>;
  vffMonthKey?: string;
  vcMonthKey?: string;
  vnBalance?: number;
}

export interface UserProfile {
  googleId: string;
  name: string;
  email: string;
  avatarUrl?: string;
  userId?: string;
  username?: string;
  role?: 'user' | 'admin';
  isAdmin?: boolean;
  uid?: string;
  phoneNumber?: string;
  providers?: string[];
  adminActor?: {
    uid?: string;
    userId?: string;
    role: string;
    status: string;
    permissions: string[];
    source?: string;
  } | null;
}

export interface UserStats {
  generationsUsed: number;
  isPremium: boolean;
  planName: 'Free' | 'Launcher' | 'Starter' | 'Creator' | 'Pro' | 'Scale' | 'Plus' | 'Enterprise';
  lastResetDate?: string;
  billingCountry?: string;
  vfUsage: VfUsageStats;
  wallet: UserWalletStats;
  limits?: {
    maxCharsPerGeneration: number;
    allowedEngines: ActiveTtsEngineKey[];
    tokenPackDiscountPercent?: number;
    vcTokenPackDiscountPercent?: number;
  };
  features?: {
    earlyAccess: boolean;
  };
}

export interface CharacterProfile {
  id: string;
  name: string;
  voiceId: string;
  gender?: 'Male' | 'Female' | 'Unknown';
  age?: string;
  avatarColor?: string;
  description?: string;
}

export interface HistoryItem {
  id: string;
  text: string;
  audioUrl?: string;
  voiceName: string;
  voiceId?: string;
  timestamp: number;
  duration?: string;
  engine?: TtsEngineKey;
  chars?: number;
  requestId?: string;
  traceId?: string;
  status?: string;
  complianceMetadata?: {
    kycVerified?: boolean;
    invisibleWatermarkApplied?: boolean;
    visibleWatermarksApplied?: boolean;
    audioScrubbedForLiability?: boolean;
    timestamp?: number;
  };
}

export type StudioQueueItemStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'cooldown'
  | 'failed'
  | 'cancelled';

export interface StudioQueueItem {
  id: string;
  order: number;
  label: string;
  status: StudioQueueItemStatus;
  sourceText: string;
  charCount: number;
  requestId?: string;
  jobId?: string;
  audioCacheKey?: string;
  error?: string;
  cooldownUntil?: number;
  startedAt?: number;
  firstAudioAt?: number;
  timeToFirstAudioMs?: number;
  totalGenerationMs?: number;
  settingsSnapshot: GenerationSettings;
  createdAt: number;
  completedAt?: number;
}

export type StudioQueueMasterStatus = 'idle' | 'building' | 'ready';

export interface StudioQueueState {
  items: StudioQueueItem[];
  activeItemId?: string;
  masterOrder: string;
  masterStatus: StudioQueueMasterStatus;
  queueModeEnabled: boolean;
  sourceHash: string;
}

// ─── Library Feature Types ──────────────────────────────────────────

export type ReaderTtsEngine = 'cloud';
export type SpeakerMode = 'single' | 'multi';

export interface SpeakerConfig {
  name: string;
  voice: string;
  inferredGender?: 'male' | 'female' | 'neutral';
  inferredAge?: 'young' | 'adult' | 'elderly';
}

export interface TtsSettings {
  engine: ReaderTtsEngine;
  voice: string;
  speed: number;
  pitch: number;
  language: string;
  speakerMode: SpeakerMode;
  speakerConfigs: SpeakerConfig[];
}

export interface PlaybackState {
  bookId: string | number;
  currentChunkIndex: number;
  currentTime: number;
  isPlaying: boolean;
  isPreloading: boolean;
  totalChunks: number;
  chunkDuration?: number;
}