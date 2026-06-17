export type UiBrandThemeId = 'vflow' | 'neon' | 'aurora' | 'sunset' | 'emerald' | 'midnight';

export interface UiBrandThemeModeConfig {
  glow: string;
  backdrop: string;
  surface: string;
  surfaceStrong: string;
}

export interface UiBrandThemeConfig {
  id: UiBrandThemeId;
  label: string;
  description: string;
  accent: string;
  accent2: string;
  accent3: string;
  modes: {
    dark: UiBrandThemeModeConfig;
    light: UiBrandThemeModeConfig;
  };
}

export const UI_BRAND_THEME_ORDER: readonly UiBrandThemeId[] = ['vflow', 'neon', 'aurora', 'sunset', 'emerald', 'midnight'] as const;

export const UI_BRAND_THEME_CONFIGS: Record<UiBrandThemeId, UiBrandThemeConfig> = {
  vflow: {
    id: 'vflow',
    label: 'V-Flow AI',
    description: 'The official V-Flow AI aesthetic with mint accents and aurora depth.',
    accent: '#38e8d0',
    accent2: '#4f7cff',
    accent3: '#ffb76b',
    modes: {
      dark: {
        glow: 'rgba(56, 232, 208, 0.16)',
        backdrop: 'linear-gradient(180deg, #0a0e14 0%, #10151d 48%, #0a0e14 100%)',
        surface: 'rgba(21, 27, 37, 0.65)',
        surfaceStrong: 'rgba(23, 30, 40, 0.85)',
      },
      light: {
        glow: 'rgba(56, 232, 208, 0.08)',
        backdrop: 'linear-gradient(160deg, #f0fdfa 0%, #e0f2fe 42%, #eef2ff 72%, #fff7ed 100%)',
        surface: 'rgba(255, 255, 255, 0.92)',
        surfaceStrong: 'rgba(248, 250, 252, 0.98)',
      },
    },
  },
  neon: {
    id: 'neon',
    label: 'Neon Pulse',
    description: 'High-contrast cyan and electric blue with a premium studio glow.',
    accent: '#22d3ee',
    accent2: '#8b5cf6',
    accent3: '#ec4899',
    modes: {
      dark: {
        glow: 'rgba(34, 211, 238, 0.16)',
        backdrop: 'radial-gradient(circle at 10% 20%, rgba(34, 211, 238, 0.12) 0%, transparent 40%), radial-gradient(circle at 90% 80%, rgba(139, 92, 246, 0.08) 0%, transparent 45%), linear-gradient(180deg, #02040a 0%, #050b14 48%, #010204 100%)',
        surface: 'rgba(5, 10, 20, 0.65)',
        surfaceStrong: 'rgba(8, 16, 30, 0.85)',
      },
      light: {
        glow: 'rgba(34, 211, 238, 0.08)',
        backdrop: 'radial-gradient(circle at 0% 0%, rgba(34, 211, 238, 0.06) 0%, transparent 40%), radial-gradient(circle at 100% 100%, rgba(139, 92, 246, 0.04) 0%, transparent 40%), linear-gradient(160deg, #e8f5ff 0%, #dbeafe 42%, #e6ebff 72%, #f3e7f4 100%)',
        surface: 'rgba(244, 249, 255, 0.92)',
        surfaceStrong: 'rgba(255, 255, 255, 0.98)',
      },
    },
  },
  aurora: {
    id: 'aurora',
    label: 'Aurora Drift',
    description: 'Deep navy, teal, and warm amber with a premium studio atmosphere.',
    accent: '#38e8d0',
    accent2: '#4f7cff',
    accent3: '#ffb76b',
    modes: {
      dark: {
        glow: 'rgba(56, 232, 208, 0.18)',
        backdrop: 'radial-gradient(circle at 20% 15%, rgba(56, 232, 208, 0.14) 0%, transparent 45%), radial-gradient(circle at 80% 85%, rgba(79, 124, 255, 0.1) 0%, transparent 50%), radial-gradient(circle at 50% 50%, rgba(255, 183, 107, 0.04) 0%, transparent 40%), linear-gradient(165deg, #010609 0%, #04101e 38%, #0a1128 68%, #140b14 100%)',
        surface: 'rgba(10, 15, 30, 0.55)',
        surfaceStrong: 'rgba(15, 23, 42, 0.75)',
      },
      light: {
        glow: 'rgba(79, 124, 255, 0.08)',
        backdrop: 'radial-gradient(circle at 20% 20%, rgba(56, 232, 208, 0.08) 0%, transparent 50%), radial-gradient(circle at 80% 80%, rgba(79, 124, 255, 0.05) 0%, transparent 50%), linear-gradient(165deg, #e5f7f3 0%, #e3edfb 36%, #edf1ff 70%, #fff0d8 100%)',
        surface: 'rgba(243, 248, 252, 0.92)',
        surfaceStrong: 'rgba(255, 255, 255, 0.98)',
      },
    },
  },
  sunset: {
    id: 'sunset',
    label: 'Sunset Ember',
    description: 'Warm coral, amber, and magenta energy for campaign-style moments.',
    accent: '#fb7185',
    accent2: '#fb923c',
    accent3: '#a78bfa',
    modes: {
      dark: {
        glow: 'rgba(251, 113, 133, 0.12)',
        backdrop: 'radial-gradient(circle at 15% 15%, rgba(251, 113, 133, 0.1) 0%, transparent 45%), radial-gradient(circle at 85% 80%, rgba(167, 139, 250, 0.08) 0%, transparent 45%), linear-gradient(180deg, #12080f 0%, #170b14 44%, #070912 100%)',
        surface: 'rgba(22, 10, 17, 0.84)',
        surfaceStrong: 'rgba(29, 12, 21, 0.92)',
      },
      light: {
        glow: 'rgba(251, 113, 133, 0.08)',
        backdrop: 'radial-gradient(circle at 10% 10%, rgba(251, 113, 133, 0.06) 0%, transparent 45%), radial-gradient(circle at 90% 90%, rgba(167, 139, 250, 0.04) 0%, transparent 45%), linear-gradient(160deg, #fff0e8 0%, #ffe5dd 38%, #f5e5f1 100%)',
        surface: 'rgba(255, 246, 243, 0.92)',
        surfaceStrong: 'rgba(255, 255, 255, 0.98)',
      },
    },
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald Signal',
    description: 'Deep green and cyan interplay with a premium broadcast feel.',
    accent: '#34d399',
    accent2: '#10b981',
    accent3: '#22d3ee',
    modes: {
      dark: {
        glow: 'rgba(52, 211, 153, 0.12)',
        backdrop: 'radial-gradient(circle at 10% 80%, rgba(52, 211, 153, 0.1) 0%, transparent 45%), radial-gradient(circle at 90% 20%, rgba(34, 211, 238, 0.08) 0%, transparent 45%), linear-gradient(180deg, #06110f 0%, #081916 44%, #04070f 100%)',
        surface: 'rgba(8, 20, 17, 0.84)',
        surfaceStrong: 'rgba(8, 24, 20, 0.92)',
      },
      light: {
        glow: 'rgba(16, 185, 129, 0.08)',
        backdrop: 'radial-gradient(circle at 0% 100%, rgba(16, 185, 129, 0.06) 0%, transparent 45%), radial-gradient(circle at 100% 0%, rgba(34, 211, 238, 0.04) 0%, transparent 45%), linear-gradient(160deg, #e3f5eb 0%, #ddf0ea 42%, #e0eff8 100%)',
        surface: 'rgba(241, 248, 244, 0.92)',
        surfaceStrong: 'rgba(255, 255, 255, 0.98)',
      },
    },
  },
  midnight: {
    id: 'midnight',
    label: 'Midnight Deep',
    description: 'Obsidian blacks and deep oceanic blues for an intense focus environment.',
    accent: '#cbd5e1',
    accent2: '#334155',
    accent3: '#0f172a',
    modes: {
      dark: {
        glow: 'rgba(203, 213, 225, 0.12)',
        backdrop: 'linear-gradient(180deg, #020617 0%, #0a0a0a 100%)',
        surface: 'rgba(2, 6, 23, 0.85)',
        surfaceStrong: 'rgba(15, 23, 42, 0.95)',
      },
      light: {
        glow: 'rgba(51, 65, 85, 0.08)',
        backdrop: 'linear-gradient(160deg, #f8fafc 0%, #f1f5f9 100%)',
        surface: 'rgba(255, 255, 255, 0.92)',
        surfaceStrong: 'rgba(248, 250, 252, 0.98)',
      },
    },
  },
};

export const DEFAULT_UI_BRAND_THEME: UiBrandThemeId = 'vflow';

export const resolveUiBrandThemeId = (value: unknown): UiBrandThemeId => {
  const token = String(value || '').trim().toLowerCase();
  if (token === 'vflow' || token === 'neon' || token === 'aurora' || token === 'sunset' || token === 'emerald' || token === 'midnight') {
    return token;
  }
  return DEFAULT_UI_BRAND_THEME;
};

export const getUiBrandThemeLabel = (themeId: UiBrandThemeId): string => UI_BRAND_THEME_CONFIGS[themeId].label;
