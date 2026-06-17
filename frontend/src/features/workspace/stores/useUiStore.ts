import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { WorkspaceTab as Tab } from '@/features/workspace/model/tabs';
import type { AdminOpsTab } from '@/app/workspace/mainAppHelpers';
import type { SidebarMode, StudioRailTab } from '@/features/studio/model/layout';
import type { UiTheme } from '@/app/workspace/studioTypes';
import type { UiBrandThemeId } from '@/shared/theme/brandThemes';
import type { UiMotionLevel } from '@/shared/theme/themeDom';
import { STORAGE_KEYS } from '@/shared/storage/keys';
import { readStorageString, writeStorageString } from '@/shared/storage/localStore';
import { resolveSidebarMode, resolveStudioRailTab } from '@/features/studio/model/layout';

export interface UiState {
  viewportHeight: number;
  activeTab: Tab;
  initialAdminOpsTab: AdminOpsTab;
  isMobileMenuOpen: boolean;
  sidebarMode: SidebarMode;
  isCreditsSurfaceOpen: boolean;
  studioRailTab: StudioRailTab;
  mountedWorkspaceTabs: Partial<Record<Tab, true>>;
  showSettings: boolean;
  expandedHistoryItemKey: string | null;
  uiTheme: UiTheme;
  resolvedTheme: 'light' | 'dark';
  uiBrandTheme: UiBrandThemeId;
  uiMotionLevel: UiMotionLevel;
  uiStaticMode: boolean;
  uiFontScale: number;

  // Actions
  setViewportHeight: (height: number | ((prev: number) => number)) => void;
  setActiveTab: (tab: Tab) => void;
  setInitialAdminOpsTab: (tab: AdminOpsTab) => void;
  setIsMobileMenuOpen: (isOpen: boolean | ((prev: boolean) => boolean)) => void;
  setSidebarMode: (mode: SidebarMode | ((prev: SidebarMode) => SidebarMode)) => void;
  setIsCreditsSurfaceOpen: (isOpen: boolean | ((prev: boolean) => boolean)) => void;
  setStudioRailTab: (tab: StudioRailTab | ((prev: StudioRailTab) => StudioRailTab)) => void;
  setMountedWorkspaceTabs: (tabs: Partial<Record<Tab, true>> | ((prev: Partial<Record<Tab, true>>) => Partial<Record<Tab, true>>)) => void;
  setShowSettings: (show: boolean | ((prev: boolean) => boolean)) => void;
  setExpandedHistoryItemKey: (key: string | null | ((prev: string | null) => string | null)) => void;
  setUiTheme: (theme: UiTheme | ((prev: UiTheme) => UiTheme)) => void;
  setResolvedTheme: (theme: 'light' | 'dark' | ((prev: 'light' | 'dark') => 'light' | 'dark')) => void;
  setUiBrandTheme: (theme: UiBrandThemeId | ((prev: UiBrandThemeId) => UiBrandThemeId)) => void;
  setUiMotionLevel: (level: UiMotionLevel | ((prev: UiMotionLevel) => UiMotionLevel)) => void;
  setUiStaticMode: (staticMode: boolean | ((prev: boolean) => boolean)) => void;
  setUiFontScale: (scale: number | ((prev: number) => number)) => void;
}

/**
 * Theme initial values.
 *
 * The store is created with safe default values (`'dark'`, `'vflow'`,
 * `'rich'`, `false`, `1.0`). The actual SSR-resolved values are
 * injected by `ThemeStoreHydration` in `app/root.tsx`, which reads the
 * root loader data and copies it into the store on first render. This
 * keeps the store module-scope-free (no `localStorage` reads at
 * initialization) so it remains safe for both the Node dev server and
 * the Cloudflare Worker isolate.
 *
 * The non-theme fields (`viewportHeight`, `sidebarMode`, `studioRailTab`)
 * still read from `localStorage` because they're UI-state-only and have
 * no SSR representation.
 */
const DEFAULT_UI_THEME: UiTheme = 'dark';
const DEFAULT_UI_BRAND_THEME: UiBrandThemeId = 'vflow';
const DEFAULT_UI_MOTION_LEVEL: UiMotionLevel = 'rich';
const DEFAULT_UI_FONT_SCALE = 1.0;

export const useUiStore = create<UiState>()(
  devtools(
    (set) => ({
  viewportHeight: typeof window === 'undefined' ? 0 : Math.max(0, Math.round(window.innerHeight || 0)),
  activeTab: Tab.STUDIO, // Set default, initialized by MainApp component
  initialAdminOpsTab: 'usage',
  isMobileMenuOpen: false,
  sidebarMode: typeof window === 'undefined' ? 'expanded' : resolveSidebarMode(readStorageString(STORAGE_KEYS.studioSidebarMode)),
  isCreditsSurfaceOpen: false,
  studioRailTab: typeof window === 'undefined' ? 'voice' : resolveStudioRailTab(readStorageString(STORAGE_KEYS.studioRailTab)),
  mountedWorkspaceTabs: {},
  showSettings: false,
  expandedHistoryItemKey: null,
  uiTheme: DEFAULT_UI_THEME,
  resolvedTheme: 'dark',
  uiBrandTheme: DEFAULT_UI_BRAND_THEME,
  uiMotionLevel: DEFAULT_UI_MOTION_LEVEL,
  uiStaticMode: false,
  uiFontScale: DEFAULT_UI_FONT_SCALE,

  // Actions
  setViewportHeight: (height) => set((state) => ({ viewportHeight: typeof height === 'function' ? height(state.viewportHeight) : height })),
  setActiveTab: (tab) => set((state) => {
    if (state.activeTab === tab) return state;
    return {
      activeTab: tab,
      mountedWorkspaceTabs: { ...state.mountedWorkspaceTabs, [tab]: true }
    };
  }),
  setInitialAdminOpsTab: (tab) => set({ initialAdminOpsTab: tab }),
  setIsMobileMenuOpen: (isOpen) => set((state) => ({ isMobileMenuOpen: typeof isOpen === 'function' ? isOpen(state.isMobileMenuOpen) : isOpen })),
  setSidebarMode: (mode) => set((state) => {
    const newMode = typeof mode === 'function' ? mode(state.sidebarMode) : mode;
    writeStorageString(STORAGE_KEYS.studioSidebarMode, newMode);
    return { sidebarMode: newMode };
  }),
  setIsCreditsSurfaceOpen: (isOpen) => set((state) => ({ isCreditsSurfaceOpen: typeof isOpen === 'function' ? isOpen(state.isCreditsSurfaceOpen) : isOpen })),
  setStudioRailTab: (tab) => set((state) => {
    const newTab = typeof tab === 'function' ? tab(state.studioRailTab) : tab;
    writeStorageString(STORAGE_KEYS.studioRailTab, newTab);
    return { studioRailTab: newTab };
  }),
  setMountedWorkspaceTabs: (tabs) => set((state) => ({ mountedWorkspaceTabs: typeof tabs === 'function' ? tabs(state.mountedWorkspaceTabs) : tabs })),
  setShowSettings: (show) => set((state) => ({ showSettings: typeof show === 'function' ? show(state.showSettings) : show })),
  setExpandedHistoryItemKey: (key) => set((state) => ({ expandedHistoryItemKey: typeof key === 'function' ? key(state.expandedHistoryItemKey) : key })),
  setUiTheme: (theme) => set((state) => {
    const newTheme = typeof theme === 'function' ? theme(state.uiTheme) : theme;
    writeStorageString(STORAGE_KEYS.uiTheme, newTheme);
    return { uiTheme: newTheme };
  }),
  setResolvedTheme: (theme) => set((state) => ({ resolvedTheme: typeof theme === 'function' ? theme(state.resolvedTheme) : theme })),
  setUiBrandTheme: (theme) => set((state) => {
    const newTheme = typeof theme === 'function' ? theme(state.uiBrandTheme) : theme;
    writeStorageString(STORAGE_KEYS.uiBrandTheme, newTheme);
    return { uiBrandTheme: newTheme };
  }),
  setUiMotionLevel: (level) => set((state) => {
    const newLevel = typeof level === 'function' ? level(state.uiMotionLevel) : level;
    writeStorageString(STORAGE_KEYS.uiMotion, newLevel);
    return { uiMotionLevel: newLevel };
  }),
  setUiStaticMode: (staticMode) => set((state) => {
    const newMode = typeof staticMode === 'function' ? staticMode(state.uiStaticMode) : staticMode;
    writeStorageString(STORAGE_KEYS.uiStaticMode, String(newMode));
    return { uiStaticMode: newMode };
  }),
  setUiFontScale: (scale) => set((state) => {
    const newScale = typeof scale === 'function' ? scale(state.uiFontScale) : scale;
    writeStorageString(STORAGE_KEYS.uiFontScale, String(newScale));
    return { uiFontScale: newScale };
  }),
}),
    { name: 'UiStore' },
  ),
);
