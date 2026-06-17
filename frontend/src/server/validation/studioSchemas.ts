/**
 * Request validation schemas for Studio API endpoints (api.v2.studio.ts).
 *
 * The Studio route previously parsed request bodies with inline helpers
 * (sanitizeText, normalizeStudioEngine, toSpeakerConfigs) and ad-hoc
 * interface types. This module provides reusable zod schemas that match
 * the same shapes with full type safety.
 */

import { z } from 'zod';

// ─────────────────────────────────────────────────────────────────────────────
// Primitive helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Non-empty trimmed string. */
const NonEmptyString = z.string().trim().min(1);

/** Safe trimmed string (may be empty). */
const SafeString = z.string().trim();

// ─────────────────────────────────────────────────────────────────────────────
// Engine & Voice helpers
// ─────────────────────────────────────────────────────────────────────────────

export const StudioEngine = z.enum(['VECTOR', 'PRIME', 'PRIME_V2']);
export type StudioEngine = z.infer<typeof StudioEngine>;

// ─────────────────────────────────────────────────────────────────────────────
// Session schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /api/v2/studio/sessions */
export const createStudioSessionSchema = z.object({
  name: z.string().min(1).max(200),
  type: z.enum(['tts', 'voice-clone', 'audio-novel']),
  settings: z.record(z.string(), z.unknown()).optional(),
});
export type CreateStudioSession = z.infer<typeof createStudioSessionSchema>;

/** PATCH /api/v2/studio/sessions/:id */
export const updateStudioSessionSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  status: z.enum(['active', 'paused', 'completed']).optional(),
});
export type UpdateStudioSession = z.infer<typeof updateStudioSessionSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Generation / synthesis schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /api/v2/studio/generations */
export const studioGenerationSchema = z.object({
  sessionId: z.string().min(1),
  text: z.string().min(1).max(10000),
  voiceId: z.string().min(1),
  engine: StudioEngine.default('PRIME'),
  speed: z.coerce.number().min(0.25).max(4.0).default(1),
});
export type StudioGeneration = z.infer<typeof studioGenerationSchema>;

/**
 * POST /api/v2/studio/tts/synthesize
 * Matches the ReaderStudioSynthesizeRequest interface shape.
 */
export const studioSynthesizeSchema = z.object({
  mode: z.enum(['draft', 'standard', 'premium']).optional(),
  text: NonEmptyString.max(50_000),
  requestId: SafeString.max(100).optional(),
  language: SafeString.max(10).default('en-US'),
  voice: SafeString.max(100).default('Kore'),
  engine: StudioEngine.optional(),
  speed: z.coerce.number().min(0.25).max(4.0).optional(),
  pitch: z.coerce.number().min(-12).max(12).optional(),
  speakerConfigs: z
    .array(
      z.object({
        speaker: NonEmptyString.max(100),
        voice: NonEmptyString.max(100),
      }),
    )
    .optional(),
});
export type StudioSynthesize = z.infer<typeof studioSynthesizeSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Modernize / text enhancement schema
// ─────────────────────────────────────────────────────────────────────────────

/** POST /api/v2/studio/reader/modernize */
export const studioModernizeSchema = z.object({
  text: NonEmptyString.max(100_000),
  targetLanguage: SafeString.max(10).default('en-US'),
});
export type StudioModernize = z.infer<typeof studioModernizeSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Export schema (Google Drive)
// ─────────────────────────────────────────────────────────────────────────────

/** POST /api/v2/studio/export/drive */
export const studioExportDriveSchema = z.object({
  fileName: SafeString.max(200).optional(),
  mimeType: z.enum(['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/webm']).optional(),
  googleAccessToken: NonEmptyString,
  audioBase64: NonEmptyString.max(50_000_000),
});
export type StudioExportDrive = z.infer<typeof studioExportDriveSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Speaker config schema (embedded in various requests)
// ─────────────────────────────────────────────────────────────────────────────

export const speakerConfigSchema = z.object({
  speaker: NonEmptyString.max(100),
  voice: NonEmptyString.max(100),
});
export type SpeakerConfig = z.infer<typeof speakerConfigSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Character preset schema
// ─────────────────────────────────────────────────────────────────────────────

/** POST /api/v2/studio/characters */
export const createCharacterPresetSchema = z.object({
  name: NonEmptyString.max(100),
  voiceId: NonEmptyString.max(100),
  description: SafeString.max(1000).optional(),
  engine: StudioEngine.default('PRIME'),
  settings: z
    .object({
      speed: z.coerce.number().min(0.25).max(4.0).optional(),
      pitch: z.coerce.number().min(-12).max(12).optional(),
      stability: z.coerce.number().min(0).max(1).optional(),
    })
    .optional(),
});
export type CreateCharacterPreset = z.infer<typeof createCharacterPresetSchema>;
