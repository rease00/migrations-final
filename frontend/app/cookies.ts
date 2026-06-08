import { createCookie } from "react-router";
import type { UiBrandThemeId } from "../src/shared/theme/brandThemes";
import type { UiMotionLevel, UiThemeMode } from "../src/shared/theme/themeDom";

/**
 * Server-side cookie helpers for the SSR theme pipeline.
 *
 * `createCookie` is exported from `react-router` (re-exported in the docs
 * via `@react-router/node` for clarity, but the runtime export lives in
 * the `react-router` core). It is Web-Crypto-based, so the same cookie
 * helpers work in both the Node dev server and the Cloudflare Worker.
 *
 * The keys here are read by the entry server (`entry.server.tsx`) and
 * written by the root `action` (in `app/root.tsx`). The brand theme key is
 * a 1-year max-age so a returning visitor gets the same brand on the
 * first request — no FOUC, no theme flash.
 */

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

const ALLOWED_THEME_MODES: ReadonlySet<UiThemeMode> = new Set<UiThemeMode>([
  "light",
  "dark",
  "system",
]);

const ALLOWED_MOTION_LEVELS: ReadonlySet<UiMotionLevel> = new Set<UiMotionLevel>([
  "off",
  "balanced",
  "rich",
]);

export const THEME_COOKIE_NAME = "vf_ui_theme";
export const BRAND_COOKIE_NAME = "vf_ui_brand_theme";
export const MOTION_COOKIE_NAME = "vf_ui_motion_level";
export const FONT_SCALE_COOKIE_NAME = "vf_ui_font_scale";
export const STATIC_MODE_COOKIE_NAME = "vf_ui_static_mode";

export const themeCookie = createCookie(THEME_COOKIE_NAME, {
  maxAge: ONE_YEAR_SECONDS,
  path: "/",
  sameSite: "lax",
});

export const brandCookie = createCookie(BRAND_COOKIE_NAME, {
  maxAge: ONE_YEAR_SECONDS,
  path: "/",
  sameSite: "lax",
});

export const motionCookie = createCookie(MOTION_COOKIE_NAME, {
  maxAge: ONE_YEAR_SECONDS,
  path: "/",
  sameSite: "lax",
});

export const fontScaleCookie = createCookie(FONT_SCALE_COOKIE_NAME, {
  maxAge: ONE_YEAR_SECONDS,
  path: "/",
  sameSite: "lax",
});

export const staticModeCookie = createCookie(STATIC_MODE_COOKIE_NAME, {
  maxAge: ONE_YEAR_SECONDS,
  path: "/",
  sameSite: "lax",
});

const isThemeMode = (value: unknown): value is UiThemeMode =>
  typeof value === "string" && ALLOWED_THEME_MODES.has(value as UiThemeMode);

const isMotionLevel = (value: unknown): value is UiMotionLevel =>
  typeof value === "string" && ALLOWED_MOTION_LEVELS.has(value as UiMotionLevel);

export interface ResolvedUiThemeSnapshot {
  themeMode: UiThemeMode;
  brandTheme: UiBrandThemeId;
  motionLevel: UiMotionLevel;
  fontScale: number;
  staticMode: boolean;
}

const DEFAULT_FONT_SCALE = 1.0;

/**
 * Parse all five theme cookies off a single `Cookie` header. Falls back
 * to a sensible default for every value that is missing or invalid —
 * callers can use the result unconditionally.
 */
export const parseResolvedUiTheme = async (
  cookieHeader: string | null,
): Promise<ResolvedUiThemeSnapshot> => {
  const [rawTheme, rawBrand, rawMotion, rawFontScale, rawStatic] = await Promise.all([
    themeCookie.parse(cookieHeader),
    brandCookie.parse(cookieHeader),
    motionCookie.parse(cookieHeader),
    fontScaleCookie.parse(cookieHeader),
    staticModeCookie.parse(cookieHeader),
  ]);

  const themeMode: UiThemeMode = isThemeMode(rawTheme) ? rawTheme : "dark";
  const motionLevel: UiMotionLevel = isMotionLevel(rawMotion) ? rawMotion : "rich";

  let fontScale = DEFAULT_FONT_SCALE;
  if (typeof rawFontScale === "number" && Number.isFinite(rawFontScale)) {
    fontScale = rawFontScale;
  } else if (typeof rawFontScale === "string") {
    const parsed = Number(rawFontScale);
    if (Number.isFinite(parsed)) {
      fontScale = parsed;
    }
  }
  if (fontScale < 0.7 || fontScale > 1.5) {
    fontScale = DEFAULT_FONT_SCALE;
  }

  const staticMode = rawStatic === true || rawStatic === "true";

  return {
    themeMode,
    brandTheme:
      typeof rawBrand === "string" && rawBrand.length > 0
        ? (rawBrand as UiBrandThemeId)
        : "vflow",
    motionLevel,
    fontScale,
    staticMode,
  };
};
