/**
 * R2 Key Schema
 *
 * Canonical key-generation helpers for all JSON payload objects stored in R2.
 * Every key follows a `v<version>/category/id.json` convention for clean
 * prefix listing, human-readable bucket browsing, and schema migration support.
 *
 * When the data format for a key type changes, increment the version constant
 * below to generate new keys. Old keys remain readable but new writes use the
 * new prefix.
 *
 * Usage:
 *   import { adminRecordKey, profileKey } from './r2Keys';
 *   const key = adminRecordKey('rec_abc123');
 *   // → "v1/admin/records/rec_abc123.json"
 */

// ─── Schema Version ─────────────────────────────────────────────────

/**
 * Current R2 key schema version.
 * Bump this when the serialization format for any key type changes.
 * Old keys with previous versions remain readable via prefix listing.
 */
const R2_KEY_VERSION = 'v1';

// ─── Key Builders ───────────────────────────────────────────────────

/** Build a namespaced key with the current schema version. */
function key(parts: string[]): string {
  return `${R2_KEY_VERSION}/${parts.join('/')}`;
}

/** Build a namespaced key with a file extension. */
function keyWithExt(parts: string[], ext: string = 'json'): string {
  return `${R2_KEY_VERSION}/${parts.join('/')}.${ext}`;
}

// ─── Admin ──────────────────────────────────────────────────────────

/** Admin record (generic admin-managed entity). */
export const adminRecordKey = (recordId: string): string =>
  keyWithExt(['admin', 'records', recordId]);

/** Admin audit event. */
export const auditEventKey = (eventId: string): string =>
  keyWithExt(['admin', 'audit', eventId]);

/** Admin config entry. */
export const adminConfigKey = (cfgKey: string): string =>
  keyWithExt(['admin', 'config', cfgKey]);

// ─── Billing ────────────────────────────────────────────────────────

/** Stripe webhook event. */
export const webhookEventKey = (eventId: string): string =>
  keyWithExt(['billing', 'webhooks', eventId]);

/** Billing operation (charge, refund, credit, etc.). */
export const billingOpKey = (opId: string): string =>
  keyWithExt(['billing', 'ops', opId]);

// ─── Voice Clone ────────────────────────────────────────────────────

/** Voice clone job. */
export const voiceCloneJobKey = (jobId: string): string =>
  keyWithExt(['voice-clone', jobId]);

// ─── Studio ─────────────────────────────────────────────────────────

/** Studio generation record. */
export const studioGenerationKey = (genId: string): string =>
  keyWithExt(['studio', 'gen', genId]);

// ─── TTS ────────────────────────────────────────────────────────────

/** Monthly TTS history blob (all generations for a user in a given month). */
export const ttsHistoryKey = (uid: string, month: string): string =>
  keyWithExt(['tts', uid, month]);

// ─── Support ────────────────────────────────────────────────────────

/** Support conversation. */
export const supportConvKey = (convId: string): string =>
  keyWithExt(['support', 'conv', convId]);

/** Support message. */
export const supportMsgKey = (msgId: string): string =>
  keyWithExt(['support', 'msg', msgId]);

// ─── User ───────────────────────────────────────────────────────────

/** User profile (extended metadata beyond the DB user row). */
export const profileKey = (uid: string): string =>
  keyWithExt(['profiles', uid]);

/** User character (voice-character mapping). */
export const characterKey = (charId: string): string =>
  keyWithExt(['characters', charId]);

// ─── Audio / TTS ────────────────────────────────────────────────────

/** TTS audio output for a user's generation. */
export const ttsAudioKey = (uid: string, generationId: string): string =>
  keyWithExt(['tts', uid, generationId], 'wav');

/** Studio TTS audio for a user's generation. */
export const studioAudioKey = (uid: string, genId: string): string =>
  keyWithExt(['audio', uid, 'studio', genId], 'wav');

/** Novel/chapter TTS audio (draft stage). */
export const novelAudioKey = (uid: string, bookId: string, chapterId: string): string =>
  keyWithExt(['audio', uid, 'novel', 'draft', bookId, chapterId], 'wav');

/** Published book chapter audio. */
export const publishedChapterAudioKey = (bookId: string, chapterId: string): string =>
  keyWithExt(['books', bookId, `${chapterId}_audio`], 'wav');

// ─── Invoices ───────────────────────────────────────────────────────

/** Invoice PDF document. */
export const invoicePdfKey = (uid: string, invoiceId: string): string =>
  keyWithExt(['invoices', uid, invoiceId], 'pdf');

/** Invoice metadata JSON. */
export const invoiceMetaKey = (uid: string, invoiceId: string): string =>
  keyWithExt(['invoices', uid, `${invoiceId}_metadata`]);

// ─── Agreements ─────────────────────────────────────────────────────

/** Signed legal agreement PDF. */
export const agreementPdfKey = (uid: string, type: string, version: string, timestamp: number): string =>
  keyWithExt(['agreements', uid, `${type}_${version}_${timestamp}`], 'pdf');

// ─── KYC ────────────────────────────────────────────────────────────

/** KYC identity document. */
export const kycDocumentKey = (uid: string, docType: string, timestamp: number, ext: string): string =>
  keyWithExt(['kyc', uid, `${docType}_${timestamp}`], ext);

// ─── History ────────────────────────────────────────────────────────

/** TTS generation history metadata. */
export const historyMetadataKey = (uid: string, genId: string): string =>
  keyWithExt(['history', uid, genId]);

// ─── Billing Logs ───────────────────────────────────────────────────

/** Billing operational log entry. */
export const billingLogKey = (uid: string, logId: string): string =>
  keyWithExt(['billing-logs', uid, logId]);

/** Billing receipt (Stripe session record). */
export const billingReceiptKey = (uid: string, sessionId: string): string =>
  keyWithExt(['receipts', uid, sessionId]);

// ─── Artifacts ──────────────────────────────────────────────────────

/** Generation artifact (voice-clone samples, etc.). */
export const artifactKey = (uid: string, artifactType: string, artifactId: string): string =>
  key(['artifacts', uid, artifactType, artifactId]);

// ─── Watermarks ─────────────────────────────────────────────────────

/** Watermark metadata for an audio file. */
export const watermarkMetaKey = (audioKey: string): string =>
  keyWithExt(['watermarks', 'meta', audioKey.replace(/\//g, '_')]);

/** Watermark branding audio overlay. */
export const watermarkBrandingKey = (brandId: string): string =>
  keyWithExt(['watermarks', 'branding', brandId], 'mp3');

// ─── Voice Clones ───────────────────────────────────────────────────

/** Voice clone sample audio. */
export const voiceCloneSampleKey = (uid: string, cloneId: string): string =>
  keyWithExt(['voice-clones', uid, cloneId, 'sample'], 'wav');

/** Legacy voice clone sample (inline path, no v1 versioning). */
// Kept for backward compatibility during migration from unversioned keys.
// Remove once all old voice-clone data has been migrated or expired.
export const voiceCloneSampleKeyLegacy = (uid: string, cloneId: string): string =>
  `voice-clones/${uid}/${cloneId}/sample.wav`;

// ─── Namespace Export (backward compat with r2-native.ts consumers) ─

/**
 * Backward-compatible r2Keys namespace matching the original r2-native.ts
 * export shape. Each method now delegates to the versioned (v1/) helpers above.
 * Files importing `{ r2Keys }` from `@/lib/r2-native` will automatically
 * receive these versioned keys.
 */
export const r2Keys = {
  ttsAudio: ttsAudioKey,
  voiceSample: voiceCloneSampleKey,
  watermarkMeta: watermarkMetaKey,
  watermarkBranding: watermarkBrandingKey,
  billingReceipt: billingReceiptKey,
  billingLog: billingLogKey,
  artifact: artifactKey,
  invoicePdf: invoicePdfKey,
  invoiceMeta: invoiceMetaKey,
  agreementPdf: agreementPdfKey,
  kycDocument: kycDocumentKey,
  historyMetadata: historyMetadataKey,
  studioAudio: studioAudioKey,
  novelAudio: novelAudioKey,
  publishedChapterAudio: publishedChapterAudioKey,
  adminRecord: adminRecordKey,
  auditEvent: auditEventKey,
  adminConfig: adminConfigKey,
  webhookEvent: webhookEventKey,
  billingOp: billingOpKey,
  voiceCloneJob: voiceCloneJobKey,
  studioGeneration: studioGenerationKey,
  ttsHistory: ttsHistoryKey,
  supportConv: supportConvKey,
  supportMsg: supportMsgKey,
  profile: profileKey,
  character: characterKey,
};

// ─── Common Key Pattern Helpers ─────────────────────────────────────

/**
 * Check if an R2 key matches a given prefix (e.g. "v1/admin/").
 */
export function matchesPrefix(r2Key: string, prefix: string): boolean {
  return r2Key.startsWith(prefix);
}

/**
 * Extract the user ID from a user-scoped key.
 * Works with all known key patterns including profiles, invoices, agreements,
 * KYC, history, audio, tts, billing-logs, and artifacts.
 * Returns null if the key doesn't match a known user-scoped pattern.
 */
export function extractUserId(r2Key: string): string | null {
  // Match patterns like: v1/profiles/{uid}.json or v1/invoices/{uid}/{id}.pdf
  const profileMatch = r2Key.match(/^v1\/profiles\/([^/]+)\.json$/);
  if (profileMatch?.[1]) return profileMatch[1];
  const invoiceMatch = r2Key.match(/^v1\/invoices\/([^/]+)\//);
  if (invoiceMatch?.[1]) return invoiceMatch[1];
  const agreementMatch = r2Key.match(/^v1\/agreements\/([^/]+)\//);
  if (agreementMatch?.[1]) return agreementMatch[1];
  const kycMatch = r2Key.match(/^v1\/kyc\/([^/]+)\//);
  if (kycMatch?.[1]) return kycMatch[1];
  // Audio/studio/novel keys: v1/audio/{uid}/...
  const audioMatch = r2Key.match(/^v1\/audio\/([^/]+)\//);
  if (audioMatch?.[1]) return audioMatch[1];
  // TTS keys: v1/tts/{uid}/...
  const ttsMatch = r2Key.match(/^v1\/tts\/([^/]+)\//);
  if (ttsMatch?.[1]) return ttsMatch[1];
  // History keys: v1/history/{uid}/...
  const historyMatch = r2Key.match(/^v1\/history\/([^/]+)\//);
  if (historyMatch?.[1]) return historyMatch[1];
  // Billing-logs keys: v1/billing-logs/{uid}/...
  const billingLogMatch = r2Key.match(/^v1\/billing-logs\/([^/]+)\//);
  if (billingLogMatch?.[1]) return billingLogMatch[1];
  // Artifact keys: v1/artifacts/{uid}/...
  const artifactMatch = r2Key.match(/^v1\/artifacts\/([^/]+)\//);
  if (artifactMatch?.[1]) return artifactMatch[1];
  // Receipt/billing-receipt keys: v1/receipts/{uid}/...
  const receiptMatch = r2Key.match(/^v1\/receipts\/([^/]+)\//);
  if (receiptMatch?.[1]) return receiptMatch[1];
  // Voice-clone keys: v1/voice-clones/{uid}/...
  const voiceCloneMatch = r2Key.match(/^v1\/voice-clones\/([^/]+)\//);
  if (voiceCloneMatch?.[1]) return voiceCloneMatch[1];
  return null;
}
