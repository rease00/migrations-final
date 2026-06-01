'use client';

import { useEffect } from 'react';
import { useUiStore } from '../../features/workspace/stores/useUiStore';
import { STORAGE_KEYS } from '../../shared/storage/keys';
import { readStorageString } from '../../shared/storage/localStore';
import {
  applyBrandThemeToDocument,
  applyMotionLevelToDocument,
  applyStaticModeToDocument,
  applyThemeModeToDocument,
  readUiBrandThemeFromStorage,
  readUiMotionLevelFromStorage,
  readUiThemeModeFromStorage,
  type ResolvedUiThemeMode,
} from '../../shared/theme/themeDom';

export function AppThemeBootstrap() {
  const { uiTheme, uiBrandTheme, uiMotionLevel, uiStaticMode, uiFontScale, setResolvedTheme } = useUiStore();

  // One-time boot initialization & migration logic
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const storedMotionRaw = readStorageString(STORAGE_KEYS.uiMotionLevel);
    const hasStoredMotion = typeof storedMotionRaw === 'string' && storedMotionRaw.trim().length > 0;
    const resolvedStoredMotion = readUiMotionLevelFromStorage(storedMotionRaw);
    const shouldUpgradeLegacyOff = (!hasStoredMotion || resolvedStoredMotion === 'off') && !motionMedia.matches;
    const motionLevel = hasStoredMotion
      ? resolvedStoredMotion
      : motionMedia.matches
        ? 'off'
        : 'rich';
    if (shouldUpgradeLegacyOff && motionLevel !== resolvedStoredMotion) {
      try {
        window.localStorage.setItem(STORAGE_KEYS.uiMotionLevel, motionLevel);
      } catch {
        // ignore storage failures
      }
    }
  }, []);

  // Reactive updates to document theme
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    
    const themeMode = readUiThemeModeFromStorage(uiTheme);
    const updateTheme = () => {
      const resolved = themeMode === 'system' ? (media.matches ? 'dark' : 'light') : themeMode;
      setResolvedTheme(resolved);
      return applyThemeModeToDocument(document, themeMode, resolved);
    };

    let cleanupTheme = updateTheme();
    const handleSystemThemeChange = () => {
      cleanupTheme();
      cleanupTheme = updateTheme();
    };

    if (themeMode === 'system') {
      media.addEventListener('change', handleSystemThemeChange);
      return () => {
        media.removeEventListener('change', handleSystemThemeChange);
        cleanupTheme();
      };
    }
    return () => cleanupTheme();
  }, [uiTheme, setResolvedTheme]);

  // Reactive updates to brand theme
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const brandTheme = readUiBrandThemeFromStorage(uiBrandTheme);
    return applyBrandThemeToDocument(document, brandTheme);
  }, [uiBrandTheme]);

  // Reactive updates to motion level
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const motionLevel = readUiMotionLevelFromStorage(uiMotionLevel);
    return applyMotionLevelToDocument(document, motionLevel);
  }, [uiMotionLevel]);

  // Reactive updates to static mode
  useEffect(() => {
    if (typeof window === 'undefined') return;
    applyStaticModeToDocument(document, uiStaticMode);
  }, [uiStaticMode]);

  // Reactive updates to font scale
  useEffect(() => {
    if (typeof window === 'undefined') return;
    document.documentElement.style.fontSize = `${uiFontScale * 100}%`;
  }, [uiFontScale]);

  return null;
}
