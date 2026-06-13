/**
 * V-Flow AI — Extracted Zod Schema Types
 *
 * Auto-generated from `frontend/src/server/validation/requestSchemas.ts`
 * and `frontend/src/server/validation/studioSchemas.ts`.
 * These are the `z.infer<>` TypeScript types derived from Zod schemas.
 *
 * Generated: 2026-06-11T12:00:00.000Z
 */

// ─── Account Schemas ──────────────────────────────────────────────

/** POST /api/v2/account/profile */
export interface ProfileUpdate {
  userId?: string;
  displayName?: string;
  email?: string;
  billingProfile?: {
    companyName?: string;
    billingEmail?: string;
    phone?: string;
    taxId?: string;
    addressLine1?: string;
    addressLine2?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
  forceUserId?: boolean;
}

/** POST /api/v2/account/delete */
export interface AccountDelete {
  confirmationPhrase: 'DELETE_MY_ACCOUNT';
  reason?: string;
}

/** POST /api/v2/account/kyc */
export type KycSubmit =
  | { action: 'create-session' }
  | { action: 'sign-agreement'; version: string };

/** POST /api/v2/account/notification-preferences */
export interface NotificationPreferences {
  emailNotifications?: boolean;
  pushNotifications?: boolean;
  inAppNotifications?: boolean;
  marketingEmails?: boolean;
  productUpdates?: boolean;
  billingAlerts?: boolean;
  weeklyDigest?: boolean;
}

/** POST /api/v2/account/support/messages */
export interface SupportMessage {
  conversationId?: string;
  message: string;
  attachments?: Array<{
    name: string;
    url: string;
    contentType: string;
  }>;
}

// ─── Billing Schemas ──────────────────────────────────────────────

/** POST /api/v2/billing/checkout-session */
export interface CheckoutSession {
  planKey: 'free' | 'launcher' | 'starter' | 'creator' | 'pro' | 'scale';
  cycle?: 'monthly' | 'annual';
  successUrl?: string;
  cancelUrl?: string;
  couponCode?: string;
}

/** POST /api/v2/billing/coupons/redeem */
export interface CouponRedeem {
  code: string;
}

/** POST /api/v2/billing/wallet/vc/convert */
export interface WalletConvert {
  amount: number;
  sourceCurrency?: 'VF' | 'VC' | 'VN';
  targetCurrency?: 'VF' | 'VC' | 'VN';
}

// ─── TTS Schemas ──────────────────────────────────────────────────

/** POST /api/v2/tts/v2/jobs */
export interface TtsJobCreate {
  text: string;
  voiceId?: string;
  voiceSettings?: {
    speed?: number;
    pitch?: number;
    stability?: number;
  };
  engine?: 'VECTOR' | 'PRIME';
  outputFormat?: 'mp3' | 'wav' | 'opus';
}

// ─── Voice Clone Schemas ──────────────────────────────────────────

/** POST /api/v2/voice-clone/jobs */
export interface VoiceCloneJob {
  name: string;
  refAudioBase64: string;
  refAudioContentType?: 'audio/mpeg' | 'audio/wav' | 'audio/ogg' | 'audio/webm' | 'audio/mp4';
  description?: string;
  consent: true;
}

// ─── Publishing Schemas ───────────────────────────────────────────

/** POST /api/v2/publishing/books */
export interface PublishBook {
  title: string;
  description?: string;
  genre?: string;
  language?: string;
  coverUrl?: string;
  status?: 'draft' | 'published' | 'archived';
  chapterPrice?: number;
  fullNovelPrice?: number;
}

/** POST /api/v2/publishing/import */
export interface PublishImport {
  source?: 'text' | 'pdf' | 'image' | 'url';
  content?: string;
  url?: string;
}

// ─── Studio Schemas (from studioSchemas.ts) ───────────────────────

/** POST /api/v2/studio/sessions */
export interface CreateStudioSession {
  name: string;
  type: 'tts' | 'voice-clone' | 'audio-novel';
  settings?: Record<string, unknown>;
}

/** PATCH /api/v2/studio/sessions/:id */
export interface UpdateStudioSession {
  name?: string;
  status?: 'active' | 'paused' | 'completed';
}

/** POST /api/v2/studio/generations */
export interface StudioGeneration {
  sessionId: string;
  text: string;
  voiceId: string;
  engine?: 'VECTOR' | 'PRIME';
  speed?: number;
}

/** POST /api/v2/studio/tts/synthesize */
export interface StudioSynthesize {
  mode?: 'draft' | 'standard' | 'premium';
  text: string;
  requestId?: string;
  language?: string;
  voice?: string;
  engine?: 'VECTOR' | 'PRIME';
  speed?: number;
  pitch?: number;
  speakerConfigs?: Array<{
    speaker: string;
    voice: string;
  }>;
}

/** POST /api/v2/studio/modernize */
export interface StudioModernize {
  text: string;
  targetLanguage?: string;
}

// ─── Shared Primitives ────────────────────────────────────────────

export type PlanKey = 'free' | 'launcher' | 'starter' | 'creator' | 'pro' | 'scale';
export type TtsEngine = 'VECTOR' | 'PRIME';
