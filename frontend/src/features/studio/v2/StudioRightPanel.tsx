/**
 * StudioRightPanel — Desktop right panel + mobile portal for 6 studio tabs.
 *
 * Renders both the inline desktop panel and the portaled mobile popup for:
 * Voices, Presets, Settings, Mixing, Translate, History.
 */
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Mic2, Bot, Sliders, Music, Globe, History, X } from "lucide-react";
import { VoicePickerDrawer } from "./VoicePickerDrawer";
import { PresetsPanel, type VoicePreset } from "./PresetsPanel";
import { SettingsPanel } from "./SettingsPanel";
import { MixPanel } from "./MixPanel";
import { TranslatePanel } from "./TranslatePanel";
import { HistoryPanel, type HistoryItem } from "./HistoryPanel";
import type { TtsEngineKey } from "@/types";

export type RightTabId = "voices" | "presets" | "settings" | "mix" | "translate" | "history";

interface StudioRightPanelProps {
  isPhone: boolean;
  activeTab: RightTabId;
  rightPanelOpen: boolean;
  selectedVoiceId: string;
  previewingVoiceId: string | null;
  presets: VoicePreset[];
  engine: TtsEngineKey;
  speed: number;
  pitch: "Low" | "Medium" | "High";
  stability: number;
  styleExaggeration: number;
  bgMusicId: string | null;
  bgMusicVolume: number;
  text: string;
  historyItems: HistoryItem[];
  onSelectVoice: (id: string) => void;
  onPreviewVoice: (id: string) => void;
  onCreatePreset: (preset: Omit<VoicePreset, "id">) => void;
  onDeletePreset: (id: string) => void;
  onApplyPreset: (preset: VoicePreset) => void;
  onEngineChange: (engine: TtsEngineKey) => void;
  onSpeedChange: (speed: number) => void;
  onPitchChange: (pitch: "Low" | "Medium" | "High") => void;
  onStabilityChange: (stability: number) => void;
  onStyleExaggerationChange: (value: number) => void;
  onSelectTrack: (trackId: string | null) => void;
  onMusicVolumeChange: (vol: number) => void;
  onApplyTranslation: (text: string) => void;
  onPlayHistoryItem: (item: HistoryItem) => void;
  onDeleteHistoryItem: (id: string) => void;
  onClose: () => void;
  onTabChange: (tab: RightTabId) => void;
}

const TAB_ITEMS = [
  { id: "voices" as RightTabId, icon: Mic2, label: "Voices" },
  { id: "presets" as RightTabId, icon: Bot, label: "Presets" },
  { id: "settings" as RightTabId, icon: Sliders, label: "Settings" },
  { id: "mix" as RightTabId, icon: Music, label: "Mixing" },
  { id: "translate" as RightTabId, icon: Globe, label: "Translate" },
  { id: "history" as RightTabId, icon: History, label: "History" },
];

function RightPanelContent({ activeTab, selectedVoiceId, previewingVoiceId, presets, engine, speed, pitch, stability, styleExaggeration, bgMusicId, bgMusicVolume, text, historyItems, onSelectVoice, onPreviewVoice, onCreatePreset, onDeletePreset, onApplyPreset, onEngineChange, onSpeedChange, onPitchChange, onStabilityChange, onStyleExaggerationChange, onSelectTrack, onMusicVolumeChange, onApplyTranslation, onPlayHistoryItem, onDeleteHistoryItem, onClose }: StudioRightPanelProps) {
  return (
    <>
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-4 pb-2.5 shrink-0 border-b border-[color:var(--vf-border)]/40">
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
          <span className="text-xs font-bold uppercase tracking-wider text-[color:var(--vf-text-muted)]">
            {activeTab === "voices" ? "VOICES PANEL" : `${activeTab.toUpperCase()} PANEL`}
          </span>
        </div>
        <button onClick={onClose} className="p-1 rounded-lg hover:bg-white/5 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] cursor-pointer">
          <X size={16} />
        </button>
      </div>
      {/* Content */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 pb-12 studio-scrollbar">
        {activeTab === "voices" && (
          <VoicePickerDrawer
            selectedVoiceId={selectedVoiceId}
            onSelectVoice={onSelectVoice}
            previewingVoiceId={previewingVoiceId}
            onPreviewVoice={onPreviewVoice}
          />
        )}
        {activeTab === "presets" && (
          <PresetsPanel
            presets={presets}
            onCreatePreset={onCreatePreset}
            onDeletePreset={onDeletePreset}
            onApplyPreset={onApplyPreset}
          />
        )}
        {activeTab === "settings" && (
          <SettingsPanel
            engine={engine}
            onEngineChange={onEngineChange}
            speed={speed}
            onSpeedChange={onSpeedChange}
            pitch={pitch}
            onPitchChange={onPitchChange}
            stability={stability}
            onStabilityChange={onStabilityChange}
            styleExaggeration={styleExaggeration}
            onStyleExaggerationChange={onStyleExaggerationChange}
          />
        )}
        {activeTab === "mix" && (
          <MixPanel
            selectedTrackId={bgMusicId}
            onSelectTrack={onSelectTrack}
            volume={bgMusicVolume}
            onVolumeChange={onMusicVolumeChange}
          />
        )}
        {activeTab === "translate" && (
          <TranslatePanel
            currentText={text}
            onApplyTranslation={onApplyTranslation}
          />
        )}
        {activeTab === "history" && (
          <HistoryPanel
            items={historyItems}
            onPlayItem={onPlayHistoryItem}
            onDeleteItem={onDeleteHistoryItem}
          />
        )}
      </div>
    </>
  );
}

export function StudioRightPanel(props: StudioRightPanelProps) {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const { isPhone, activeTab, rightPanelOpen, onTabChange, onClose } = props;

  return (
    <div className="shrink-0 h-full flex flex-row z-10">
      {/* Desktop right panel (inline) */}
      {!isPhone && (
        <AnimatePresence>
          {rightPanelOpen && (
            <motion.div
              key={`studio-dsk-${activeTab}`}
              initial={shouldReduceMotion ? { width: 340, opacity: 1 } : { width: 0, opacity: 0 }}
              animate={{ width: 340, opacity: 1 }}
              exit={shouldReduceMotion ? { width: 340, opacity: 1 } : { width: 0, opacity: 0 }}
              transition={shouldReduceMotion ? { duration: 0 } : { type: "spring", bounce: 0, duration: 0.3 }}
              className="h-full border-l border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] flex flex-col overflow-hidden"
            >
              <RightPanelContent {...props} />
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* Right Tab Rail */}
      <aside className="hidden md:flex w-14 shrink-0 h-full bg-[color:var(--vf-surface)] border-l border-[color:var(--vf-border)]/40 flex flex-col items-center py-4 gap-3">
        {TAB_ITEMS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => { if (isActive && rightPanelOpen) onClose(); else { onTabChange(tab.id); } }}
              className={`relative flex flex-col items-center justify-center h-12 w-12 rounded-xl transition-all vf-rail-tab cursor-pointer ${
                isActive && rightPanelOpen
                  ? "bg-cyan-500/15 text-cyan-400 border border-cyan-500/20"
                  : "text-[var(--vf-color-text-muted)] hover:bg-white/5 hover:text-[color:var(--vf-text)]"
              }`}
              title={tab.label}
            >
              <tab.icon className="h-4.5 w-4.5" />
              <span className="vf-rail-label">{tab.label}</span>
              {isActive && rightPanelOpen && (
                <motion.div
                  layoutId="activeRailBorder"
                  className="absolute right-0 w-0.5 h-5 bg-cyan-400 rounded-l"
                  transition={shouldReduceMotion ? { duration: 0 } : { type: "spring", stiffness: 300, damping: 30 }}
                />
              )}
            </button>
          );
        })}
      </aside>

      {/* Mobile popup (portaled) */}
      {isPhone && typeof window !== "undefined" && createPortal(
        <AnimatePresence>
          {rightPanelOpen && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center pointer-events-none p-3">
              <motion.div
                initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
                onClick={onClose}
                className="fixed inset-0 bg-black/40 z-30 pointer-events-auto cursor-pointer"
              />
              <motion.div
                key={`studio-pop-${activeTab}`}
                initial={shouldReduceMotion ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={shouldReduceMotion ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
                transition={shouldReduceMotion ? { duration: 0 } : { type: "spring", damping: 26, stiffness: 240 }}
                className="relative w-full max-w-[340px] h-auto max-h-[82dvh] rounded-2xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)]/95 shadow-[0_24px_64px_rgba(0,0,0,0.55)] z-40 flex flex-col overflow-hidden text-[color:var(--vf-text)] pointer-events-auto"
              >
                <RightPanelContent {...props}
                  onApplyPreset={(preset) => { props.onApplyPreset(preset); onClose(); }}
                  onApplyTranslation={(text) => { props.onApplyTranslation(text); onClose(); }}
                />
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
