import { randomUUID, createHash } from 'node:crypto';
import { getTursoClient } from '@/shared/db/client';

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

const DEFAULT_WATERMARK_EXPIRY_YEARS = 7;
const DEFAULT_LICENSE_ID = 'vf-standard-eula';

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

  const db = getTursoClient();
  await db.execute({
    sql: `INSERT INTO watermark_metadata (id, user_id, audio_key, model, generated_at, expires_at, content_fingerprint, branding_overlay_key, branding_mix_level, license_id, verification_status, extra_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id, data.userId, data.audioKey, data.model, now.toISOString(), expiresAt.toISOString(),
      fingerprint, data.brandingOverlayKey ?? null, data.brandingMixLevel ?? 0.15,
      data.licenseId ?? DEFAULT_LICENSE_ID, 'pending', JSON.stringify(data.extraJson ?? {})
    ]
  });

  return {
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
    verificationStatus: 'pending',
    extraJson: JSON.stringify(data.extraJson ?? {}),
  };
}

export async function getWatermarkByAudioKey(
  audioKey: string,
): Promise<WatermarkRecord | null> {
  const db = getTursoClient();
  const result = await db.execute({
    sql: 'SELECT id, user_id, audio_key, model, generated_at, expires_at, content_fingerprint, branding_overlay_key, branding_mix_level, license_id, verification_status, extra_json FROM watermark_metadata WHERE audio_key = ? LIMIT 1',
    args: [audioKey]
  });
  const row = result.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;

  return {
    id: row.id as string,
    userId: row.user_id as string,
    audioKey: row.audio_key as string,
    model: row.model as string,
    generatedAt: new Date(row.generated_at as string),
    expiresAt: new Date(row.expires_at as string),
    contentFingerprint: row.content_fingerprint as string,
    brandingOverlayKey: (row.branding_overlay_key as string) ?? null,
    brandingMixLevel: (row.branding_mix_level as number) ?? 0.15,
    licenseId: row.license_id as string,
    verificationStatus: row.verification_status as string,
    extraJson: (row.extra_json as string) ?? '{}',
  };
}

export async function getDefaultBranding(): Promise<WatermarkBrandingRecord | null> {
  const db = getTursoClient();
  const result = await db.execute({
    sql: 'SELECT id, name, audio_key, duration_seconds, default_mix_level, language, is_default, created_at, jurisdictions FROM watermark_branding WHERE is_default = 1 LIMIT 1',
    args: []
  });
  const row = result.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;

  return {
    id: row.id as string,
    name: row.name as string,
    audioKey: row.audio_key as string,
    durationSeconds: row.duration_seconds as number,
    defaultMixLevel: row.default_mix_level as number,
    language: (row.language as string) ?? 'en-US',
    isDefault: (row.is_default as boolean) ?? false,
    createdAt: new Date(row.created_at as string),
    jurisdictions: (row.jurisdictions as string) ?? '[]',
  };
}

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
