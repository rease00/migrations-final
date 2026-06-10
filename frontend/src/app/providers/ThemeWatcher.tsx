import { useEffect, useRef } from 'react';
import { useUiStore } from '@/features/workspace/stores/useUiStore';
import {
  applyThemeModeToDocument,
  applyBrandThemeToDocument,
  applyMotionLevelToDocument,
  applyStaticModeToDocument,
  applyFontScaleToDocument,
  type UiThemeMode,
  type ResolvedUiThemeMode,
} from '@/shared/theme/themeDom';
import { writeThemeCookie } from '@/shared/theme/themeCookie';
import type { UiBrandThemeId } from '@/shared/theme/brandThemes';
import type { UiMotionLevel } from '@/shared/theme/themeDom';

/**
 * Resolve the effective "light" / "dark" from a theme mode and
 * the system `prefers-color-scheme` media query.
 */
const resolveEffectiveTheme = (
  uiTheme: string,
  systemDark: boolean,
): ResolvedUiThemeMode => {
  if (uiTheme === 'light') return 'light';
  if (uiTheme === 'dark') return 'dark';
  // uiTheme === 'system'
  return systemDark ? 'dark' : 'light';
};

/**
 * ThemeWatcher — reactive bridge between the Zustand UI store and the DOM.
 *
 * Any component that calls `useUiStore().setUiTheme('dark')` will trigger
 * this watcher to:
 *  1. Resolve the effective theme (handling 'system' mode via matchMedia)
 *  2. Apply the theme to the document (body classes, data attributes)
 *  3. Update `resolvedTheme` in the store so other selectors stay consistent
 *  4. Write the corresponding cookie so the SSR pipeline picks it up
 *     on the next page load
 *  5. Sync brand theme, motion level, static mode, and font scale
 *
 * Place this once inside the React tree (e.g. inside `FullAppProviders`).
 */
export function ThemeWatcher() {
  const uiTheme = useUiStore((s) => s.uiTheme);
  const resolvedTheme = useUiStore((s) => s.resolvedTheme);
  const uiBrandTheme = useUiStore((s) => s.uiBrandTheme);
  const uiMotionLevel = useUiStore((s) => s.uiMotionLevel);
  const uiStaticMode = useUiStore((s) => s.uiStaticMode);
  const uiFontScale = useUiStore((s) => s.uiFontScale);
  const setResolvedTheme = useUiStore((s) => s.setResolvedTheme);

  // Track initial mount to avoid SSR mismatch
  const hydrated = useRef(false);
  useEffect(() => {
    hydrated.current = true;
  }, []);

  // Resolve effective theme on uiTheme changes, subscribe to system
  // preference changes when in 'system' mode, and keep the store's
  // `resolvedTheme` in sync.
  useEffect(() => {
    if (!hydrated.current || typeof document === 'undefined') return undefined;

    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const effective = resolveEffectiveTheme(uiTheme, media.matches);
      // Update store so other subscribers see the correct resolved theme
      setResolvedTheme(effective);
      // Apply to DOM
      applyThemeModeToDocument(document, uiTheme as UiThemeMode, effective);
      writeThemeCookie('theme', uiTheme);
    };

    apply();

    // Only listen to system changes when mode is 'system'
    if (uiTheme === 'system') {
      const handler = () => apply();
      media.addEventListener('change', handler);
      return () => media.removeEventListener('change', handler);
    }

    return undefined;
  }, [uiTheme, setResolvedTheme]);

  // Keep DOM in sync when resolvedTheme changes independently
  // (e.g. from ThemeStoreHydration on initial load)
  useEffect(() => {
    if (!hydrated.current || typeof document === 'undefined') return;
    applyThemeModeToDocument(document, uiTheme as UiThemeMode, resolvedTheme);
  }, [resolvedTheme, uiTheme]);

  // Sync brand theme → DOM + cookie
  useEffect(() => {
    if (!hydrated.current || typeof document === 'undefined') return;
    applyBrandThemeToDocument(document, uiBrandTheme as UiBrandThemeId);
    writeThemeCookie('brand', uiBrandTheme);
  }, [uiBrandTheme]);

  // Sync motion level → DOM + cookie
  useEffect(() => {
    if (!hydrated.current || typeof document === 'undefined') return;
    applyMotionLevelToDocument(document, uiMotionLevel as UiMotionLevel);
    writeThemeCookie('motion', uiMotionLevel);
  }, [uiMotionLevel]);

  // Sync static mode → DOM + cookie
  useEffect(() => {
    if (!hydrated.current || typeof document === 'undefined') return;
    applyStaticModeToDocument(document, uiStaticMode);
    writeThemeCookie('staticMode', String(uiStaticMode));
  }, [uiStaticMode]);

  // Sync font scale → DOM + cookie
  useEffect(() => {
    if (!hydrated.current || typeof document === 'undefined') return;
    const cleanup = applyFontScaleToDocument(document, uiFontScale);
    writeThemeCookie('fontScale', String(uiFontScale));
    return () => cleanup();
  }, [uiFontScale]);

  // Sync data-theme-mode on <html> (SSR-only attribute that needs client update)
  useEffect(() => {
    if (!hydrated.current || typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme-mode', uiTheme);
  }, [uiTheme]);

  return null;
}
