import type { Client } from '@libsql/client/web';
import { queryRow } from '../db/queries';

/**
 * Known feature flag keys. Used to validate flag names and prevent silent
 * typos from enabling/disabling the wrong feature.
 */
const KNOWN_FEATURE_FLAGS = new Set<string>([
  'studio_v2',
  'billing_v2',
  'voice_clone_v2',
  'reader_v2',
  'export_drive_enabled',
  'debug_logging',
  'maintenance_mode',
  // ── Client-side compute feature flags ──────────────────────────────
  'client_side_audio_mixing',    // Use OfflineAudioContext on client
  'client_side_audio_cache',     // Cache TTS audio in IndexedDB
  'client_side_emotion_parsing', // Parse emotion tags on client
  'client_side_text_chunking',   // Chunk long texts on client
  'client_side_audio_convert',   // Convert audio formats on client
  'client_side_voice_preview',   // Generate voice previews on client
  'webgpu_wallpaper',            // Use WebGPU for wallpaper if available
]);

/**
 * Check whether a feature flag (stored in admin_config) is enabled.
 *
 * Features default to **enabled** when no row exists, so new capabilities
 * are opt-out rather than opt-in.
 *
 * Logs a warning for unknown flag names to catch typos early.
 */
export async function isFeatureEnabled(db: Client, featureKey: string): Promise<boolean> {
  if (!KNOWN_FEATURE_FLAGS.has(featureKey)) {
    console.warn(`[featureFlags] Unknown feature flag "${featureKey}" — defaulting to enabled`);
  }
  const row = await queryRow<{ value: string | null }>(
    db,
    'SELECT value FROM admin_config WHERE config_key = ?',
    [featureKey],
  );
  // Default to true if not set (feature enabled by default)
  return !row || row.value !== 'false';
}

/**
 * Upsert a feature flag value in admin_config.
 *
 * Validates the flag key against known flags before writing.
 */
export async function setFeatureEnabled(
  db: Client,
  featureKey: string,
  enabled: boolean,
): Promise<void> {
  if (!KNOWN_FEATURE_FLAGS.has(featureKey)) {
    console.warn(`[featureFlags] Setting unknown feature flag "${featureKey}" to ${enabled}`);
  }
  const now = Date.now();
  const val = String(enabled);
  await db.execute({
    sql: `INSERT INTO admin_config (config_key, value, updated_at, created_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(config_key) DO UPDATE SET value = ?, updated_at = ?`,
    args: [featureKey, val, now, now, val, now],
  });
}
