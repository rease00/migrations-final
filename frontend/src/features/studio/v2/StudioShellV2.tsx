/**
 * StudioShellV2 — Studio workspace orchestrator (~350 lines)
 *
 * Owns all shared state and generation logic. Composes extracted sub-components:
 * StudioHeaderV2, StudioMobileNav, StudioLeftRail, StudioRightPanel.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useNavigation } from "react-router";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { fadeIn } from "@/ui/motion";
import { EditorPane } from "./EditorPane";
import { GenerationDock } from "./GenerationDock";
import { TtsStorageNotice } from "../components/TtsStorageNotice";
import { useStudioGenerate } from "../hooks/useStudioGenerate";
import { useStudioStore } from "./studioStore";
import { saveStudioDraft } from "@services/studioDraftService";
import { audioBufferToWav } from "@services/geminiService";
import { VOICES } from "@/constants";
import type { StudioEditorMode, GenerationSettings, TtsEngineKey } from "@/types";
import { useWorkspaceViewport } from "@/shared/ui/useWorkspaceViewport";
import { globalStreamPool } from '@/shared/audio/streamUrlPool';
import { StudioHeaderV2 } from "./StudioHeaderV2";
import { StudioMobileNav } from "./StudioMobileNav";
import { StudioLeftRail } from "./StudioLeftRail";
import { StudioRightPanel, type RightTabId } from "./StudioRightPanel";
import type { VoicePreset } from "./PresetsPanel";
import type { HistoryItem } from "./HistoryPanel";
import { Mic2, Bot, Sliders, Music, Globe, History } from "lucide-react";

const DRAFT_KEY = "vf:studio-v2:draft";

export function StudioShellV2() {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const navigate = useNavigate();
  const navigation = useNavigation();
  const isRouteLoading = navigation.state === "loading";
  const { isPhone } = useWorkspaceViewport();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  /* ── script state ──────────────────────────── */
  const [text, setText] = useState("");
  const [editorMode, setEditorMode] = useState<StudioEditorMode>("raw");

  /* ── workspace settings states ─────────────── */
  const [engine, setEngine] = useState<TtsEngineKey>("PRIME");
  const [speed, setSpeed] = useState(1.0);
  const [pitch, setPitch] = useState<"Low" | "Medium" | "High">("Medium");
  const [stability, setStability] = useState(0.75);
  const [styleExaggeration, setStyleExaggeration] = useState(0.85);

  /* ── sidebar tabs state ────────────────────── */
  const [activeTab, setActiveTab] = useState<RightTabId>("voices");
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  useEffect(() => { if (isPhone) setRightPanelOpen(false); }, [isPhone]);

  /* ── presets ───────────────────────────────── */
  const [presets, setPresets] = useState<VoicePreset[]>([
    { id: "hero", name: "Dramatic Narrator", voiceId: "v3", speed: 1.1, pitch: "Medium" },
    { id: "calm", name: "Calm Storyteller", voiceId: "v4", speed: 0.95, pitch: "Low" }
  ]);

  /* ── mixing ────────────────────────────────── */
  const [bgMusicId, setBgMusicId] = useState<string | null>(null);
  const [bgMusicVolume, setBgMusicVolume] = useState(25);

  /* ── history ───────────────────────────────── */
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);

  /* ── voice state ───────────────────────────── */
  const [selectedVoiceId, setSelectedVoiceId] = useState(VOICES[0]?.id ?? "");
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);

  /* ── generation state ──────────────────────── */
  const [status, setStatus] = useState<"idle" | "generating" | "playing" | "paused" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [draftSaved, setDraftSaved] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const progressIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (progressIntervalRef.current !== null) { clearInterval(progressIntervalRef.current); progressIntervalRef.current = null; }
      abortRef.current?.abort();
    };
  }, []);

  const { synthesize } = useStudioGenerate();
  const storeStartGeneration = useStudioStore((s) => s.startGeneration);
  const storeSetProgress = useStudioStore((s) => s.setProgress);
  const storeCompleteGeneration = useStudioStore((s) => s.completeGeneration);
  const storeFailGeneration = useStudioStore((s) => s.failGeneration);
  const storeCancelGeneration = useStudioStore((s) => s.cancelGeneration);
  const storeSetStatus = useStudioStore((s) => s.setStatus);

  /* ── draft persistence ─────────────────────── */
  useEffect(() => { try { const saved = localStorage.getItem(DRAFT_KEY); if (saved) setText(saved); } catch { /* */ } }, []);
  useEffect(() => { try { localStorage.setItem(DRAFT_KEY, text); } catch { /* */ } }, [text]);

  /* ── generate handler ──────────────────────── */
  const handleGenerate = useCallback(async () => {
    if (!text.trim() || status === "generating") return;
    setStatus("generating"); setProgress(0); setAudioUrl(null); setErrorMessage(undefined);
    const controller = new AbortController();
    abortRef.current = controller;
    const voice = VOICES.find((v) => v.id === selectedVoiceId) ?? VOICES[0]!;
    storeStartGeneration({ label: text.slice(0, 80) + (text.length > 80 ? "…" : ""), voiceName: voice?.name ?? selectedVoiceId });
    progressIntervalRef.current = setInterval(() => { setProgress((p) => { const n = Math.min(p + 8, 90); storeSetProgress(n); return n; }); }, 600);
    const settings: GenerationSettings = { voiceId: voice!.id, speed, pitch, language: voice!.accent, engine, helperProvider: 'GEMINI' };
    try {
      const result = await synthesize(text, settings, 'speech', controller.signal);
      if (progressIntervalRef.current !== null) { clearInterval(progressIntervalRef.current); progressIntervalRef.current = null; }
      setProgress(100);
      let url: string | null = null;
      if (result instanceof Blob) url = globalStreamPool.acquire(result, `studio-result:blob:${result.size}:${result.type}`);
      else if (result instanceof ArrayBuffer) url = globalStreamPool.acquire(new Blob([result], { type: "audio/mp3" }), `studio-result:buf:${result.byteLength}`);
      else if (typeof result === "object" && result !== null && "audioUrl" in result) url = (result as { audioUrl: string }).audioUrl;
      else if (result && typeof result === "object" && ("sampleRate" in result || (typeof AudioBuffer !== "undefined" && (result as any) instanceof AudioBuffer))) {
        try { const wavBlob = await audioBufferToWav(result as AudioBuffer); url = globalStreamPool.acquire(wavBlob, `studio-wav:${wavBlob.size}`); } catch (e) { console.error("WAV conversion failed:", e); }
      }
      setAudioUrl(url); storeCompleteGeneration(url); setStatus("idle");
      if (url) { setHistoryItems((prev) => [{ id: String(Date.now()), text: text.slice(0, 50) + (text.length > 50 ? "…" : ""), voiceName: voice?.name ?? selectedVoiceId, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), duration: "0:24", audioUrl: url }, ...prev]); }
    } catch (err: unknown) {
      if (progressIntervalRef.current !== null) { clearInterval(progressIntervalRef.current); progressIntervalRef.current = null; }
      if ((err as Error).name === "AbortError") { setStatus("idle"); storeCancelGeneration(); }
      else { setStatus("error"); const msg = (err as Error).message || "Generation failed"; setErrorMessage(msg); storeFailGeneration(msg); }
    }
  }, [text, selectedVoiceId, status, synthesize, speed, pitch, engine, storeStartGeneration, storeSetProgress, storeCompleteGeneration, storeFailGeneration, storeCancelGeneration]);

  const handleStop = useCallback(() => { abortRef.current?.abort(); if (progressIntervalRef.current !== null) { clearInterval(progressIntervalRef.current); progressIntervalRef.current = null; } setStatus("idle"); setProgress(0); storeCancelGeneration(); }, [storeCancelGeneration]);
  const handlePlay = useCallback(() => { setStatus("playing"); storeSetStatus("playing"); }, [storeSetStatus]);
  const handlePause = useCallback(() => { setStatus("paused"); storeSetStatus("paused"); }, [storeSetStatus]);
  const handleDownload = useCallback(() => { if (!audioUrl) return; const a = document.createElement("a"); a.href = audioUrl; a.download = "voiceflow-studio.mp3"; a.click(); }, [audioUrl]);
  const handlePreviewVoice = useCallback((voiceId: string) => { setPreviewingVoiceId(voiceId); setTimeout(() => setPreviewingVoiceId(null), 2000); }, []);
  const handleSaveDraft = useCallback(async () => { await saveStudioDraft(text, { voiceId: selectedVoiceId, editorMode }); setDraftSaved(true); setTimeout(() => setDraftSaved(false), 2000); }, [text, selectedVoiceId, editorMode]);

  const handleCreatePreset = (p: Omit<VoicePreset, "id">) => setPresets((prev) => [...prev, { ...p, id: String(Date.now()) }]);
  const handleDeletePreset = (id: string) => setPresets((prev) => prev.filter((x) => x.id !== id));
  const handleApplyPreset = (preset: VoicePreset) => { setSelectedVoiceId(preset.voiceId); setSpeed(preset.speed); setPitch(preset.pitch); setActiveTab("settings"); };
  const handleSelectTrack = (trackId: string | null) => setBgMusicId(trackId);
  const handleMusicVolumeChange = (v: number) => setBgMusicVolume(v);
  const handleApplyTranslation = (newText: string) => setText(newText);
  const handlePlayHistory = (item: HistoryItem) => { setAudioUrl(item.audioUrl); setStatus("playing"); };
  const handleDeleteHistory = (id: string) => setHistoryItems((prev) => prev.filter((x) => x.id !== id));

  return (
    <motion.main
      {...fadeIn}
      transition={shouldReduceMotion ? { duration: 0 } : fadeIn.transition}
      className="fixed inset-0 h-[100dvh] w-full bg-[color:var(--vf-color-bg-deep)] text-white flex flex-col overflow-hidden"
      data-studio-v2="true"
      aria-busy={isRouteLoading}
    >
      {/* Mobile navigation drawer */}
      <StudioMobileNav isPhone={isPhone} isMobileMenuOpen={isMobileMenuOpen} onClose={() => setIsMobileMenuOpen(false)} />

      {/* Header */}
      <StudioHeaderV2
        isPhone={isPhone}
        engine={engine}
        onEngineChange={setEngine}
        draftSaved={draftSaved}
        onSaveDraft={handleSaveDraft}
        onToggleMobileMenu={() => setIsMobileMenuOpen((p) => !p)}
      />

      {/* Storage notice */}
      <TtsStorageNotice variant="banner" className="mx-3 mt-2 mb-0 shrink-0" />

      {/* Main body */}
      <div className="flex-1 flex flex-row w-full h-[calc(100dvh-52px-76px)] overflow-hidden relative">
        <StudioLeftRail isPhone={isPhone} onOpenSettings={() => { setActiveTab("settings"); setRightPanelOpen(true); }} />

        {/* Center: Editor */}
        <section className="flex-1 h-full p-3 md:p-6 overflow-y-auto flex flex-col gap-3 md:gap-6 z-0">
          <EditorPane text={text} onChange={setText} editorMode={editorMode} onEditorModeChange={setEditorMode} />
          {isPhone && (
            <div className="w-full flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-none shrink-0 border-t border-b border-[color:var(--vf-border)]/40 py-2.5 bg-[color:var(--vf-surface)] px-1">
              {([
                { id: "voices" as RightTabId, icon: Mic2, label: "Voices" },
                { id: "presets" as RightTabId, icon: Bot, label: "Presets" },
                { id: "settings" as RightTabId, icon: Sliders, label: "Settings" },
                { id: "mix" as RightTabId, icon: Music, label: "Mixing" },
                { id: "translate" as RightTabId, icon: Globe, label: "Translate" },
                { id: "history" as RightTabId, icon: History, label: "History" },
              ] as const).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => { if (isActive && rightPanelOpen) setRightPanelOpen(false); else { setActiveTab(tab.id); setRightPanelOpen(true); } }}
                    className={`vf-rail-tab flex items-center gap-1.5 px-3 whitespace-nowrap transition-all border cursor-pointer ${
                      isActive && rightPanelOpen
                        ? "bg-cyan-500/15 text-cyan-400 border-cyan-500/25 shadow-[0_0_8px_var(--vf-accent-primary-glow)]"
                        : "text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] bg-white/5 border-transparent hover:bg-white/10"
                    }`}
                  >
                    <tab.icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="vf-rail-label">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right panel + tab rail */}
        <StudioRightPanel
          isPhone={isPhone}
          activeTab={activeTab}
          rightPanelOpen={rightPanelOpen}
          selectedVoiceId={selectedVoiceId}
          previewingVoiceId={previewingVoiceId}
          presets={presets}
          engine={engine}
          speed={speed}
          pitch={pitch}
          stability={stability}
          styleExaggeration={styleExaggeration}
          bgMusicId={bgMusicId}
          bgMusicVolume={bgMusicVolume}
          text={text}
          historyItems={historyItems}
          onSelectVoice={setSelectedVoiceId}
          onPreviewVoice={handlePreviewVoice}
          onCreatePreset={handleCreatePreset}
          onDeletePreset={handleDeletePreset}
          onApplyPreset={handleApplyPreset}
          onEngineChange={setEngine}
          onSpeedChange={setSpeed}
          onPitchChange={setPitch}
          onStabilityChange={setStability}
          onStyleExaggerationChange={setStyleExaggeration}
          onSelectTrack={handleSelectTrack}
          onMusicVolumeChange={handleMusicVolumeChange}
          onApplyTranslation={handleApplyTranslation}
          onPlayHistoryItem={handlePlayHistory}
          onDeleteHistoryItem={handleDeleteHistory}
          onClose={() => setRightPanelOpen(false)}
          onTabChange={(tab) => { setActiveTab(tab); setRightPanelOpen(true); }}
        />
      </div>

      {/* Bottom dock */}
      <div className="h-[76px] w-full shrink-0 relative bg-transparent z-10">
        <GenerationDock
          status={status}
          progress={progress}
          audioUrl={audioUrl}
          queueLength={0}
          onGenerate={handleGenerate}
          onPlay={handlePlay}
          onPause={handlePause}
          onStop={handleStop}
          onDownload={handleDownload}
          onOpenQueue={() => {}}
          disabled={!text.trim()}
          errorMessage={errorMessage}
        />
      </div>
    </motion.main>
  );
}
