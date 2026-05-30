'use client';

import React from 'react';
import { Settings, X, Sparkles, Type, Zap, Cpu, RefreshCw } from 'lucide-react';
import { Button } from '@/components/Button';
import { UI_BRAND_THEME_CONFIGS, UI_BRAND_THEME_ORDER } from '@/shared/theme/brandThemes';
import { ENGINE_ORDER } from '../studioTypes';
import { PRIME_ACCESS_LOCK_MESSAGE } from '../mainAppHelpers';
import { sanitizeUiText } from '@/shared/ui/terminology';
import { formatRuntimeServerLabel } from '@/shared/runtime/runtimeStatusMapping';

import type { UiTheme, UiMotionLevel } from '../studioTypes';
import type { TtsEngineKey } from '@/types';
import type { EngineRuntimeUiState } from '@/shared/runtime/runtimeStatusMapping';
import type { UiBrandThemeId } from '@/shared/theme/brandThemes';

interface SettingsPanelProps {
  isDarkUi: boolean;
  setShowSettings: (show: boolean) => void;
  settingsPanelRef: React.RefObject<HTMLDivElement | null>;
  uiBrandTheme: UiBrandThemeId;
  setUiBrandTheme: (theme: UiBrandThemeId) => void;
  uiTheme: UiTheme;
  setUiTheme: (theme: UiTheme | ((prev: UiTheme) => UiTheme)) => void;
  uiMotionLevel: UiMotionLevel;
  setUiMotionLevel: (level: UiMotionLevel | ((prev: UiMotionLevel) => UiMotionLevel)) => void;
  resolvedTheme: string;
  uiFontScale: number;
  setUiFontScale: (scale: number) => void;
  managedActiveEngine: string | null;
  engine: TtsEngineKey;
  ttsRuntimeStatus: Record<string, { state: EngineRuntimeUiState }>;
  engineSwitchInProgress: string | null;
  isPrimeEngineAllowed: (engine: TtsEngineKey) => boolean;
  ttsAccessState: { blocked: boolean; detail?: string };
  setShowSubscriptionModal: (open: boolean) => void;
  showToast: (message: string, type?: any, options?: any) => void;
  activateTtsEngine: (engine: TtsEngineKey) => Promise<void>;
  getEngineLabel: (engine: TtsEngineKey) => string;
  getEngineDescription: (engine: TtsEngineKey) => string;
  getEngineRateLabel: (engine: TtsEngineKey) => string;
  getEngineCharsPerVfLabel: (engine: TtsEngineKey) => string;
  getRuntimeStateLabel: (state: EngineRuntimeUiState) => string;
  getRuntimeStateClasses: (state: EngineRuntimeUiState) => string;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  isDarkUi,
  setShowSettings,
  settingsPanelRef,
  uiBrandTheme,
  setUiBrandTheme,
  uiTheme,
  setUiTheme,
  uiMotionLevel,
  setUiMotionLevel,
  resolvedTheme,
  uiFontScale,
  setUiFontScale,
  managedActiveEngine,
  engine,
  ttsRuntimeStatus,
  engineSwitchInProgress,
  isPrimeEngineAllowed,
  ttsAccessState,
  setShowSubscriptionModal,
  showToast,
  activateTtsEngine,
  getEngineLabel,
  getEngineDescription,
  getEngineRateLabel,
  getEngineCharsPerVfLabel,
  getRuntimeStateLabel,
  getRuntimeStateClasses,
}) => {
  const settingsCardClass = isDarkUi
    ? 'space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/40 p-3.5 backdrop-blur-md'
    : 'space-y-2.5 rounded-xl border border-slate-200/80 bg-white/70 p-3.5 backdrop-blur-md';
  const settingsLabelClass = isDarkUi
    ? 'mb-1.5 block text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400'
    : 'mb-1.5 block text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500';

  // Specific accent mappings to display preview dots for brand palettes
  const brandColors: Record<UiBrandThemeId, string[]> = {
    vflow: ['#47d6ca', '#4f7cff', '#f3b86b'],
    neon: ['#22d3ee', '#8b5cf6', '#ec4899'],
    aurora: ['#38e8d0', '#4f7cff', '#ffb76b'],
    sunset: ['#fb7185', '#fb923c', '#a78bfa'],
    emerald: ['#34d399', '#10b981', '#22d3ee'],
  };

  return (
    <div
      className="vf-scrim vf-scrim--drawer fixed inset-0 z-50 flex justify-end"
      onClick={() => setShowSettings(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Configuration panel"
    >
      <div
        className={`h-full w-full max-w-[26.5rem] shadow-2xl animate-in slide-in-from-right duration-250 flex flex-col overflow-hidden ${
          isDarkUi
            ? 'bg-slate-950/60 border-l border-slate-800/40 backdrop-blur-3xl'
            : 'bg-slate-50/65 border-l border-slate-200/40 backdrop-blur-3xl'
        }`}
        onClick={(event) => event.stopPropagation()}
        ref={settingsPanelRef}
        tabIndex={-1}
      >
        <div className={`p-4 border-b z-10 ${
          isDarkUi ? 'border-slate-800/20 bg-slate-950/20' : 'border-slate-200/20 bg-slate-50/20'
        }`}>
          <div className="flex items-center justify-between gap-2.5">
            <div>
              <h2 className={`flex items-center gap-2 text-sm font-bold ${isDarkUi ? 'text-slate-100' : 'text-slate-900'}`}>
                <Settings size={15} className="text-indigo-500 animate-spin-slow" />
                Workspace Settings
              </h2>
            </div>
            <button
              onClick={() => setShowSettings(false)}
              className={`rounded-full p-1.5 transition-colors ${
                isDarkUi ? 'hover:bg-slate-900 text-slate-400 hover:text-slate-200' : 'hover:bg-slate-200 text-slate-600 hover:text-slate-900'
              }`}
              aria-label="Close settings panel"
            >
              <X size={17}/>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-transparent">
          {/* Appearance */}
          <section>
            <label className={settingsLabelClass}>Appearance</label>
            <div className={settingsCardClass}>
              <div className="space-y-4">
                {/* Interface theme preview cards */}
                <div>
                  <div className={`mb-2 text-[10px] font-bold uppercase tracking-wider ${isDarkUi ? 'text-slate-400' : 'text-gray-500'}`}>
                    Interface Theme
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['light', 'dark', 'system'] as const).map((themeMode) => {
                      const active = uiTheme === themeMode;
                      return (
                        <button
                          key={themeMode}
                          type="button"
                          onClick={() => setUiTheme(themeMode)}
                          className={`theme-preview-card relative flex flex-col justify-between p-0 active:scale-95 transition-transform duration-200 ${
                            active ? 'active' : ''
                          } ${
                            themeMode === 'dark'
                              ? 'theme-dark-preview'
                              : themeMode === 'light'
                              ? 'theme-light-preview'
                              : 'theme-system-preview'
                          }`}
                        >
                          <div className="mockup-bar" />
                          <div className="mockup-body">
                            <div className="mockup-sidebar" />
                            <div className="mockup-content">
                              <div className="mockup-line" style={{ width: '40%' }} />
                              <div className="mockup-line" style={{ width: '70%' }} />
                            </div>
                          </div>
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45 dark:bg-black/65 opacity-0 hover:opacity-100 transition-opacity duration-200 rounded-[8px]">
                            <span className="text-[10px] font-bold text-white capitalize">{themeMode}</span>
                          </div>
                          <div className={`absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded text-[8px] font-black tracking-wide uppercase transition-all duration-300 ${
                            active 
                              ? 'bg-[color:var(--vf-brand-accent-primary)] text-slate-950 font-black shadow-sm scale-[1.05]' 
                              : 'bg-black/35 text-slate-300'
                          }`}>
                            {themeMode}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Brand palette with colored swatch circles */}
                <div className="mt-3">
                  <div className={`mb-2 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider ${isDarkUi ? 'text-slate-400' : 'text-gray-500'}`}>
                    <Sparkles size={12} className="text-indigo-400" /> Brand palette
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {UI_BRAND_THEME_ORDER.map((brandId) => {
                      const theme = UI_BRAND_THEME_CONFIGS[brandId];
                      const active = uiBrandTheme === brandId;
                      const colors = brandColors[brandId] || ['#3b82f6'];
                      return (
                        <button
                          key={brandId}
                          type="button"
                          onClick={() => setUiBrandTheme(brandId)}
                          className="vf-brand-chip vf-glow-card vf-glow-border flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold"
                          aria-pressed={active}
                          data-active={active}
                          data-brand-theme={brandId}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="vf-brand-swatch h-3 w-3 shrink-0 rounded-full border border-white/30"
                              data-brand-swatch={brandId}
                              aria-hidden="true"
                            />
                            <span className="truncate">{theme.label}</span>
                          </div>
                          {/* Colored Swatch Dots representing the palette accents */}
                          <div className="flex gap-0.5 shrink-0">
                            {colors.map((c, idx) => (
                              <span 
                                key={idx} 
                                className="h-1.5 w-1.5 rounded-full" 
                                style={{ backgroundColor: c, boxShadow: `0 0 2px ${c}` }} 
                              />
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Resource Performance Mode Switcher */}
                <div className="mt-3 border-t border-slate-800/10 dark:border-white/5 pt-3">
                  <div className={`mb-2 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider ${isDarkUi ? 'text-slate-400' : 'text-gray-500'}`}>
                    <Cpu size={12} className="text-emerald-500" /> Performance & Energy Mode
                  </div>
                  <div className="grid grid-cols-3 gap-1 bg-black/10 dark:bg-white/5 p-1 rounded-xl">
                    {(['off', 'balanced', 'rich'] as const).map((level) => {
                      const active = uiMotionLevel === level;
                      const label = level === 'off' ? 'Eco' : level === 'balanced' ? 'Balanced' : 'Studio';
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => {
                            setUiMotionLevel(level);
                            showToast(`Switched performance mode to ${label}`, 'success');
                          }}
                          className={`py-1.5 text-xs font-bold rounded-lg capitalize transition-all duration-300 cursor-pointer border active:scale-95 ${
                            active
                              ? 'bg-[color:color-mix(in_srgb,var(--vf-brand-accent-primary)_12%,transparent)] text-[color:var(--vf-brand-accent-primary)] border-[color:color-mix(in_srgb,var(--vf-brand-accent-primary)_35%,transparent)] font-black scale-[1.02]'
                              : isDarkUi
                              ? 'text-slate-400 border-transparent hover:bg-white/5 hover:text-slate-200'
                              : 'text-slate-600 border-transparent hover:bg-black/5 hover:text-slate-800'
                          }`}
                        >
                          {label === 'Eco' ? '⚡ Eco' : label === 'Balanced' ? '⚖️ Balanced' : '✨ Studio'}
                        </button>
                      );
                    })}
                  </div>
                  <div className={`mt-1.5 text-[9px] ${isDarkUi ? 'text-slate-400' : 'text-slate-500'} leading-[1.3]`}>
                    {uiMotionLevel === 'off' && '⚡ Eco Mode: Heavy UI blurs, transitions, shadows, and backdrop gradient movement disabled for ultimate hardware acceleration.'}
                    {uiMotionLevel === 'balanced' && '⚖️ Balanced Mode: Optimized transitions active, wallpaper panning static.'}
                    {uiMotionLevel === 'rich' && '✨ Studio Mode: Full liquidity grids, blur-saturates, and premium floating micro-animations unlocked.'}
                  </div>
                </div>

                <div className="mt-1.5 text-[9px] text-[color:var(--vf-text-muted)] italic text-right">
                  Active: {uiTheme === 'system' ? `System (${resolvedTheme === 'dark' ? 'Dark' : 'Light'})` : uiTheme === 'dark' ? 'Dark' : 'Light'} · {UI_BRAND_THEME_CONFIGS[uiBrandTheme].label}
                </div>
              </div>

              {/* Font scaling */}
              <div className="mt-4 space-y-2 border-t border-slate-800/10 dark:border-white/5 pt-3">
                <div className={`flex justify-between text-[10px] font-bold uppercase tracking-wider ${isDarkUi ? 'text-slate-400' : 'text-gray-500'}`}>
                  <span className="flex items-center gap-1"><Type size={11}/> UI Scale</span>
                  <span className="bg-[color:color-mix(in_srgb,var(--vf-brand-accent-primary)_15%,transparent)] text-[color:var(--vf-brand-accent-primary)] px-2 py-0.5 rounded text-[10px] font-bold">{Math.round(uiFontScale * 100)}%</span>
                </div>
                <div className="grid grid-cols-5 gap-1 bg-black/10 dark:bg-white/5 p-1 rounded-xl">
                  {([0.8, 0.9, 1.0, 1.1, 1.2] as const).map((scale) => {
                    const active = Math.abs(uiFontScale - scale) < 0.05;
                    const label = `${Math.round(scale * 100)}%`;
                    return (
                      <button
                        key={scale}
                        type="button"
                        onClick={() => setUiFontScale(scale)}
                        className={`py-1 text-[10px] font-bold rounded-lg transition-all duration-300 cursor-pointer border active:scale-95 ${
                          active
                            ? 'bg-[color:color-mix(in_srgb,var(--vf-brand-accent-primary)_12%,transparent)] text-[color:var(--vf-brand-accent-primary)] border-[color:color-mix(in_srgb,var(--vf-brand-accent-primary)_35%,transparent)] font-black scale-[1.04]'
                            : isDarkUi
                            ? 'text-slate-400 border-transparent hover:bg-white/5 hover:text-slate-200'
                            : 'text-slate-600 border-transparent hover:bg-black/5 hover:text-slate-800'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Audio Engine Selection (Hardware Instance Style) */}
          <section>
            <label className={settingsLabelClass}>Audio Engine Nodes</label>
            <div className={settingsCardClass}>
              <div className="grid grid-cols-1 gap-2.5">
                {ENGINE_ORDER.map(engineKey => {
                  const isActive = (managedActiveEngine || engine) === engineKey;
                  const status = ttsRuntimeStatus[engineKey]!;
                  const pending = engineSwitchInProgress === engineKey;
                  const switchLocked = Boolean(engineSwitchInProgress) && !pending;
                  const planLockedEngine = !isPrimeEngineAllowed(engineKey);
                  const showAccessBlockedNote = status.state === 'online' && ttsAccessState.blocked;
                  const accessBlockedDetail = sanitizeUiText(
                    ttsAccessState.detail || 'Sign in again to enable AI/TTS requests.'
                  );
                  const connectedServer = sanitizeUiText(formatRuntimeServerLabel(status as any));
                  
                  // Compute LED status state
                  let ledClass = 'offline';
                  if (pending) ledClass = 'starting';
                  else if (status.state === 'online') ledClass = 'online';
                  else if (status.state === 'checking' || status.state === 'starting' || status.state === 'warming') ledClass = 'checking';

                  return (
                    <button
                      key={engineKey}
                      type="button"
                      onClick={() => {
                        if (switchLocked || pending) return;
                        if (planLockedEngine) {
                          setShowSubscriptionModal(true);
                          showToast(PRIME_ACCESS_LOCK_MESSAGE, 'info');
                          return;
                        }
                        void activateTtsEngine(engineKey);
                      }}
                      className={`engine-server-card vf-glow-card vf-glow-border rounded-xl border p-3 flex items-start gap-3 text-left transition-all ${
                        isActive 
                          ? 'active-instance' 
                          : isDarkUi
                          ? 'border-slate-800 bg-slate-950/65 hover:bg-slate-900/60'
                          : 'border-gray-200 bg-white hover:border-indigo-200'
                      } ${(switchLocked || pending || planLockedEngine) ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      {/* LED Status and Engine Icon */}
                      <div className="flex flex-col items-center gap-1.5 mt-0.5 shrink-0">
                        <span className={`engine-led-status ${ledClass}`} />
                        {engineKey === 'PRIME' && <Sparkles size={15} className={isActive ? 'text-indigo-400' : 'text-slate-400'} />}
                        {engineKey === 'VECTOR' && <Zap size={15} className={isActive ? 'text-amber-400' : 'text-slate-400'} />}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className={`text-[11px] font-bold tracking-wide ${isDarkUi ? 'text-slate-100' : 'text-slate-800'}`}>
                            {getEngineLabel(engineKey)} Node
                          </span>
                          <span className="engine-hardware-label text-[8px] text-slate-400 dark:text-slate-500 font-mono">
                            {engineKey} // v2.4
                          </span>
                        </div>
                        
                        <div className={`mt-1 text-[10px] leading-[1.3] ${isDarkUi ? 'text-slate-350' : 'text-slate-650'}`}>
                          {getEngineDescription(engineKey)}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-md border px-2 py-0.5 text-[8.5px] font-mono ${
                            isDarkUi ? 'border-slate-800 bg-slate-900 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}>
                            {getEngineRateLabel(engineKey)}
                          </span>
                          <span className={`rounded-md border px-2 py-0.5 text-[8.5px] font-mono ${
                            isDarkUi ? 'border-slate-800 bg-slate-900 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}>
                            {getEngineCharsPerVfLabel(engineKey)}
                          </span>
                        </div>

                        {connectedServer && (
                          <div className="mt-1.5 flex items-center gap-1">
                            <span className="h-1 w-1 bg-cyan-400 rounded-full animate-pulse" />
                            <span className={`text-[9px] font-semibold font-mono ${isDarkUi ? 'text-cyan-400' : 'text-cyan-600'}`}>
                              ADDR: {connectedServer}
                            </span>
                          </div>
                        )}

                        {showAccessBlockedNote && (
                          <div className={`mt-1.5 text-[9.5px] font-semibold ${isDarkUi ? 'text-amber-300' : 'text-amber-600'}`}>
                            ⚠️ {accessBlockedDetail}
                          </div>
                        )}
                        {planLockedEngine && (
                          <div className={`mt-1.5 text-[9.5px] font-semibold ${isDarkUi ? 'text-amber-300' : 'text-amber-600'}`}>
                            🔒 {PRIME_ACCESS_LOCK_MESSAGE}
                          </div>
                        )}
                      </div>

                      <span className={`text-[9px] font-extrabold tracking-wider uppercase rounded border px-2 py-0.5 mt-0.5 shrink-0 ${getRuntimeStateClasses(status.state)}`}>
                        {pending ? 'BOOTING' : getRuntimeStateLabel(status.state)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        <div className={`p-4 border-t flex justify-end gap-2 ${isDarkUi ? 'border-slate-900 bg-slate-950/90' : 'border-slate-200 bg-slate-50/95'}`}>
          <Button className="px-5 shadow-lg shadow-indigo-500/10 font-bold" size="sm" onClick={() => {
            showToast('Appearance settings saved.', 'success');
            setShowSettings(false);
          }}>
            Save Changes
          </Button>
        </div>
      </div>
    </div>
  );
};
