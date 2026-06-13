import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useUiStore } from '@/features/workspace/stores/useUiStore';
import { UI_BRAND_THEME_CONFIGS, UI_BRAND_THEME_ORDER, type UiBrandThemeId } from '@/shared/theme/brandThemes';
import { Sparkles, Type } from 'lucide-react';
import { cardInsetClass } from '../AccountShared';
import { cn } from '@/ui/cn';
import type { ThemeChoice } from '../../model/types';

interface PreferencesSectionProps {
  isDarkUi: boolean;
  themeChoice: ThemeChoice;
  setThemeChoice: (choice: ThemeChoice) => void;
  brandThemeChoice: UiBrandThemeId;
  setBrandThemeChoice: (id: UiBrandThemeId) => void;
}

export const PreferencesSection: React.FC<PreferencesSectionProps> = ({
  isDarkUi,
  themeChoice,
  setThemeChoice,
  brandThemeChoice,
  setBrandThemeChoice,
}) => {
  const { uiFontScale, setUiFontScale, resolvedTheme, setUiTheme, setUiBrandTheme } = useUiStore(
    useShallow((s) => ({
      uiFontScale: s.uiFontScale,
      setUiFontScale: s.setUiFontScale,
      resolvedTheme: s.resolvedTheme,
      setUiTheme: s.setUiTheme,
      setUiBrandTheme: s.setUiBrandTheme,
    }))
  );

  const handleThemeChange = (choice: 'light' | 'dark' | 'system') => {
    // Sync useAccountData state
    setThemeChoice(choice);
    // Sync useUiStore state
    setUiTheme(choice);
  };

  const handleBrandChange = (id: UiBrandThemeId) => {
    // Sync useAccountData state
    setBrandThemeChoice(id);
    // Sync useUiStore state
    setUiBrandTheme(id);
  };

  const handleFontScaleChange = (scale: number) => {
    setUiFontScale(scale);
    if (typeof window !== 'undefined') {
      document.documentElement.style.fontSize = `${scale * 100}%`;
    }
  };

  const activeThemeLabel = themeChoice === 'system' 
    ? `System (${resolvedTheme === 'dark' ? 'Dark' : 'Light'})` 
    : themeChoice === 'dark' ? 'Dark' : 'Light';

  const brandLabel = UI_BRAND_THEME_CONFIGS[brandThemeChoice]?.label || 'Default';

  // Gradient Swatch Classes based on Brand Theme ID
  const getSwatchGradient = (id: UiBrandThemeId) => {
    switch (id) {
      case 'vflow':
        return 'bg-gradient-to-tr from-[var(--vf-accent-secondary)] to-[var(--vf-accent-primary)]';
      case 'neon':
        return 'bg-gradient-to-tr from-[#8b5cf6] to-[#22d3ee]';
      case 'aurora':
        return 'bg-gradient-to-tr from-[#4f7cff] to-[#38e8d0]';
      case 'sunset':
        return 'bg-gradient-to-tr from-[#fb923c] to-[#fb7185]';
      case 'emerald':
        return 'bg-gradient-to-tr from-[#10b981] to-[#34d399]';
      default:
        return 'bg-slate-400';
    }
  };

  return (
    <div className="space-y-4">
      {/* Managed Preference Header */}
      <div className={cn('relative overflow-hidden rounded-xl border p-4 transition-all hover:shadow-2xl', cardInsetClass(isDarkUi))}>
        <div className="absolute -left-12 -top-12 h-32 w-32 rounded-full bg-violet-500/10 blur-[60px] opacity-80" />
        <div className="absolute inset-0 bg-gradient-to-br from-violet-500/[0.03] to-transparent pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-400 border border-violet-500/20 shadow-xl ring-2 ring-violet-500/5`}>
              <Sparkles size={20} className="drop-shadow-[0_0_8px_rgba(139,92,246,0.4)]" />
            </div>
            <div>
              <h2 className={cn('text-sm font-black tracking-tighter', isDarkUi ? 'text-white' : 'text-slate-900')}>Appearance Settings</h2>
              <p className={cn('mt-0.5 text-xs font-bold tracking-tight', isDarkUi ? 'text-slate-400/80' : 'text-slate-500/80')}>
                Configure and persist your custom workspace colors, theme overrides, and UI scales.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div>
        <h3 className={cn('text-xs font-black uppercase tracking-[0.3em] px-1', isDarkUi ? 'text-white/30' : 'text-slate-900/30')}>Appearance</h3>
      </div>

      <div className={`rounded-xl border p-4 space-y-4 ${cardInsetClass(isDarkUi)} shadow-xl`}>
        {/* Interface Theme */}
        <div>
          <div className={cn('mb-2 text-xs font-bold uppercase tracking-[0.16em]', isDarkUi ? 'text-slate-400' : 'text-slate-500')}>
            Interface Theme
          </div>
          <div className="grid grid-cols-3 gap-1 bg-black/10 dark:bg-white/5 p-1 rounded-xl">
            {(['light', 'dark', 'system'] as const).map((themeMode) => {
              const active = themeChoice === themeMode;
              return (
                <button
                  key={themeMode}
                  type="button"
                  onClick={() => handleThemeChange(themeMode)}
                  className={`py-1.5 text-xs font-semibold rounded-lg capitalize transition-all duration-200 cursor-pointer ${
                    active
                      ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/25 shadow-sm font-bold'
                      : isDarkUi
                        ? 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                        : 'text-slate-600 hover:bg-black/5 hover:text-slate-800'
                  }`}
                >
                  {themeMode}
                </button>
              );
            })}
          </div>
        </div>

        {/* Brand Palette */}
        <div>
          <div className={cn('mb-2 text-xs font-bold uppercase tracking-[0.16em]', isDarkUi ? 'text-slate-400' : 'text-slate-500')}>
            Brand Palette
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {UI_BRAND_THEME_ORDER.map((brandId) => {
              const theme = UI_BRAND_THEME_CONFIGS[brandId];
              const active = brandThemeChoice === brandId;
              return (
                <button
                  key={brandId}
                  type="button"
                  onClick={() => handleBrandChange(brandId)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-all border ${
                    active
                      ? isDarkUi
                        ? 'border-indigo-500/40 bg-indigo-500/10 text-white font-bold'
                        : 'border-indigo-400 bg-indigo-50 text-indigo-950 font-bold'
                      : isDarkUi
                        ? 'border-white/5 bg-slate-900/40 text-slate-400 hover:bg-slate-900/70 hover:text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-800'
                  }`}
                >
                  <span
                    className={`h-3 w-3 shrink-0 rounded-full border border-white/20 shadow-sm ${getSwatchGradient(brandId)}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{theme.label}</span>
                </button>
              );
            })}
          </div>
          <div className={cn('mt-2 text-xs', isDarkUi ? 'text-slate-500' : 'text-slate-400')}>
            Active: {activeThemeLabel} · {brandLabel}
          </div>
        </div>

        {/* UI Scale */}
        <div className="space-y-2.5 pt-1.5 border-t border-white/5">
          <div className="flex justify-between items-center text-xs font-bold uppercase tracking-[0.16em]">
            <span className="flex items-center gap-1.5 text-slate-400"><Type size={12}/> UI Scale</span>
            <span className="bg-indigo-500/15 text-indigo-400 px-2 py-0.5 rounded text-xs font-bold tracking-normal">{Math.round(uiFontScale * 100)}%</span>
          </div>
          <div className="grid grid-cols-5 gap-1 bg-black/10 dark:bg-white/5 p-1 rounded-xl">
            {([0.8, 0.9, 1.0, 1.1, 1.2] as const).map((scale) => {
              const active = Math.abs(uiFontScale - scale) < 0.05;
              const label = `${Math.round(scale * 100)}%`;
              return (
                <button
                  key={scale}
                  type="button"
                  onClick={() => handleFontScaleChange(scale)}
                  className={`py-1 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer ${
                    active
                      ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/25 shadow-sm'
                      : isDarkUi
                        ? 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                        : 'text-slate-600 hover:bg-black/5 hover:text-slate-800'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
