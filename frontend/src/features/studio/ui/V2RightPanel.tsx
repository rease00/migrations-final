import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mic2, Bot, Sliders, Music, Globe, History, ChevronRight, ChevronLeft } from 'lucide-react';
import { GenerationSettings, ActiveTtsEngineKey } from '@/types';
import { VoicePickerDrawer } from '@/features/studio/v2/VoicePickerDrawer';
import { PresetsPanel, type VoicePreset } from '@/features/studio/v2/PresetsPanel';
import { SettingsPanel as SettingsPanelV2 } from '@/features/studio/v2/SettingsPanel';
import { MixPanel } from '@/features/studio/v2/MixPanel';
import { TranslatePanel } from '@/features/studio/v2/TranslatePanel';
import { HistoryPanel as HistoryPanelV2 } from '@/features/studio/v2/HistoryPanel';

import { useWorkspaceViewport } from '@/shared/ui/useWorkspaceViewport';

interface V2RightPanelProps {
  v2RightPanelOpen: boolean;
  setV2RightPanelOpen: (open: boolean) => void;
  v2RightActiveTab: 'voices' | 'presets' | 'settings' | 'mix' | 'translate' | 'history';
  setV2RightActiveTab: React.Dispatch<React.SetStateAction<'voices' | 'presets' | 'settings' | 'mix' | 'translate' | 'history'>>;
  settings: GenerationSettings;
  setSettings: React.Dispatch<React.SetStateAction<GenerationSettings>>;
  previewState: any;
  galleryVoicePool: any[];
  handleVoicePreview: (voiceId: string, name: string) => Promise<void>;
  isStudioMultiSpeakerEnabled: boolean;
  characterLibrary: any[];
  openVoiceConversionForVoiceId: (voiceId: string, speakerName?: string, characterId?: string) => void;
  studioVoiceOptions: any[];
  castSpeakers: any[];
  castVoiceOptions: any[];
  speakerVcReferenceMap: any;
  upsertSpeakerVoiceMapping: (speaker: string, voiceId: string, mapping?: any) => any;
  isAutoAssigningCast: boolean;
  autoAssignCastVoices: () => void;
  v2Presets: VoicePreset[];
  setV2Presets: React.Dispatch<React.SetStateAction<VoicePreset[]>>;
  handleApplyPreset: (preset: VoicePreset) => void;
  v2Stability: number;
  setV2Stability: (s: number) => void;
  v2StyleExaggeration: number;
  setV2StyleExaggeration: (s: number) => void;
  v2BgMusicVolume: number;
  setV2BgMusicVolume: (v: number) => void;
  customMusicTrackUpload: any;
  setCustomMusicTrackUploadManaged: (upload: any) => void;
  text: string;
  setText: (t: string) => void;
  v2HistoryItems: any[];
  v2DeletedHistoryIds: string[];
  setV2DeletedHistoryIds: React.Dispatch<React.SetStateAction<string[]>>;
  setGeneratedAudioUrlManaged: (url: string | null) => void;
  setV2DockStatus: (status: any) => void;
  activateTtsEngine: (engine: ActiveTtsEngineKey) => Promise<void>;
}

export const V2RightPanel: React.FC<V2RightPanelProps> = ({
  v2RightPanelOpen,
  setV2RightPanelOpen,
  v2RightActiveTab,
  setV2RightActiveTab,
  settings,
  setSettings,
  previewState,
  galleryVoicePool,
  handleVoicePreview,
  isStudioMultiSpeakerEnabled,
  characterLibrary,
  openVoiceConversionForVoiceId,
  studioVoiceOptions,
  castSpeakers,
  castVoiceOptions,
  speakerVcReferenceMap,
  upsertSpeakerVoiceMapping,
  isAutoAssigningCast,
  autoAssignCastVoices,
  v2Presets,
  setV2Presets,
  handleApplyPreset,
  v2Stability,
  setV2Stability,
  v2StyleExaggeration,
  setV2StyleExaggeration,
  v2BgMusicVolume,
  setV2BgMusicVolume,
  customMusicTrackUpload,
  setCustomMusicTrackUploadManaged,
  text,
  setText,
  v2HistoryItems,
  v2DeletedHistoryIds,
  setV2DeletedHistoryIds,
  setGeneratedAudioUrlManaged,
  setV2DockStatus,
  activateTtsEngine,
}) => {
  const { isPhone } = useWorkspaceViewport();

  return (
    <div className="shrink-0 h-full flex flex-row z-20">
      {/* Desktop Right Sidebar Panel (Inline next to tab rail) */}
      {!isPhone && (
        <AnimatePresence>
          {v2RightPanelOpen && (
            <motion.div
              key={`mainapp-v2-desktop-panel-${v2RightActiveTab}`}
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 340, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ type: "spring", bounce: 0, duration: 0.3 }}
              className="h-full border-l border-white/5 bg-[color:var(--vf-surface)]/40 backdrop-blur-md flex flex-col overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-5 pt-4 pb-2.5 shrink-0 border-b border-[color:var(--vf-border)]/40">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-[color:var(--vf-accent-primary)] animate-pulse" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    {v2RightActiveTab === "voices" 
                      ? "VOICES PANEL" 
                      : `${v2RightActiveTab.toUpperCase()} PANEL`}
                  </span>
                </div>
                <button
                  id="v2-close-right-panel-desktop"
                  onClick={() => setV2RightPanelOpen(false)}
                  className="p-1 rounded-lg hover:bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              {/* Drawer Panel content */}
              <div className="flex-1 overflow-y-auto p-2 pb-12 md:p-4 overflow-x-hidden studio-scrollbar">
                {v2RightActiveTab === "voices" && (
                  <VoicePickerDrawer
                    selectedVoiceId={settings.voiceId}
                    onSelectVoice={(id) => setSettings((prev) => ({ ...prev, voiceId: id }))}
                    previewingVoiceId={previewState?.id || null}
                    onPreviewVoice={(voiceId) => {
                      const voice = (galleryVoicePool || []).find(v => v?.id === voiceId);
                      void handleVoicePreview(voiceId, voice ? voice.name : "");
                    }}
                    isMultiSpeaker={isStudioMultiSpeakerEnabled}
                    onOpenVoiceClone={(voiceId, speakerName) => {
                      const char = (characterLibrary || []).find(c => c?.name?.toLowerCase() === speakerName?.toLowerCase());
                      openVoiceConversionForVoiceId(voiceId, speakerName, char?.id);
                    }}
                    voices={studioVoiceOptions}
                    castSpeakers={castSpeakers}
                    characterLibrary={characterLibrary}
                    castVoiceOptions={(castVoiceOptions && castVoiceOptions.length > 0) ? castVoiceOptions : studioVoiceOptions}
                    speakerVcReferenceMap={speakerVcReferenceMap}
                    onUpdateSpeakerVoice={(speaker, voiceId) => {
                      setSettings((prev) => ({
                        ...prev,
                        speakerMapping: upsertSpeakerVoiceMapping(speaker, voiceId, prev.speakerMapping),
                      }));
                    }}
                    isAutoAssigningCast={isAutoAssigningCast}
                    onAutoAssignCast={autoAssignCastVoices}
                  />
                )}
                {v2RightActiveTab === "presets" && (
                  <PresetsPanel
                    presets={v2Presets}
                    onCreatePreset={(newPreset) => {
                      const p: VoicePreset = {
                        ...newPreset,
                        id: String(Date.now()),
                      };
                      setV2Presets((prev) => [...prev, p]);
                    }}
                    onDeletePreset={(id) => {
                      setV2Presets((prev) => prev.filter((p) => p.id !== id));
                    }}
                    onApplyPreset={(preset) => {
                      handleApplyPreset(preset);
                      setV2RightPanelOpen(false);
                    }}
                  />
                )}
                {v2RightActiveTab === "settings" && (
                  <SettingsPanelV2
                    engine={settings.engine}
                    onEngineChange={activateTtsEngine}
                    speed={settings.speed}
                    onSpeedChange={(s) => setSettings((prev) => ({ ...prev, speed: s }))}
                    pitch={settings.pitch as "Medium" | "Low" | "High"}
                    onPitchChange={(p) => setSettings((prev) => ({ ...prev, pitch: p as any }))}
                    stability={v2Stability}
                    onStabilityChange={setV2Stability}
                    styleExaggeration={v2StyleExaggeration}
                    onStyleExaggerationChange={setV2StyleExaggeration}
                  />
                )}
                {v2RightActiveTab === "mix" && (
                  <MixPanel
                    selectedTrackId={settings.musicTrackId || null}
                    onSelectTrack={(id) => setSettings((prev) => ({ ...prev, musicTrackId: id || undefined }))}
                    volume={v2BgMusicVolume}
                    onVolumeChange={setV2BgMusicVolume}
                    customMusicTrackUpload={customMusicTrackUpload}
                    onUploadCustomTrack={setCustomMusicTrackUploadManaged}
                  />
                )}
                {v2RightActiveTab === "translate" && (
                  <TranslatePanel
                    currentText={text}
                    onApplyTranslation={(newText) => {
                      setText(newText);
                      setV2RightPanelOpen(false);
                    }}
                  />
                )}
                {v2RightActiveTab === "history" && (
                  <HistoryPanelV2
                    items={v2HistoryItems.filter((item) => !v2DeletedHistoryIds.includes(item.id))}
                    onPlayItem={(item) => {
                      setGeneratedAudioUrlManaged(item.audioUrl || null);
                      setV2DockStatus("playing");
                    }}
                    onDeleteItem={(id) => {
                      setV2DeletedHistoryIds((prev) => [...prev, id]);
                    }}
                  />
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* Mobile Popup (Portaled) */}
      {isPhone && typeof window !== "undefined" && createPortal(
        <AnimatePresence>
          {v2RightPanelOpen && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center pointer-events-none">
              {/* Dark semi-transparent backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setV2RightPanelOpen(false)}
                className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 pointer-events-auto cursor-pointer"
              />
              {/* Centered card popup */}
              <motion.div
                key={`mainapp-v2-popup-${v2RightActiveTab}`}
                initial={{ opacity: 0, scale: 0.9, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 15 }}
                transition={{ type: "spring", damping: 25, stiffness: 220 }}
                className="relative w-[90vw] max-w-[400px] h-[75vh] rounded-2xl border border-[color:var(--vf-accent-primary)]/20 shadow-[0_20px_50px_rgba(0,0,0,0.7)] z-40 flex flex-col overflow-hidden vf-glass-premium vf-glow-card text-[color:var(--vf-text)] pointer-events-auto"
              >
                {/* Header */}
                <div className="flex items-center justify-between px-5 pt-4 pb-2.5 shrink-0 border-b border-[color:var(--vf-border)]/40 relative">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-[color:var(--vf-accent-primary)] animate-pulse" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      {v2RightActiveTab === "voices" 
                        ? "VOICES PANEL" 
                        : `${v2RightActiveTab.toUpperCase()} PANEL`}
                    </span>
                  </div>
                  <button
                    id="v2-close-right-panel"
                    onClick={() => setV2RightPanelOpen(false)}
                    className="p-1 rounded-lg hover:bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
                {/* Drawer Panel content */}
                <div className="flex-1 overflow-y-auto p-2 pb-12 md:p-4 overflow-x-hidden studio-scrollbar">
                  {v2RightActiveTab === "voices" && (
                    <VoicePickerDrawer
                      selectedVoiceId={settings.voiceId}
                      onSelectVoice={(id) => setSettings((prev) => ({ ...prev, voiceId: id }))}
                      previewingVoiceId={previewState?.id || null}
                      onPreviewVoice={(voiceId) => {
                        const voice = (galleryVoicePool || []).find(v => v?.id === voiceId);
                        void handleVoicePreview(voiceId, voice ? voice.name : "");
                      }}
                      isMultiSpeaker={isStudioMultiSpeakerEnabled}
                      onOpenVoiceClone={(voiceId, speakerName) => {
                        const char = (characterLibrary || []).find(c => c?.name?.toLowerCase() === speakerName?.toLowerCase());
                        openVoiceConversionForVoiceId(voiceId, speakerName, char?.id);
                      }}
                      voices={studioVoiceOptions}
                      castSpeakers={castSpeakers}
                      characterLibrary={characterLibrary}
                      castVoiceOptions={(castVoiceOptions && castVoiceOptions.length > 0) ? castVoiceOptions : studioVoiceOptions}
                      speakerVcReferenceMap={speakerVcReferenceMap}
                      onUpdateSpeakerVoice={(speaker, voiceId) => {
                        setSettings((prev) => ({
                          ...prev,
                          speakerMapping: upsertSpeakerVoiceMapping(speaker, voiceId, prev.speakerMapping),
                        }));
                      }}
                      isAutoAssigningCast={isAutoAssigningCast}
                      onAutoAssignCast={autoAssignCastVoices}
                    />
                  )}
                  {v2RightActiveTab === "presets" && (
                    <PresetsPanel
                      presets={v2Presets}
                      onCreatePreset={(newPreset) => {
                        const p: VoicePreset = {
                          ...newPreset,
                          id: String(Date.now()),
                        };
                        setV2Presets((prev) => [...prev, p]);
                      }}
                      onDeletePreset={(id) => {
                        setV2Presets((prev) => prev.filter((p) => p.id !== id));
                      }}
                      onApplyPreset={(preset) => {
                        handleApplyPreset(preset);
                        setV2RightPanelOpen(false);
                      }}
                    />
                  )}
                  {v2RightActiveTab === "settings" && (
                    <SettingsPanelV2
                      engine={settings.engine}
                      onEngineChange={activateTtsEngine}
                      speed={settings.speed}
                      onSpeedChange={(s) => setSettings((prev) => ({ ...prev, speed: s }))}
                      pitch={settings.pitch as "Medium" | "Low" | "High"}
                      onPitchChange={(p) => setSettings((prev) => ({ ...prev, pitch: p as any }))}
                      stability={v2Stability}
                      onStabilityChange={setV2Stability}
                      styleExaggeration={v2StyleExaggeration}
                      onStyleExaggerationChange={setV2StyleExaggeration}
                    />
                  )}
                  {v2RightActiveTab === "mix" && (
                    <MixPanel
                      selectedTrackId={settings.musicTrackId || null}
                      onSelectTrack={(id) => setSettings((prev) => ({ ...prev, musicTrackId: id || undefined }))}
                      volume={v2BgMusicVolume}
                      onVolumeChange={setV2BgMusicVolume}
                      customMusicTrackUpload={customMusicTrackUpload}
                      onUploadCustomTrack={setCustomMusicTrackUploadManaged}
                    />
                  )}
                  {v2RightActiveTab === "translate" && (
                    <TranslatePanel
                      currentText={text}
                      onApplyTranslation={(newText) => {
                        setText(newText);
                        setV2RightPanelOpen(false);
                      }}
                    />
                  )}
                  {v2RightActiveTab === "history" && (
                    <HistoryPanelV2
                      items={v2HistoryItems.filter((item) => !v2DeletedHistoryIds.includes(item.id))}
                      onPlayItem={(item) => {
                        setGeneratedAudioUrlManaged(item.audioUrl || null);
                        setV2DockStatus("playing");
                      }}
                      onDeleteItem={(id) => {
                        setV2DeletedHistoryIds((prev) => [...prev, id]);
                      }}
                    />
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Right Tab Rail */}
      <aside className="hidden md:flex w-14 shrink-0 h-full bg-gradient-to-b from-[color:var(--vf-bg)]/95 to-[color:var(--vf-surface-soft)]/98 border-l border-[color:var(--vf-accent-primary)]/15 flex flex-col items-center py-4 gap-3 z-20 backdrop-blur-2xl shadow-[-8px_0_32px_rgba(0,0,0,0.4)]">
        {([
          { id: "voices" as const, icon: Mic2, label: isStudioMultiSpeakerEnabled ? "Cast" : "Voices" },
          { id: "presets" as const, icon: Bot, label: "Presets" },
          { id: "settings" as const, icon: Sliders, label: "Settings" },
          { id: "mix" as const, icon: Music, label: "Mixing" },
          { id: "translate" as const, icon: Globe, label: "Translate" },
          { id: "history" as const, icon: History, label: "History" },
        ]).map((tab) => {
          const isActive = v2RightActiveTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (v2RightActiveTab === tab.id && v2RightPanelOpen) {
                  setV2RightPanelOpen(false);
                } else {
                  setV2RightActiveTab(tab.id);
                  setV2RightPanelOpen(true);
                }
              }}
              className={`relative flex flex-col items-center justify-center h-11 w-11 rounded-xl transition-all duration-300 transform hover:scale-105 active:scale-95 cursor-pointer ${
                isActive && v2RightPanelOpen
                  ? "bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border border-[color:var(--vf-accent-primary)]/30 shadow-[0_0_12px_var(--vf-accent-primary-glow)]"
                  : "text-slate-400 hover:bg-white/[0.04] hover:text-white"
              }`}
              title={tab.label}
            >
              <tab.icon className={`h-4.5 w-4.5 transition-transform duration-300 ${isActive && v2RightPanelOpen ? 'scale-110 drop-shadow-[0_0_6px_var(--vf-accent-primary-glow)]' : ''}`} />
              <span className="text-[8.5px] mt-0.5 font-bold tracking-wide scale-90">{tab.label}</span>
              {isActive && v2RightPanelOpen && (
                <motion.div
                  layoutId="activeRailBorder"
                  className="absolute right-0 w-1.5 h-5 bg-[color:var(--vf-accent-primary)] rounded-l-lg shadow-[0_0_10px_var(--vf-accent-primary-glow)]"
                  transition={{ type: "spring", stiffness: 320, damping: 25 }}
                />
              )}
            </button>
          );
        })}

        {/* Collapse/Expand Toggle Button */}
        <div className="mt-auto pt-2 border-t border-white/5 w-full flex justify-center">
          <button
            type="button"
            onClick={() => setV2RightPanelOpen(!v2RightPanelOpen)}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-white transition-all cursor-pointer"
            title={v2RightPanelOpen ? "Collapse Panel" : "Expand Panel"}
          >
            {v2RightPanelOpen ? (
              <ChevronRight size={18} />
            ) : (
              <ChevronLeft size={18} />
            )}
          </button>
        </div>
      </aside>
    </div>
  );
};
