/// <reference types="vite/client" />

/**
 * VITE_ environment variables exposed to the browser.
 * All VITE_-prefixed vars are statically replaced by Vite at build time.
 */
interface ImportMetaEnv {
  /** R2 public audio URL for direct browser access */
  readonly VITE_R2_AUDIO_URL?: string;
  /** Better-Auth URL override (for SSR/SSG) */
  readonly VITE_BETTER_AUTH_URL?: string;
  /** Email verification continue URL */
  readonly VITE_AUTH_EMAIL_VERIFY_CONTINUE_URL?: string;

  // ── .env.example documented vars ──────────────────────────────────────

  /** Razorpay key ID (client-side) */
  readonly VITE_RAZORPAY_KEY_ID?: string;
  /** Novel app URL (external iframe) */
  readonly VITE_NOVEL_APP_URL?: string;
  /** Admin login email auto-fill (dev only) */
  readonly VITE_ADMIN_LOGIN_EMAIL?: string;
  /** Comma-separated admin email allowlist */
  readonly VITE_ADMIN_EMAIL_ALLOWLIST?: string;
  /** API base URL override */
  readonly VITE_API_BASE_URL?: string;
  /** Audio CDN base URL (in front of R2) */
  readonly VITE_AUDIO_CDN_BASE_URL?: string;
  /** Demo audio base URL (landing page) */
  readonly VITE_DEMO_AUDIO_BASE?: string;
  /** Browser phonemizer URL */
  readonly VITE_BROWSER_PHONEMIZER_URL?: string;
  /** Voice clone max audio bytes */
  readonly VITE_VOICE_CLONE_MAX_AUDIO_BYTES?: string;
  /** OpenVoice max audio bytes */
  readonly VITE_OPENVOICE_MAX_AUDIO_BYTES?: string;
  /** Frontend observability toggle */
  readonly VITE_FRONTEND_OBSERVABILITY_ENABLED?: string;
  /** Frontend error sample rate */
  readonly VITE_FRONTEND_ERROR_SAMPLE_RATE?: string;
  /** Enable dev UID header (local dev only) */
  readonly VITE_ENABLE_DEV_UID_HEADER?: string;
  /** Enable resource monitor */
  readonly VITE_ENABLE_RESOURCE_MONITOR?: string;
  /** Enable resource monitor long task tracking */
  readonly VITE_ENABLE_RESOURCE_MONITOR_LONGTASK?: string;
  /** Sentry DSN */
  readonly VITE_SENTRY_DSN?: string;
  /** Sentry environment */
  readonly VITE_SENTRY_ENV?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
