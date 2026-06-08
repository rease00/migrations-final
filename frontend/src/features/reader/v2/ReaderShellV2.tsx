
/**
 * ReaderShellV2 — standalone reader with paragraph-level AI narration.
 *
 * Migrated from pre-migration `apps/frontend/src/features/reader/v2/`.
 * Uses the existing studio synthesis pipeline (`useStudioGenerate`) to
 * produce paragraph-by-paragraph audio, with a docked player that
 * persists state through `useReaderStore` so a MiniPlayer can resume
 * the track if the user navigates away.
 */

import { motion } from "motion/react";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { fadeIn } from "@/ui/motion";
import { FileText, Globe, BookOpen, Upload } from "lucide-react";
import { TextCanvas } from "./TextCanvas";
import { AudioPlayer } from "@/components/AudioPlayer";
import { audioBufferToWav } from "@/shared/audio/wav";
import { useReaderStore } from "./readerStore";
import { useStudioGenerate } from "../../studio/hooks/useStudioGenerate";
import { VOICES } from "@/constants";
import type { GenerationSettings } from "@/types";
import { AuroraBackground } from "@/shared/components/AuroraBackground";

const DEMO_TEXT = `Welcome to the VoiceFlow Reader.

This is a demonstration of paragraph-level AI narration. Each paragraph can be read aloud by any of our 30 premium Gemini voices.

Tap any paragraph to jump to it. The active paragraph is highlighted with an aurora ring so you always know where you are.

Use the controls below to adjust font size, playback speed, and volume. You can also skip forward or backward between paragraphs using the transport buttons.

Import your own books, articles, and scripts to listen on the go. Supported formats include plain text, Markdown, and EPUB files.`;

export function ReaderShellV2({ paid = false }: { paid?: boolean }) {
  const [content, setContent] = useState(DEMO_TEXT);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [fontSize, setFontSize] = useState(18);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [synthesizing, setSynthesizing] = useState(false);
  const [autoplayNonce, setAutoplayNonce] = useState(0);

  /* ── store writes so MiniPlayer can resume on nav away ─── */
  const storeSetAudioUrl = useReaderStore((s) => s.setAudioUrl);
  const storeSetSynthesizing = useReaderStore((s) => s.setSynthesizing);
  const storeSetTrack = useReaderStore((s) => s.setTrack);

  const { synthesize } = useStudioGenerate();

  const paragraphs = content
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  /* ── paragraph playback ────────────────────── */
  const handleParagraphClick = useCallback(
    async (index: number) => {
      setActiveIndex(index);
      const para = paragraphs[index];
      if (!para) return;

      setSynthesizing(true);
      storeSetSynthesizing(true);
      storeSetTrack({
        title: para.slice(0, 60) + (para.length > 60 ? "…" : ""),
        activeIndex: index,
        totalParagraphs: paragraphs.length,
      });
      const voice = VOICES[0];
      if (!voice) return;
      const settings: GenerationSettings = {
        voiceId: voice.id,
        speed: 1,
        pitch: 'Medium',
        language: voice.accent,
        engine: 'PRIME',
        helperProvider: 'GEMINI',
      };

      try {
        const controller = new AbortController();
        const result = await synthesize(para, settings, 'speech', controller.signal);
        let url: string | null = null;
        if (result instanceof Blob) {
          url = URL.createObjectURL(result);
        } else if (result instanceof ArrayBuffer) {
          url = URL.createObjectURL(new Blob([result], { type: "audio/mp3" }));
        } else if (typeof result === "object" && result !== null && "audioUrl" in result) {
          url = (result as { audioUrl: string }).audioUrl;
        } else if (result && typeof result === "object" && ('numberOfChannels' in result || (result as any).constructor?.name === 'AudioBuffer')) {
          const wavBlob = audioBufferToWav(result as any);
          url = URL.createObjectURL(wavBlob);
        }
        setAudioUrl(url);
        storeSetAudioUrl(url);
        setAutoplayNonce((prev) => prev + 1);
      } catch {
        /* ignore */
      } finally {
        setSynthesizing(false);
        storeSetSynthesizing(false);
      }
    },
    [paragraphs, synthesize, storeSetAudioUrl, storeSetSynthesizing, storeSetTrack],
  );

  /* ── skip forward/back ─────────────────────── */
  const handleSkipForward = useCallback(() => {
    const next = Math.min(activeIndex + 1, paragraphs.length - 1);
    handleParagraphClick(next);
  }, [activeIndex, paragraphs.length, handleParagraphClick]);

  const handleSkipBack = useCallback(() => {
    const prev = Math.max(activeIndex - 1, 0);
    handleParagraphClick(prev);
  }, [activeIndex, handleParagraphClick]);

  /* ── file import ───────────────────────────── */
  const fileInputRef = useRef<HTMLInputElement>(null);
  const handleFileImport = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setContent(reader.result);
          setActiveIndex(-1);
          setAudioUrl(null);
        }
      };
      reader.readAsText(file);
    },
    [],
  );

  const handleReset = useCallback(() => {
    setAudioUrl(null);
    storeSetAudioUrl(null);
  }, [storeSetAudioUrl]);

  return (
    <div className="relative min-h-[100dvh] overflow-hidden" style={{ background: 'var(--vf-bg, #05060a)' }}>
      <AuroraBackground className="opacity-30" />

      <motion.main
        {...fadeIn}
        className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[960px] flex-col gap-4 sm:gap-6 px-3 pb-28 pt-4 sm:px-4 sm:pb-32 sm:pt-6 md:px-8"
      >
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tight text-white/90">
              Reader <span className="ml-2 text-xs font-black tracking-[0.2em] text-[var(--vf-color-text-accent)] opacity-80">v2.0</span>
            </h1>
            <p className="text-xs font-bold uppercase tracking-wider text-white/30">
              Listen to anything you import — books, articles, scripts.
            </p>
          </div>
          {paid ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.epub"
                onChange={handleFileImport}
                className="hidden"
              />
              <Button
                variant="secondary"
                size="md"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl border-white/10 bg-white/5 font-black uppercase tracking-widest text-xs"
              >
                <Upload className="mr-1.5 h-3.5 w-3.5" />
                Import
              </Button>
            </>
          ) : (
            <Button variant="aurora" size="md" className="rounded-xl font-black uppercase tracking-widest text-xs">
              Upgrade
            </Button>
          )}
        </header>

        <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-0.5 shadow-2xl backdrop-blur-3xl transition-all sm:p-1">
          <TextCanvas
            content={content}
            activeIndex={activeIndex}
            fontSize={fontSize}
            onFontSizeChange={setFontSize}
            onParagraphClick={handleParagraphClick}
          />
        </div>

        {paid && (
          <div className="grid grid-cols-3 gap-3">
            {[
              { icon: FileText, label: 'File' },
              { icon: BookOpen, label: 'EPUB' },
              { icon: Globe, label: 'URL' },
            ].map(({ icon: Icon, label }) => (
              <button
                key={label}
                type="button"
                onClick={label === 'File' ? () => fileInputRef.current?.click() : undefined}
                className="group flex flex-col items-center gap-2 rounded-xl border border-white/5 bg-white/[0.03] p-4 text-center transition-all hover:scale-[1.02] hover:border-[var(--vf-color-text-accent)]/30 hover:bg-white/[0.06]"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/5 group-hover:bg-[var(--vf-color-text-accent)]/10 group-hover:text-[var(--vf-color-text-accent)] transition-colors">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="text-xs font-black uppercase tracking-widest text-white/40 group-hover:text-white/60">{label}</span>
              </button>
            ))}
          </div>
        )}

        {!paid && (
          <Card elevation={2} glow className="border-white/5 bg-white/[0.02] text-center">
            <h2 className="text-xl font-black uppercase tracking-tight text-white">Unlock Full Logic</h2>
            <p className="mt-1 text-xs font-bold uppercase tracking-wider text-white/30">
              EPUB, PDF, Web Pages and Markdown.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Button variant="aurora" size="md" className="rounded-xl font-black uppercase tracking-widest text-xs px-6">
                See Plans
              </Button>
              <Button variant="ghost" size="md" className="font-black uppercase tracking-widest text-xs text-white/40">
                Learn More
              </Button>
            </div>
          </Card>
        )}

        <div className="fixed inset-x-2 bottom-2 z-[var(--z-dock, 50)] mx-auto max-w-[960px] px-3 py-2 sm:inset-x-4 sm:bottom-4 sm:px-4 sm:py-3">
          <AudioPlayer
            audioUrl={audioUrl}
            isGenerating={synthesizing}
            autoplayNonce={autoplayNonce}
            onReset={handleReset}
            backendBaseUrl="/api/v2"
          />
        </div>
      </motion.main>
    </div>
  );
}
