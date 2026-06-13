/**
 * Watermark Service
 *
 * Manages watermark metadata records for TTS and Voice Clone audio files.
 * Every generated audio file gets a watermark record for legal compliance,
 * content tracking, and integrity verification.
 *
 * Dependencies:
 *  - Drizzle ORM (Turso/libsql via edge HTTP client)
 *  - watermarkMetadata and watermarkBranding tables from shared schema
 *  - node:crypto for content fingerprinting
 */

import { eq } from 'drizzle-orm';
import { randomUUID, createHash } from 'node:crypto';
import { db } from '../db/drizzleClient';
import { watermarkMetadata, watermarkBranding } from '../db/schema';

// ─── Types ──────────────────────────────────────────────────────────────

export interface CreateWatermarkInput {
  userId: string;
  audioKey: string;
  model: string;
  contentFingerprint?: string;
  brandingOverlayKey?: string;
  brandingMixLevel?: number;
  licenseId?: string;
  extraJson?: Record<string, unknown>;
}

export interface WatermarkRecord {
  id: string;
  userId: string;
  audioKey: string;
  model: string;
  generatedAt: Date;
  expiresAt: Date;
  contentFingerprint: string;
  brandingOverlayKey: string | null;
  brandingMixLevel: number;
  licenseId: string;
  verificationStatus: string;
  extraJson: string;
}

export interface WatermarkBrandingRecord {
  id: string;
  name: string;
  audioKey: string;
  durationSeconds: number;
  defaultMixLevel: number;
  language: string;
  isDefault: boolean;
  createdAt: Date;
  jurisdictions: string;
}

// ─── Constants ──────────────────────────────────────────────────────────

/** Default watermark expiry: 7 years from generation (legal compliance). */
const DEFAULT_WATERMARK_EXPIRY_YEARS = 7;

/** Default license ID used when none is provided. */
const DEFAULT_LICENSE_ID = 'vf-standard-eula';

// ─── Service Functions ──────────────────────────────────────────────────

/**
 * Create a new watermark metadata record for a generated audio file.
 *
 * Generates a content fingerprint from the audio key and model if one is
 * not provided. The watermark is set to expire after 7 years by default
 * for legal compliance.
 */
export async function createWatermarkRecord(
  data: CreateWatermarkInput,
): Promise<WatermarkRecord> {
  const id = `wm_${randomUUID().replace(/-/g, '').slice(0, 24)}`;
  const now = new Date();
  const expiresAt = new Date(
    now.getFullYear() + DEFAULT_WATERMARK_EXPIRY_YEARS,
    now.getMonth(),
    now.getDate(),
  );

  const fingerprint =
    data.contentFingerprint ??
    createHash('sha256')
      .update(`${data.audioKey}::${data.model}::${now.toISOString()}`)
      .digest('hex')
      .slice(0, 32);

  const record = {
    id,
    userId: data.userId,
    audioKey: data.audioKey,
    model: data.model,
    generatedAt: now,
    expiresAt,
    contentFingerprint: fingerprint,
    brandingOverlayKey: data.brandingOverlayKey ?? null,
    brandingMixLevel: data.brandingMixLevel ?? 0.15,
    licenseId: data.licenseId ?? DEFAULT_LICENSE_ID,
    verificationStatus: 'pending' as const,
    extraJson: JSON.stringify(data.extraJson ?? {}),
  };

  await db.insert(watermarkMetadata).values(record).run();

  return {
    ...record,
    brandingOverlayKey: record.brandingOverlayKey,
    verificationStatus: record.verificationStatus,
    extraJson: record.extraJson,
  };
}

/**
 * Retrieve the watermark record associated with a given audio key.
 * Returns `null` if no watermark is found.
 */
export async function getWatermarkByAudioKey(
  audioKey: string,
): Promise<WatermarkRecord | null> {
  const row = await db
    .select()
    .from(watermarkMetadata)
    .where(eq(watermarkMetadata.audioKey, audioKey))
    .get();

  if (!row) return null;

  return {
    id: row.id,
    userId: row.userId,
    audioKey: row.audioKey,
    model: row.model,
    generatedAt: row.generatedAt,
    expiresAt: row.expiresAt,
    contentFingerprint: row.contentFingerprint,
    brandingOverlayKey: row.brandingOverlayKey,
    brandingMixLevel: row.brandingMixLevel,
    licenseId: row.licenseId,
    verificationStatus: row.verificationStatus,
    extraJson: row.extraJson ?? '{}',
  };
}

/**
 * Retrieve the default watermark branding audio configuration.
 * Returns `null` if no default branding is configured.
 */
export async function getDefaultBranding(): Promise<WatermarkBrandingRecord | null> {
  const row = await db
    .select()
    .from(watermarkBranding)
    .where(eq(watermarkBranding.isDefault, true))
    .get();

  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    audioKey: row.audioKey,
    durationSeconds: row.durationSeconds,
    defaultMixLevel: row.defaultMixLevel,
    language: row.language ?? 'en-US',
    isDefault: row.isDefault ?? false,
    createdAt: row.createdAt,
    jurisdictions: row.jurisdictions ?? '[]',
  };
}

/**
 * Verify the integrity of a watermark by comparing the stored content
 * fingerprint with an expected value.
 *
 * Returns `true` if the fingerprints match, `false` otherwise.
 * Throws if no watermark exists for the given audio key.
 */
export async function verifyWatermarkIntegrity(
  audioKey: string,
  expectedFingerprint: string,
): Promise<boolean> {
  const watermark = await getWatermarkByAudioKey(audioKey);

  if (!watermark) {
    throw new Error(
      `No watermark record found for audio key: ${audioKey}`,
    );
  }

  return watermark.contentFingerprint === expectedFingerprint;
}
