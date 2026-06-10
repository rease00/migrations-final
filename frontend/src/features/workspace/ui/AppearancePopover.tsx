import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import {
  X,
  Sun,
  Monitor,
  Moon,
  Type,
  ZapOff,
  Zap as ZapOn,
  Waves,
  Wind,
} from "lucide-react";
import {
  UI_BRAND_THEME_CONFIGS,
  UI_BRAND_THEME_ORDER,
  type UiBrandThemeId,
} from "@/shared/theme/brandThemes";
import type { UiTheme, UiMotionLevel } from "@/app/workspace/studioTypes";
import { useWorkspaceViewport } from "@/shared/ui/useWorkspaceViewport";

interface AppearancePopoverProps {
  open: boolean;
  onClose: () => void;
  rightPanelOpen?: boolean;
  isDarkUi: boolean;
  uiTheme: UiTheme;
  setUiTheme: (theme: UiTheme | ((prev: UiTheme) => UiTheme)) => void;
  uiBrandTheme: UiBrandThemeId;
  setUiBrandTheme: (theme: UiBrandThemeId) => void;
  uiMotionLevel: UiMotionLevel;
  setUiMotionLevel: (
    level: UiMotionLevel | ((prev: UiMotionLevel) => UiMotionLevel),
  ) => void;
  uiStaticMode: boolean;
  setUiStaticMode: (staticMode: boolean | ((prev: boolean) => boolean)) => void;
  uiFontScale: number;
  setUiFontScale: (scale: number) => void;
  resolvedTheme: string;
  showToast: (msg: string, type?: "success" | "error" | "info") => void;
}

const themeIcons = {
  dark: Moon,
  light: Sun,
  system: Monitor,
} as const;

const brandColors: Record<UiBrandThemeId, string[]> = {
  vflow: ["#47d6ca", "#4f7cff", "#f3b86b"],
  neon: ["#22d3ee", "#8b5cf6", "#ec4899"],
  aurora: ["#38e8d0", "#4f7cff", "#ffb76b"],
  sunset: ["#fb7185", "#fb923c", "#a78bfa"],
  emerald: ["#34d399", "#10b981", "#22d3ee"],
  midnight: ["#cbd5e1", "#334155", "#0f172a"],
};

function AppearancePanel({
  uiTheme,
  setUiTheme,
  uiBrandTheme,
  setUiBrandTheme,
  uiMotionLevel,
  setUiMotionLevel,
  uiStaticMode,
  setUiStaticMode,
  uiFontScale,
  setUiFontScale,
  showToast,
}: AppearancePopoverProps) {
  return (
    <div className="p-3 space-y-4">
      {/* Interface Theme */}
      <div>
        <div className="mb-2 text-xs font-bold uppercase tracking-widest text-[color:var(--vf-text-muted)]">
          Interface Mode
        </div>
        <div className="flex bg-black/10 dark:bg-white/5 p-0.5 rounded-lg gap-0.5">
          {(["dark", "system", "light"] as const).map((mode) => {
            const active = uiTheme === mode;
            const Icon = themeIcons[mode];
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setUiTheme(mode)}
                className={`flex-1 flex items-center justify-center gap-1 py-1.5 text-xs font-bold rounded-md capitalize transition-all cursor-pointer border ${
                  active
                    ? "bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border-[color:var(--vf-accent-primary)]/30 shadow-sm"
                    : "text-[color:var(--vf-text-muted)] border-transparent hover:bg-[color:var(--vf-surface-soft)] hover:text-[color:var(--vf-text)]"
                }`}
              >
                <Icon size={12} />
                {mode}
              </button>
            );
          })}
        </div>
      </div>

      {/* Color Palette (6 items in grid) */}
      <div>
        <div className="mb-2 text-xs font-bold uppercase tracking-widest text-[color:var(--vf-text-muted)]">
          Brand Style
        </div>
        <div className="grid grid-cols-3 gap-2">
          {UI_BRAND_THEME_ORDER.map((brandId) => {
            const theme = UI_BRAND_THEME_CONFIGS[brandId];
            const active = uiBrandTheme === brandId;
            const colors = brandColors[brandId] || ["#3b82f6"];
            return (
              <button
                key={brandId}
                type="button"
                onClick={() => {
                  setUiBrandTheme(brandId);
                  showToast(`Applied ${theme.label}`, "success");
                }}
                className={`flex items-center gap-2 p-1.5 rounded-lg border transition-all cursor-pointer group ${
                  active
                    ? "bg-[color:var(--vf-accent-primary-soft)] border-[color:var(--vf-accent-primary)]/30"
                    : "bg-black/5 dark:bg-white/5 border-transparent hover:border-white/10"
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full shrink-0 transition-transform flex items-center justify-center ${active ? "scale-110 shadow-[0_0_8px_var(--vf-accent-primary-glow)]" : "group-hover:scale-105"}`}
                  style={{
                    background: `linear-gradient(135deg, ${colors[0]}, ${colors[1]}, ${colors[2]})`,
                  }}
                >
                  {active && <div className="w-1 h-1 rounded-full bg-white" />}
                </div>
                <span
                  className={`text-xs font-bold truncate ${active ? "text-[color:var(--vf-accent-primary)]" : "text-[color:var(--vf-text-muted)]"}`}
                >
                  {theme.label.split(" ")[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Motion Level */}
      <div>
        <div className="mb-2 text-xs font-bold uppercase tracking-widest text-[color:var(--vf-text-muted)]">
          Motion Level
        </div>
        <div className="flex bg-black/10 dark:bg-white/5 p-0.5 rounded-lg gap-0.5">
          {[
            {
              id: "off" as const,
              label: "Off",
              icon: Wind,
              desc: "No animations",
            },
            {
              id: "balanced" as const,
              label: "Balanced",
              icon: Waves,
              desc: "Short transitions",
            },
            {
              id: "rich" as const,
              label: "Rich",
              icon: ZapOn,
              desc: "Full animations",
            },
          ].map(({ id, label, icon: Icon, desc }) => {
            const active = uiMotionLevel === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setUiMotionLevel(id);
                  showToast(`Motion: ${label}`, "success");
                }}
                className={`flex-1 flex flex-col items-center gap-0.5 py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer border ${
                  active
                    ? "bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border-[color:var(--vf-accent-primary)]/30 shadow-sm"
                    : "text-[color:var(--vf-text-muted)] border-transparent hover:bg-[color:var(--vf-surface-soft)] hover:text-[color:var(--vf-text)]"
                }`}
                title={desc}
              >
                <Icon size={12} />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Effects & Optimization */}
      <div className="pt-1 border-t border-[color:var(--vf-border)]/20">
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-xs font-bold text-[color:var(--vf-text)] flex items-center gap-1.5">
              {uiStaticMode ? (
                <ZapOff size={11} className="text-amber-500" />
              ) : (
                <ZapOn size={11} className="text-cyan-400" />
              )}
              Performance Mode
            </span>
            <span className="text-xs text-[color:var(--vf-text-muted)]">
              {uiStaticMode ? "Static (Lowest GPU)" : "Live (GPU Intensive)"}
            </span>
          </div>
          <button
            onClick={() => {
              setUiStaticMode(!uiStaticMode);
              showToast(
                uiStaticMode ? "Full effects enabled" : "Static mode enabled",
                "success",
              );
            }}
            className={`px-2 py-1 rounded-md text-xs font-black uppercase tracking-tighter transition-all cursor-pointer border ${
              uiStaticMode
                ? "bg-amber-500/10 text-amber-500 border-amber-500/30"
                : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
            }`}
          >
            {uiStaticMode ? "OFF" : "LIVE"}
          </button>
        </div>
      </div>

      {/* UI Scale */}
      <div className="pt-3 border-t border-[color:var(--vf-border)]/20">
        <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-widest text-[color:var(--vf-text-muted)]">
          <span className="flex items-center gap-1.5">
            <Type size={11} /> Viewport Scale
          </span>
          <span className="text-[color:var(--vf-accent-primary)] font-black">
            {Math.round(uiFontScale * 100)}%
          </span>
        </div>
        <div className="grid grid-cols-5 gap-0.5 bg-black/10 dark:bg-white/5 p-0.5 rounded-lg">
          {([0.8, 0.9, 1.0, 1.1, 1.2] as const).map((scale) => {
            const active = Math.abs(uiFontScale - scale) < 0.05;
            return (
              <button
                key={scale}
                type="button"
                onClick={() => setUiFontScale(scale)}
                className={`py-1 text-xs font-bold rounded transition-all cursor-pointer border ${
                  active
                    ? "bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border-[color:var(--vf-accent-primary)]/30"
                    : "text-[color:var(--vf-text-muted)] border-transparent hover:text-[color:var(--vf-text)]"
                }`}
              >
                {Math.round(scale * 100)}%
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export const AppearancePopover: React.FC<AppearancePopoverProps> = (props) => {
  const { open, onClose, rightPanelOpen } = props;
  const { isPhone } = useWorkspaceViewport();
  const panelRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const rightOffset = rightPanelOpen ? "calc(340px + 1.25rem)" : "1.25rem";

  useEffect(() => {
    if (!open || !isPhone) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, isPhone]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.05 : 0.15 }}
            className="fixed inset-0 z-[100] bg-black/30 backdrop-blur-[0.5px]"
            onClick={onClose}
          />

          <motion.div
            ref={panelRef}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -4, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -4, scale: 0.98 }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0.1 }
                : { type: "spring", stiffness: 500, damping: 35 }
            }
            style={{ right: rightOffset }}
            className="fixed top-[58px] z-[101] w-[260px] max-h-[calc(100dvh-80px)] overflow-y-auto rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)]/95 backdrop-blur-md shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-3 pt-2.5 pb-1 border-b border-[color:var(--vf-border)]/10">
              <span className="text-xs font-black uppercase tracking-[0.15em] text-[color:var(--vf-text-muted)] opacity-80">
                Settings / UI
              </span>
              <button
                onClick={onClose}
                aria-label="Close appearance settings"
                className="p-1 rounded-md hover:bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
            <AppearancePanel {...props} />
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
};
