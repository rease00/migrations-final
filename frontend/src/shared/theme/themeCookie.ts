import type { UiBrandThemeId } from './brandThemes';
import type { UiMotionLevel, UiThemeMode } from './themeDom';

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

const ALLOWED_THEME_MODES: ReadonlySet<UiThemeMode> = new Set<UiThemeMode>([
  'light',
  'dark',
  'system',
]);

const ALLOWED_MOTION_LEVELS: ReadonlySet<UiMotionLevel> = new Set<UiMotionLevel>([
  'off',
  'balanced',
  'rich',
]);

const ALLOWED_BRAND_IDS: ReadonlySet<UiBrandThemeId> = new Set<UiBrandThemeId>([
  'vflow',
  'neon',
  'aurora',
  'sunset',
  'emerald',
  'midnight',
]);

/**
 * Client-side cookie writers for the SSR theme pipeline.
 *
 * `app/cookies.ts` reads these cookies on the server (it uses the same
 * keys and 1-year max-age). Components that change the theme write to
 * both `localStorage` (for fast client access) and `document.cookie`
 * (so the next SSR request picks up the change).
 *
 * These helpers are client-only — `document.cookie` is not available
 * on the Cloudflare Worker isolate and is not needed there.
 */
export type ThemeCookieKey = 'theme' | 'brand' | 'motion' | 'fontScale' | 'staticMode';

interface CookieWriteOptions {
  /** Bypass the `typeof document === 'undefined'` guard (used by tests). */
  force?: boolean;
}

const writeCookie = (name: string, value: string, options: CookieWriteOptions = {}): void => {
  if (typeof document === 'undefined' && !options.force) {
    return;
  }
  if (typeof document === 'undefined') {
    return;
  }
  const sameSite = 'Lax' as const;
  const maxAge = ONE_YEAR_SECONDS;
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=${sameSite}`;
};

const isThemeMode = (value: string): value is UiThemeMode =>
  ALLOWED_THEME_MODES.has(value as UiThemeMode);

const isMotionLevel = (value: string): value is UiMotionLevel =>
  ALLOWED_MOTION_LEVELS.has(value as UiMotionLevel);

const isBrandId = (value: string): value is UiBrandThemeId =>
  ALLOWED_BRAND_IDS.has(value as UiBrandThemeId);

export const writeThemeCookie = (key: ThemeCookieKey, value: string, options?: CookieWriteOptions): boolean => {
  switch (key) {
    case 'theme': {
      if (!isThemeMode(value)) return false;
      writeCookie('vf_ui_theme', value, options);
      return true;
    }
    case 'brand': {
      if (!isBrandId(value)) return false;
      writeCookie('vf_ui_brand_theme', value, options);
      return true;
    }
    case 'motion': {
      if (!isMotionLevel(value)) return false;
      writeCookie('vf_ui_motion_level', value, options);
      return true;
    }
    case 'fontScale': {
      const numeric = Number(value);
      if (!Number.isFinite(numeric) || numeric < 0.7 || numeric > 1.5) return false;
      writeCookie('vf_ui_font_scale', String(numeric), options);
      return true;
    }
    case 'staticMode': {
      if (value !== 'true' && value !== 'false') return false;
      writeCookie('vf_ui_static_mode', value, options);
      return true;
    }
    default:
      return false;
  }
};
