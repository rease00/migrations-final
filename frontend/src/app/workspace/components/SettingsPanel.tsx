'use client';

import React, { useState, useEffect } from 'react';
import { Settings, X, Sparkles, Type, Zap } from 'lucide-react';
import { Button } from '@/components/Button';
import { UI_BRAND_THEME_CONFIGS, UI_BRAND_THEME_ORDER } from '@/shared/theme/brandThemes';
import { ENGINE_ORDER } from '../studioTypes';
import { PRIME_ACCESS_LOCK_MESSAGE } from '../mainAppHelpers';
import { sanitizeUiText } from '@/shared/ui/terminology';
import { formatRuntimeServerLabel } from '@/shared/runtime/runtimeStatusMapping';
import { getEngineDisplayName } from '@services/engineDisplay';

import type { UiTheme } from '../studioTypes';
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
  getEngineSubLabel: (engine: TtsEngineKey) => string;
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
  getEngineSubLabel,
  getEngineDescription,
  getEngineRateLabel,
  getEngineCharsPerVfLabel,
  getRuntimeStateLabel,
  getRuntimeStateClasses,
}) => {
  const settingsCardClass = isDarkUi
    ? 'space-y-2.5 rounded-xl border border-slate-700 bg-slate-900/70 p-3'
    : 'space-y-2.5 rounded-xl border border-slate-200 bg-white p-3';
  const settingsLabelClass = isDarkUi
    ? 'mb-1.5 block text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400'
    : 'mb-1.5 block text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500';

  return (
  <div
      className="vf-scrim vf-scrim--drawer fixed inset-0 z-50 flex justify-end"
      onClick={() => setShowSettings(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Configuration panel"
  >
      <div
          className={`h-full w-full max-w-[26.5rem] shadow-2xl animate-in slide-in-from-right duration-200 flex flex-col overflow-hidden ${
            isDarkUi
              ? 'bg-slate-950/95 border-l border-slate-700/70'
              : 'bg-slate-50/95 border-l border-slate-200'
          }`}
          onClick={(event) => event.stopPropagation()}
          ref={settingsPanelRef}
          tabIndex={-1}
      >
          <div className={`p-3 border-b z-10 ${
            isDarkUi ? 'border-slate-800 bg-slate-950/95' : 'border-slate-200 bg-slate-50/95'
          }`}>
              <div className="flex items-start justify-between gap-2.5">
                  <div>
                      <h2 className={`flex items-center gap-2 text-sm font-bold ${isDarkUi ? 'text-slate-100' : 'text-slate-900'}`}>
                          <Settings size={15} className="text-indigo-500" />
                          Workspace Settings
                      </h2>
                  </div>
                  <button
                    onClick={() => setShowSettings(false)}
                    className={`rounded-full p-1.5 transition-colors ${isDarkUi ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-200 text-slate-700'}`}
                    aria-label="Close settings panel"
                  >
                    <X size={17}/>
                  </button>
              </div>
          </div>

          <div className={`flex-1 overflow-y-auto p-3 space-y-3 ${isDarkUi ? 'bg-slate-950/90' : 'bg-slate-100/60'}`}>
              {/* Appearance */}
              <section>
                  <label className={settingsLabelClass}>Appearance</label>
                  <div className={settingsCardClass}>
                      <div className="space-y-4">
                          {/* Interface theme */}
                          <div>
                              <div className={`mb-2 flex items-center gap-1 text-[10px] font-bold uppercase ${isDarkUi ? 'text-slate-400' : 'text-gray-500'}`}>
                                  Interface Theme
                              </div>
                              <div className="grid grid-cols-3 gap-1 bg-black/10 dark:bg-white/5 p-1 rounded-xl">
                                  {(['light', 'dark', 'system'] as const).map((themeMode) => {
                                      const active = uiTheme === themeMode;
                                      return (
                                          <button
                                              key={themeMode}
                                              type="button"
                                              onClick={() => setUiTheme(themeMode)}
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

                          {/* Brand palette */}
                          <div className="mt-3">
                              <div className={`mb-2 flex items-center gap-1 text-[10px] font-bold uppercase ${isDarkUi ? 'text-slate-400' : 'text-gray-500'}`}>
                                  <Sparkles size={12} /> Brand palette
                              </div>
                              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                                  {UI_BRAND_THEME_ORDER.map((brandId) => {
                                      const theme = UI_BRAND_THEME_CONFIGS[brandId];
                                      const active = uiBrandTheme === brandId;
                                        if (active) {
                                          return (
                                            <button
                                              key={brandId}
                                              type="button"
                                              onClick={() => setUiBrandTheme(brandId)}
                                              className="vf-brand-chip flex items-center gap-2 rounded-lg border border-transparent px-2.5 py-2 text-left text-[11px] font-semibold text-white transition-colors"
                                              aria-pressed="true"
                                              data-active={true}
                                              data-brand-theme={brandId}
                                            >
                                              <span
                                                className="vf-brand-swatch h-3.5 w-3.5 shrink-0 rounded-full border border-white/30"
                                                data-brand-swatch={brandId}
                                                aria-hidden="true"
                                              />
                                              <span className="min-w-0">
                                                <span className="block truncate">{theme.label}</span>
                                                <span className="block truncate text-[10px] font-medium text-[color:var(--vf-text-muted)]">{theme.description}</span>
                                              </span>
                                            </button>
                                          );
                                        }
                                        return (
                                          <button
                                            key={brandId}
                                            type="button"
                                            onClick={() => setUiBrandTheme(brandId)}
                                            className="vf-brand-chip flex items-center gap-2 rounded-lg border border-[color:var(--vf-border)] bg-[color:var(--vf-surface-soft)] px-2.5 py-2 text-left text-[11px] font-semibold text-[color:var(--vf-text-muted)] transition-colors hover:bg-[color:var(--vf-surface-muted)]"
                                            aria-pressed="false"
                                            data-active={false}
                                            data-brand-theme={brandId}
                                          >
                                            <span
                                              className="vf-brand-swatch h-3.5 w-3.5 shrink-0 rounded-full border border-white/30"
                                              data-brand-swatch={brandId}
                                              aria-hidden="true"
                                            />
                                            <span className="min-w-0">
                                              <span className="block truncate">{theme.label}</span>
                                              <span className="block truncate text-[10px] font-medium text-[color:var(--vf-text-muted)]">{theme.description}</span>
                                            </span>
                                          </button>
                                        );
                                  })}
                              </div>
                          </div>
                          <div className="mt-1.5 text-[10px] text-[color:var(--vf-text-muted)]">Active: {uiTheme === 'system' ? `System (${resolvedTheme === 'dark' ? 'Dark' : 'Light'})` : uiTheme === 'dark' ? 'Dark' : 'Light'} · {UI_BRAND_THEME_CONFIGS[uiBrandTheme].label}</div>
                      </div>

                      {/* Font scaling */}
                      <div className="mt-4 space-y-2">
                          <div className={`flex justify-between text-[11px] font-semibold ${isDarkUi ? 'text-slate-200' : 'text-gray-700'}`}>
                              <span className="flex items-center gap-1"><Type size={11}/> UI Scale</span>
                              <span className="bg-indigo-500/15 text-indigo-400 px-2 py-0.5 rounded text-[10px] font-bold">{Math.round(uiFontScale * 100)}%</span>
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
                                          className={`py-1 text-[10px] font-bold rounded-lg transition-all duration-200 cursor-pointer ${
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
              </section>



              {/* Audio Engine Selection */}
              <section>
                  <label className={settingsLabelClass}>Audio Engine</label>
                  <div className={settingsCardClass}>
                    <div className="grid grid-cols-1 gap-1.5">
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
                                  className={`rounded-xl border p-2.5 transition-[background-color,border-color,color,box-shadow,transform,opacity,filter] flex items-center gap-2 ${
                                    isActive
                                      ? isDarkUi
                                        ? 'border-indigo-400/70 bg-indigo-500/20'
                                        : 'border-indigo-200 bg-indigo-50'
                                      : isDarkUi
                                        ? 'border-slate-700 bg-slate-950/75 hover:bg-slate-900'
                                        : 'border-gray-200 bg-white hover:border-indigo-200'
                                  } ${(switchLocked || pending || planLockedEngine) ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                              >
                                  {engineKey === 'PRIME' && <Sparkles size={18} className={`shrink-0 ${isActive ? 'text-indigo-500' : isDarkUi ? 'text-slate-400' : 'text-gray-400'}`} />}
                                  {engineKey === 'VECTOR' && <Zap size={18} className={`shrink-0 ${isActive ? 'text-amber-500' : isDarkUi ? 'text-slate-400' : 'text-gray-400'}`} />}
                                  <div className="flex-1 min-w-0">
                                      <div className={`text-[11px] font-semibold ${isDarkUi ? 'text-slate-100' : 'text-slate-800'}`}>{getEngineLabel(engineKey)} Runtime</div>
                                      <div className={`text-[10px] ${isDarkUi ? 'text-slate-400' : 'text-gray-500'}`}>{getEngineSubLabel(engineKey)}</div>
                                      <div className={`mt-0.5 text-[10px] leading-[1rem] ${isDarkUi ? 'text-slate-300' : 'text-slate-600'}`}>
                                          {getEngineDescription(engineKey)}
                                      </div>
                                      <div className="mt-1 flex flex-wrap items-center gap-1">
                                          <span
                                            className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold ${
                                              isDarkUi ? 'border-slate-600 bg-slate-800/80 text-slate-200' : 'border-slate-200 bg-slate-100 text-slate-700'
                                            }`}
                                          >
                                            {getEngineRateLabel(engineKey)}
                                          </span>
                                          <span
                                            className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold ${
                                              isDarkUi ? 'border-slate-600 bg-slate-800/80 text-slate-300' : 'border-slate-200 bg-slate-100 text-slate-600'
                                            }`}
                                          >
                                            {getEngineCharsPerVfLabel(engineKey)}
                                          </span>
                                        </div>
                                      {connectedServer ? (
                                          <div className="mt-1 flex flex-wrap items-center gap-1">
                                              <span
                                                className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold ${
                                                  isDarkUi ? 'border-cyan-500/30 bg-cyan-500/12 text-cyan-100' : 'border-cyan-200 bg-cyan-50 text-cyan-700'
                                                }`}
                                              >
                                                Server: {connectedServer}
                                              </span>
                                          </div>
                                      ) : null}
                                      {showAccessBlockedNote && (
                                          <div className={`mt-1 text-[10px] font-medium ${isDarkUi ? 'text-amber-300' : 'text-amber-700'}`}>
                                              {accessBlockedDetail}
                                          </div>
                                      )}
                                      {planLockedEngine && (
                                          <div className={`mt-1 text-[10px] font-medium ${isDarkUi ? 'text-amber-300' : 'text-amber-700'}`}>
                                              {PRIME_ACCESS_LOCK_MESSAGE}
                                          </div>
                                      )}
                                  </div>
                                  <span className={`text-[10px] font-bold rounded-md border px-2 py-1 ${getRuntimeStateClasses(status.state)}`}>
                                      {pending ? 'Starting' : getRuntimeStateLabel(status.state)}
                                  </span>
                              </button>
                          );
                      })}
                    </div>
                  </div>
              </section>

          </div>

          <div className={`p-3 border-t flex justify-end ${isDarkUi ? 'border-slate-800 bg-slate-950/90' : 'border-slate-200 bg-slate-50/95'}`}>
              <Button className="px-5" size="sm" onClick={() => setShowSettings(false)}>Save Changes</Button>
          </div>
      </div>
  </div>
);
};
