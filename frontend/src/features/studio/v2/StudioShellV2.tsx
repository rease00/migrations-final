
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useNavigation } from "react-router";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "@/ui/Button";
import { fadeIn } from "@/ui/motion";
import { EditorPane } from "./EditorPane";
import { VoicePickerDrawer } from "./VoicePickerDrawer";
import { GenerationDock } from "./GenerationDock";
import { SettingsPanel } from "./SettingsPanel";
import { PresetsPanel, type VoicePreset } from "./PresetsPanel";
import { MixPanel } from "./MixPanel";
import { TranslatePanel } from "./TranslatePanel";
import { HistoryPanel, type HistoryItem } from "./HistoryPanel";
import { globalStreamPool } from '@/shared/audio/streamUrlPool';
import { TtsStorageNotice } from "../components/TtsStorageNotice";
import { useStudioGenerate } from "../hooks/useStudioGenerate";
import { useStudioStore } from "./studioStore";
import { saveStudioDraft } from "@services/studioDraftService";
import { audioBufferToWav } from "@services/geminiService";
import { VOICES } from "@/constants";
import type { StudioEditorMode, GenerationSettings, TtsEngineKey } from "@/types";
import { useWorkspaceViewport } from "@/shared/ui/useWorkspaceViewport";
import {
  Mic2,
  Mic,
  Bot,
  Sliders,
  Music,
  Globe,
  History,
  Sparkles,
  CloudLightning,
  CloudCheck,
  Coins,
  BarChart3,
  User,
  Settings as SettingsIcon,
  Menu,
  X,
  Loader2,
  ChevronDown,
  Zap
} from "lucide-react";

const DRAFT_KEY = "vf:studio-v2:draft";

type SidebarTab = "voices" | "presets" | "settings" | "mix" | "translate" | "history";

export function StudioShellV2() {
  const navigate = useNavigate();
  const navigation = useNavigation();
  const isRouteLoading = navigation.state === "loading";
  const { isPhone, isDesktop } = useWorkspaceViewport();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  /* ── script state ──────────────────────────── */
  const [text, setText] = useState("");
  const [editorMode, setEditorMode] = useState<StudioEditorMode>("raw");

  /* ── workspace settings states ─────────────── */
  const [engine, setEngine] = useState<TtsEngineKey>("PRIME");
  const [v2HeaderEngineDropdownOpen, setV2HeaderEngineDropdownOpen] = useState(false);
  const v2HeaderEngineDropdownRef = useRef<HTMLDivElement>(null);
  const [speed, setSpeed] = useState(1.0);
  const [pitch, setPitch] = useState<"Low" | "Medium" | "High">("Medium");
  const [stability, setStability] = useState(0.75);
  const [styleExaggeration, setStyleExaggeration] = useState(0.85);

  /* ── sidebar tabs state ────────────────────── */
  const [activeTab, setActiveTab] = useState<SidebarTab>("voices");
  const [rightPanelOpen, setRightPanelOpen] = useState(false);

  // Automatically collapse right panel on mobile viewports
  useEffect(() => {
    if (isPhone) {
      setRightPanelOpen(false);
    }
  }, [isPhone]);

  /* ── character presets states ───────────────── */
  const [presets, setPresets] = useState<VoicePreset[]>([
    { id: "hero", name: "Dramatic Narrator", voiceId: "v3", speed: 1.1, pitch: "Medium" },
    { id: "calm", name: "Calm Storyteller", voiceId: "v4", speed: 0.95, pitch: "Low" }
  ]);

  /* ── background mixing states ──────────────── */
  const [bgMusicId, setBgMusicId] = useState<string | null>(null);
  const [bgMusicVolume, setBgMusicVolume] = useState(25);

  /* ── history lists states ──────────────────── */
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

  // Clean up generation interval on unmount to prevent leaks
  useEffect(() => {
    return () => {
      if (progressIntervalRef.current !== null) {
        clearInterval(progressIntervalRef.current);
        progressIntervalRef.current = null;
      }
      abortRef.current?.abort();
    };
  }, []);

  const { synthesize } = useStudioGenerate();

  /* ── store writes (GenerationIndicator reads these) ── */
  const storeStartGeneration = useStudioStore((s) => s.startGeneration);
  const storeSetProgress = useStudioStore((s) => s.setProgress);
  const storeCompleteGeneration = useStudioStore((s) => s.completeGeneration);
  const storeFailGeneration = useStudioStore((s) => s.failGeneration);
  const storeCancelGeneration = useStudioStore((s) => s.cancelGeneration);
  const storeSetStatus = useStudioStore((s) => s.setStatus);

  /* ── draft persistence ─────────────────────── */
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (v2HeaderEngineDropdownRef.current && !v2HeaderEngineDropdownRef.current.contains(event.target as Node)) {
        setV2HeaderEngineDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) setText(saved);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, text);
    } catch { /* ignore */ }
  }, [text]);

  /* ── generate handler ──────────────────────── */
  const handleGenerate = useCallback(async () => {
    if (!text.trim() || status === "generating") return;

    setStatus("generating");
    setProgress(0);
    setAudioUrl(null);
    setErrorMessage(undefined);

    const controller = new AbortController();
    abortRef.current = controller;

    const voice = VOICES.find((v) => v.id === selectedVoiceId) ?? VOICES[0]!;
    storeStartGeneration({
      label: text.slice(0, 80) + (text.length > 80 ? "…" : ""),
      voiceName: voice?.name ?? selectedVoiceId,
    });

    // Simulated progress
    progressIntervalRef.current = setInterval(() => {
      setProgress((p) => {
        const next = Math.min(p + 8, 90);
        storeSetProgress(next);
        return next;
      });
    }, 600);

    const settings: GenerationSettings = {
      voiceId: voice!.id,
      speed,
      pitch,
      language: voice!.accent,
      engine,
      helperProvider: 'GEMINI',
    };

    try {
      const result = await synthesize(text, settings, 'speech', controller.signal);
      if (progressIntervalRef.current !== null) {
        clearInterval(progressIntervalRef.current);
        progressIntervalRef.current = null;
      }
      setProgress(100);

      let url: string | null = null;
      if (result instanceof Blob) {
        url = globalStreamPool.acquire(result, `studio-result:blob:${result.size}:${result.type}`);
      } else if (result instanceof ArrayBuffer) {
        url = globalStreamPool.acquire(new Blob([result], { type: "audio/mp3" }), `studio-result:buf:${result.byteLength}`);
      } else if (typeof result === "object" && result !== null && "audioUrl" in result) {
        url = (result as { audioUrl: string }).audioUrl;
      } else if (result && typeof result === "object" && ("sampleRate" in result || (typeof AudioBuffer !== "undefined" && (result as any) instanceof AudioBuffer))) {
        try {
          const wavBlob = await audioBufferToWav(result as AudioBuffer);
          url = globalStreamPool.acquire(wavBlob, `studio-wav:${wavBlob.size}`);
        } catch (wavErr) {
          console.error("Failed to convert AudioBuffer to WAV:", wavErr);
        }
      }
      setAudioUrl(url);
      storeCompleteGeneration(url);
      setStatus("idle");

      // Add to history panel
      if (url) {
        const newItem: HistoryItem = {
          id: String(Date.now()),
          text: text.slice(0, 50) + (text.length > 50 ? "…" : ""),
          voiceName: voice?.name ?? selectedVoiceId,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          duration: "0:24",
          audioUrl: url
        };
        setHistoryItems((prev) => [newItem, ...prev]);
      }
    } catch (err: unknown) {
      if (progressIntervalRef.current !== null) {
        clearInterval(progressIntervalRef.current);
        progressIntervalRef.current = null;
      }
      if ((err as Error).name === "AbortError") {
        setStatus("idle");
        storeCancelGeneration();
      } else {
        setStatus("error");
        const msg = (err as Error).message || "Generation failed";
        setErrorMessage(msg);
        storeFailGeneration(msg);
      }
    }
  }, [text, selectedVoiceId, status, synthesize, speed, pitch, engine,
      storeStartGeneration, storeSetProgress, storeCompleteGeneration,
      storeFailGeneration, storeCancelGeneration]);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    if (progressIntervalRef.current !== null) {
      clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }
    setStatus("idle");
    setProgress(0);
    storeCancelGeneration();
  }, [storeCancelGeneration]);

  const handlePlay = useCallback(() => {
    setStatus("playing");
    storeSetStatus("playing");
  }, [storeSetStatus]);

  const handlePause = useCallback(() => {
    setStatus("paused");
    storeSetStatus("paused");
  }, [storeSetStatus]);

  const handleDownload = useCallback(() => {
    if (!audioUrl) return;
    const a = document.createElement("a");
    a.href = audioUrl;
    a.download = "voiceflow-studio.mp3";
    a.click();
  }, [audioUrl]);

  const handlePreviewVoice = useCallback((voiceId: string) => {
    setPreviewingVoiceId(voiceId);
    setTimeout(() => setPreviewingVoiceId(null), 2000);
  }, []);

  const handleSaveDraft = useCallback(async () => {
    await saveStudioDraft(text, { voiceId: selectedVoiceId, editorMode });
    setDraftSaved(true);
    setTimeout(() => setDraftSaved(false), 2000);
  }, [text, selectedVoiceId, editorMode]);

  /* ── Presets actions ───────────────────────── */
  const handleCreatePreset = (newPreset: Omit<VoicePreset, "id">) => {
    const p: VoicePreset = {
      ...newPreset,
      id: String(Date.now())
    };
    setPresets((prev) => [...prev, p]);
  };

  const handleDeletePreset = (id: string) => {
    setPresets((prev) => prev.filter((p) => p.id !== id));
  };

  const handleApplyPreset = (preset: VoicePreset) => {
    setSelectedVoiceId(preset.voiceId);
    setSpeed(preset.speed);
    setPitch(preset.pitch);
    setActiveTab("settings");
  };

  /* ── Mixing actions ────────────────────────── */
  const handleSelectTrack = (trackId: string | null) => {
    setBgMusicId(trackId);
  };

  const handleMusicVolumeChange = (v: number) => {
    setBgMusicVolume(v);
  };

  /* ── Translation actions ────────────────────── */
  const handleApplyTranslation = (newText: string) => {
    setText(newText);
  };

  /* ── History Panel actions ─────────────────── */
  const handlePlayHistoryItem = (item: HistoryItem) => {
    setAudioUrl(item.audioUrl);
    setStatus("playing");
  };

  const handleDeleteHistoryItem = (id: string) => {
    setHistoryItems((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <motion.main
      {...fadeIn}
      className="fixed inset-0 h-[100dvh] w-full bg-[color:var(--vf-color-bg-deep)] text-white flex flex-col overflow-hidden"
      // DE-003: hex → token (was #030a15)
      data-studio-v2="true"
      aria-busy={isRouteLoading}
    >
      {/* Mobile Left Navigation Drawer overlay */}
      <AnimatePresence>
        {isPhone && isMobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/60 z-50"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", bounce: 0, duration: 0.35 }}
              className="fixed top-0 left-0 h-full w-64 bg-[color:var(--vf-surface)] border-r border-[color:var(--vf-border)]/40 z-50 flex flex-col p-5 text-white shadow-2xl"
            >
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-[color:var(--vf-accent-primary)] animate-pulse" />
                  <span className="font-bold text-sm tracking-wider bg-gradient-to-r from-[color:var(--vf-accent-primary)] to-[color:var(--vf-accent-secondary)] bg-clip-text text-transparent">V-Flow AI</span>
                </div>
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-1 rounded-lg hover:bg-white/5 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition"
                >
                  <X size={18} />
                </button>
              </div>

              <nav className="flex flex-col gap-2 flex-1">
                {([
                  { id: "ws-studio", icon: Mic, label: "Studio Dashboard", route: "/app" },
                  { id: "ws-voices", icon: Mic2, label: "Voice Library", route: "/app/voices" },
                  { id: "ws-runs", icon: BarChart3, label: "Runs & Analytics", route: "/app/runs" },
                  { id: "ws-billing", icon: Coins, label: "Billing & Credits", route: "/app/billing" },
                ] as const).map((item) => {
                  const isCurrent = item.id === "ws-studio";
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        if (!isCurrent) navigate(item.route);
                      }}
                      className={`flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-semibold transition-all ${
                        isCurrent
                          ? "bg-gradient-to-r from-[color:var(--vf-accent-primary)]/20 to-[color:var(--vf-accent-secondary)]/10 text-[color:var(--vf-accent-primary)] border border-[color:var(--vf-accent-primary)]/25 shadow-md"
                          : "text-[color:var(--vf-text-muted)] hover:bg-white/5 hover:text-[color:var(--vf-text)]"
                      }`}
                    >
                      <item.icon className="h-5 w-5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="border-t border-[color:var(--vf-border)]/40 pt-4 flex flex-col gap-2 mt-auto">
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    navigate("/app/billing");
                  }}
                  className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-[color:var(--vf-text-muted)] hover:bg-white/5 transition-all"
                >
                  <User className="h-5 w-5" />
                  <span>Account Profile</span>
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* 1. Slim Header (52px) */}
      <header className="h-[52px] w-full shrink-0 flex items-center justify-between px-3 md:px-6 border-b border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)]/70 z-10">
        <div className="flex items-center gap-2 md:gap-3">
          {isPhone ? (
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-1.5 rounded-lg hover:bg-white/5 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition"
              title="Open Navigation"
            >
              <Menu size={20} />
            </button>
          ) : (
            <div className="h-7 w-7 rounded-lg bg-gradient-to-tr from-[var(--aurora-1)] to-[var(--aurora-3)] flex items-center justify-center shadow">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
          )}
          <div>
            <h1 className="text-xs md:text-sm font-semibold tracking-wide flex items-center gap-1.5">
              {isPhone ? "V-Flow AI" : "Studio Workspace"}
              <span className="text-xs bg-white/5 text-[var(--vf-color-text-muted)] px-1.5 py-0.5 rounded font-medium">
                V2
              </span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 md:gap-4">
          {/* Desktop Voice Synthesis Engine Switcher */}
          {!isPhone && (
            <div className="relative" ref={v2HeaderEngineDropdownRef}>
              <button
                onClick={() => setV2HeaderEngineDropdownOpen(!v2HeaderEngineDropdownOpen)}
                className="flex items-center gap-2 h-8.5 px-3 rounded-xl bg-[color:var(--vf-surface-soft)]/60 hover:bg-[color:var(--vf-surface-soft)]/80 border border-[color:var(--vf-border)]/40 hover:border-[var(--aurora-2)]/30 text-xs font-semibold transition-all cursor-pointer select-none text-white animate-fade-in"
                title="Change Voice Synthesis Engine"
              >
                {engine === "PRIME" || engine === "PRIME_V2" ? (
                  <Sparkles className="h-3.5 w-3.5 text-[color:var(--vf-accent-primary)] animate-pulse" />
                ) : (
                  <Zap className="h-3.5 w-3.5 text-amber-400" />
                )}
                <span>
                  {engine === "PRIME" ? "Prime v2 (HQ)" : engine === "PRIME_V2" ? "Prime v2 (Enhanced)" : "Vector (Fast)"}
                </span>
                <ChevronDown className={`h-3 w-3 text-[color:var(--vf-text-muted)] transition-transform duration-200 ${v2HeaderEngineDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              <AnimatePresence>
                {v2HeaderEngineDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-1.5 w-64 bg-[color:var(--vf-surface)] border border-[color:var(--vf-border)]/40 rounded-xl p-1 shadow-2xl z-50 overflow-hidden"
                  >
                    {([
                      {
                        id: "PRIME",
                        label: "V-Flow AI Prime v2",
                        desc: "HQ neural voice generation",
                        badge: "HQ",
                        icon: Sparkles,
                        color: "text-[color:var(--vf-accent-primary)]",
                      },
                      {
                        id: "PRIME_V2",
                        label: "V-Flow AI Prime v2 Enhanced",
                        desc: "Enhanced neural voice quality",
                        badge: "HD",
                        icon: Sparkles,
                        color: "text-[color:var(--vf-accent-primary)]",
                      },
                      {
                        id: "VECTOR",
                        label: "V-Flow AI Vector",
                        desc: "Ultra fast generation speed",
                        badge: "Fast",
                        icon: Zap,
                        color: "text-amber-400",
                      },
                    ] as const).map((opt) => {
                      const isSelected = engine === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (isSelected) return;
                            setEngine(opt.id);
                            setV2HeaderEngineDropdownOpen(false);
                          }}
                          className={`w-full flex items-start gap-3 p-2.5 rounded-lg text-left transition-all ${
                            isSelected
                              ? "bg-gradient-to-r from-cyan-500/10 to-indigo-500/10 border border-[color:var(--vf-border)]/40"
                              : "hover:bg-white/5 border border-transparent"
                          } cursor-pointer`}
                        >
                          <opt.icon className={`h-4 w-4 mt-0.5 shrink-0 ${opt.color}`} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[color:var(--vf-text)]">{opt.label}</span>
                              <span className={`text-xs font-extrabold px-1.5 py-0.5 rounded ${
                                opt.id === "PRIME" || opt.id === "PRIME_V2" ? "bg-[color:var(--vf-accent-primary)]/15 text-[color:var(--vf-accent-primary)]" : "bg-[color:var(--vf-accent-tertiary)]/15 text-[color:var(--vf-accent-tertiary)]"
                              }`}>
                                {opt.badge}
                              </span>
                            </div>
                            <span className="block text-xs text-[color:var(--vf-text-muted)] leading-normal mt-0.5">{opt.desc}</span>
                          </div>
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {isPhone ? (
            <button
              onClick={handleSaveDraft}
              className="p-1.5 rounded-lg hover:bg-white/5 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition-all flex items-center justify-center"
              title={draftSaved ? "Saved" : "Saving draft..."}
            >
              {status === "generating" ? (
                <Loader2 className="h-4 w-4 text-[color:var(--vf-accent-primary)] animate-spin" />
              ) : draftSaved ? (
                <CloudCheck className="h-4.5 w-4.5 text-emerald-400" />
              ) : (
                <CloudLightning className="h-4.5 w-4.5 text-amber-400 animate-pulse" />
              )}
            </button>
          ) : (
            <>
              <div className="flex items-center gap-1.5 text-xs text-[var(--vf-color-text-muted)] bg-[color:var(--vf-surface-soft)]/40 px-2.5 py-1 rounded-lg">
                {draftSaved ? (
                  <>
                    <CloudCheck className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Cloud Sync Active</span>
                  </>
                ) : (
                  <>
                    <CloudLightning className="h-3.5 w-3.5 text-amber-400" />
                    <span>Saving Draft…</span>
                  </>
                )}
              </div>
              <Button variant="secondary" size="sm" className="h-8.5 text-xs" onClick={handleSaveDraft}>
                {draftSaved ? "Saved ✓" : "Save draft"}
              </Button>
            </>
          )}
        </div>
      </header>

      {/* ═══ Storage Notice Banner (7-day compliance) ═══ */}
      <TtsStorageNotice variant="banner" className="mx-3 mt-2 mb-0 shrink-0" />

      {/* 2. Workspace Body Container */}
      <div className="flex-1 flex flex-row w-full h-[calc(100dvh-52px-76px)] overflow-hidden relative">

        {/* ═══ LEFT RAIL: V1 Workspace Navigation (64px) ═══ */}
        <aside className="hidden md:flex w-16 shrink-0 h-full bg-[color:var(--vf-surface)] border-r border-[color:var(--vf-border)]/40 flex flex-col items-center pt-4 pb-3 z-10">
          {/* Top: workspace navigation tabs */}
          <div className="flex flex-col items-center gap-3 flex-1">
            {([
              { id: "ws-studio", icon: Mic, label: "Studio", route: "/app" },
              { id: "ws-voices", icon: Mic2, label: "Voices", route: "/app/voices" },
              { id: "ws-billing", icon: Coins, label: "Billing", route: "/app/billing" },
              { id: "ws-runs", icon: BarChart3, label: "Runs", route: "/app/runs" },
            ] as const).map((item) => {
              const isCurrent = item.id === "ws-studio";
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (!isCurrent) navigate(item.route);
                  }}
                  className={`relative flex flex-col items-center justify-center h-12 w-12 rounded-xl transition-all ${
                    isCurrent
                      ? "bg-gradient-to-b from-[var(--aurora-1)]/20 to-[var(--aurora-3)]/10 text-[var(--aurora-2)] border border-[var(--aurora-2)]/25 shadow-[0_0_12px_rgba(56,232,208,0.08)]"
                      : "text-[var(--vf-color-text-muted)] hover:bg-white/5 hover:text-[color:var(--vf-text)]"
                  }`}
                  title={item.label}
                >
                  <item.icon className="h-5 w-5" />
                  <span className="vf-rail-label">{item.label}</span>
                  {isCurrent && (
                    <motion.div
                      layoutId="wsRailActive"
                      className="absolute left-0 w-0.5 h-6 bg-[var(--aurora-2)] rounded-r"
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Bottom: user avatar + settings */}
          <div className="flex flex-col items-center gap-2 mt-auto">
            <button
              type="button"
              onClick={() => navigate("/app/billing")}
              className="flex flex-col items-center justify-center h-10 w-10 rounded-xl text-[var(--vf-color-text-muted)] hover:bg-white/5 hover:text-[color:var(--vf-text)] transition-all"
              title="Account"
            >
              <User className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("settings");
                setRightPanelOpen(true);
              }}
              className="flex flex-col items-center justify-center h-10 w-10 rounded-xl text-[var(--vf-color-text-muted)] hover:bg-white/5 hover:text-[color:var(--vf-text)] transition-all"
              title="Settings"
            >
              <SettingsIcon className="h-4.5 w-4.5" />
            </button>
          </div>
        </aside>

        {/* ═══ CENTER: Editor Canvas (1fr) ═══ */}
        <section className="flex-1 h-full p-3 md:p-6 overflow-y-auto flex flex-col gap-3 md:gap-6 z-0">
          <EditorPane
            text={text}
            onChange={setText}
            editorMode={editorMode}
            onEditorModeChange={setEditorMode}
          />

          {isPhone && (
            <div className="w-full flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-none shrink-0 border-t border-b border-[color:var(--vf-border)]/40 py-2.5 bg-[color:var(--vf-surface)] px-1">
              {([
                { id: "voices", icon: Mic2, label: "Voices" },
                { id: "presets", icon: Bot, label: "Presets" },
                { id: "settings", icon: Sliders, label: "Settings" },
                { id: "mix", icon: Music, label: "Mixing" },
                { id: "translate", icon: Globe, label: "Translate" },
                { id: "history", icon: History, label: "History" },
              ] as const).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      if (activeTab === tab.id && rightPanelOpen) {
                        setRightPanelOpen(false);
                      } else {
                        setActiveTab(tab.id);
                        setRightPanelOpen(true);
                      }
                    }}
                    className={`vf-rail-tab flex items-center gap-1.5 px-3 whitespace-nowrap transition-all border ${
                      isActive && rightPanelOpen
                        ? "bg-[color:var(--vf-accent-primary)]/15 text-[color:var(--vf-accent-primary)] border-[color:var(--vf-accent-primary)]/25 shadow-[0_0_8px_var(--vf-accent-primary-glow)]"
                        : "text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] bg-white/5 border-transparent hover:bg-white/10"
                    }`}
                  >
                    <tab.icon className="h-3.5 w-3.5" />
                    <span className="vf-rail-label">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* ═══ RIGHT RAIL: V2 Studio Control Tabs (48px) + Collapsible Panel ═══ */}
        <div className="shrink-0 h-full flex flex-row z-10">
          {/* Desktop Right Sidebar Panel (Inline next to tab rail) */}
          {!isPhone && (
            <AnimatePresence>
              {rightPanelOpen && (
                <motion.div
                  key={`studio-v2-desktop-panel-${activeTab}`}
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 340, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.3 }}
                  className="h-full border-l border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] flex flex-col overflow-hidden"
                >
                  {/* Header */}
                  <div className="flex items-center justify-between px-5 pt-4 pb-2.5 shrink-0 border-b border-[color:var(--vf-border)]/40">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-2 rounded-full bg-[color:var(--vf-accent-primary)] animate-pulse" />
                      <span className="text-xs font-bold uppercase tracking-wider text-[color:var(--vf-text-muted)]">
                        {activeTab === "voices" ? "VOICES PANEL" : `${activeTab.toUpperCase()} PANEL`}
                      </span>
                    </div>
                    <button
                      onClick={() => setRightPanelOpen(false)}
                      className="p-1 rounded-lg hover:bg-white/5 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  {/* Drawer Panel content */}
                  <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 pb-12 studio-scrollbar">
                    {activeTab === "voices" && (
                      <VoicePickerDrawer
                        selectedVoiceId={selectedVoiceId}
                        onSelectVoice={setSelectedVoiceId}
                        previewingVoiceId={previewingVoiceId}
                        onPreviewVoice={handlePreviewVoice}
                      />
                    )}
                    {activeTab === "presets" && (
                      <PresetsPanel
                        presets={presets}
                        onCreatePreset={handleCreatePreset}
                        onDeletePreset={handleDeletePreset}
                        onApplyPreset={(preset) => {
                          handleApplyPreset(preset);
                        }}
                      />
                    )}
                    {activeTab === "settings" && (
                      <SettingsPanel
                        engine={engine}
                        onEngineChange={setEngine}
                        speed={speed}
                        onSpeedChange={setSpeed}
                        pitch={pitch}
                        onPitchChange={setPitch}
                        stability={stability}
                        onStabilityChange={setStability}
                        styleExaggeration={styleExaggeration}
                        onStyleExaggerationChange={setStyleExaggeration}
                      />
                    )}
                    {activeTab === "mix" && (
                      <MixPanel
                        selectedTrackId={bgMusicId}
                        onSelectTrack={handleSelectTrack}
                        volume={bgMusicVolume}
                        onVolumeChange={handleMusicVolumeChange}
                      />
                    )}
                    {activeTab === "translate" && (
                      <TranslatePanel
                        currentText={text}
                        onApplyTranslation={(newText) => {
                          handleApplyTranslation(newText);
                        }}
                      />
                    )}
                    {activeTab === "history" && (
                      <HistoryPanel
                        items={historyItems}
                        onPlayItem={handlePlayHistoryItem}
                        onDeleteItem={handleDeleteHistoryItem}
                      />
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          )}

          {/* Right Tab Rail */}
          <aside className="hidden md:flex w-14 shrink-0 h-full bg-[color:var(--vf-surface)] border-l border-[color:var(--vf-border)]/40 flex flex-col items-center py-4 gap-3">
            {([
              { id: "voices", icon: Mic2, label: "Voices" },
              { id: "presets", icon: Bot, label: "Presets" },
              { id: "settings", icon: Sliders, label: "Settings" },
              { id: "mix", icon: Music, label: "Mixing" },
              { id: "translate", icon: Globe, label: "Translate" },
              { id: "history", icon: History, label: "History" },
            ] as const).map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (activeTab === tab.id && rightPanelOpen) {
                      setRightPanelOpen(false);
                    } else {
                      setActiveTab(tab.id);
                      setRightPanelOpen(true);
                    }
                  }}
                  className={`relative flex flex-col items-center justify-center h-12 w-12 rounded-xl transition-all vf-rail-tab ${
                    isActive && rightPanelOpen
                      ? "bg-[color:var(--vf-accent-primary)]/15 text-[color:var(--vf-accent-primary)] border border-[color:var(--vf-accent-primary)]/20"
                      : "text-[var(--vf-color-text-muted)] hover:bg-white/5 hover:text-[color:var(--vf-text)]"
                  }`}
                  title={tab.label}
                >
                  <tab.icon className="h-4.5 w-4.5" />
                  <span className="vf-rail-label">{tab.label}</span>
                  {isActive && rightPanelOpen && (
                    <motion.div
                      layoutId="activeRailBorder"
                      className="absolute right-0 w-0.5 h-5 bg-[color:var(--vf-accent-primary)] rounded-l"
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    />
                  )}
                </button>
              );
            })}
          </aside>

          {/* Mobile Popup (Portaled) */}
          {isPhone && typeof window !== "undefined" && createPortal(
            <AnimatePresence>
              {rightPanelOpen && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center pointer-events-none p-3">
                  {/* Backdrop */}
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setRightPanelOpen(false)}
                    className="fixed inset-0 bg-black/40 z-30 pointer-events-auto cursor-pointer"
                  />
                  {/* Centered card popup */}
                  <motion.div
                    key={`studio-v2-popup-${activeTab}`}
                    initial={{ opacity: 0, scale: 0.96, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 12 }}
                    transition={{ type: "spring", damping: 26, stiffness: 240 }}
                    className="relative w-full max-w-[300px] sm:max-w-[320px] md:max-w-[340px] lg:max-w-[360px] h-auto max-h-[82dvh] rounded-2xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)]/95 shadow-[0_24px_64px_rgba(0,0,0,0.55)] z-40 flex flex-col overflow-hidden text-[color:var(--vf-text)] pointer-events-auto"
                  >
                    {/* Header */}
                    <div className="flex items-center justify-between px-3 pt-2.5 pb-2 shrink-0 border-b border-[color:var(--vf-border)]/40 relative">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-2 rounded-full bg-[color:var(--vf-accent-primary)] animate-pulse" />
                        <span className="text-xs font-bold uppercase tracking-wider text-[color:var(--vf-text-muted)]">
                          {activeTab === "voices" ? "VOICES PANEL" : `${activeTab.toUpperCase()} PANEL`}
                        </span>
                      </div>
                      <button
                        id="close-right-panel"
                        onClick={() => setRightPanelOpen(false)}
                        className="p-1 rounded-lg hover:bg-white/5 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)]"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    {/* Drawer Panel content */}
                    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 pb-6 studio-scrollbar">
                      {activeTab === "voices" && (
                        <VoicePickerDrawer
                          selectedVoiceId={selectedVoiceId}
                          onSelectVoice={setSelectedVoiceId}
                          previewingVoiceId={previewingVoiceId}
                          onPreviewVoice={handlePreviewVoice}
                        />
                      )}
                      {activeTab === "presets" && (
                        <PresetsPanel
                          presets={presets}
                          onCreatePreset={handleCreatePreset}
                          onDeletePreset={handleDeletePreset}
                          onApplyPreset={(preset) => {
                            handleApplyPreset(preset);
                            setRightPanelOpen(false);
                          }}
                        />
                      )}
                      {activeTab === "settings" && (
                        <SettingsPanel
                          engine={engine}
                          onEngineChange={setEngine}
                          speed={speed}
                          onSpeedChange={setSpeed}
                          pitch={pitch}
                          onPitchChange={setPitch}
                          stability={stability}
                          onStabilityChange={setStability}
                          styleExaggeration={styleExaggeration}
                          onStyleExaggerationChange={setStyleExaggeration}
                        />
                      )}
                      {activeTab === "mix" && (
                        <MixPanel
                          selectedTrackId={bgMusicId}
                          onSelectTrack={handleSelectTrack}
                          volume={bgMusicVolume}
                          onVolumeChange={handleMusicVolumeChange}
                        />
                      )}
                      {activeTab === "translate" && (
                        <TranslatePanel
                          currentText={text}
                          onApplyTranslation={(newText) => {
                            handleApplyTranslation(newText);
                            setRightPanelOpen(false);
                          }}
                        />
                      )}
                      {activeTab === "history" && (
                        <HistoryPanel
                          items={historyItems}
                          onPlayItem={handlePlayHistoryItem}
                          onDeleteItem={handleDeleteHistoryItem}
                        />
                      )}
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>,
            document.body
          )}
        </div>
      </div>

      {/* 3. Bottom snapped control dock (76px heightSnapped) */}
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

