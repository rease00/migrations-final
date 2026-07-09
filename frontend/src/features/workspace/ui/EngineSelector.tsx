import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { Sparkles, Zap, Loader2, ChevronDown } from "lucide-react";
import type { GenerationSettings, ActiveTtsEngineKey } from "@/types";

interface EngineSelectorProps {
  isPhone: boolean;
  engineSwitchInProgress: boolean | string;
  settings: GenerationSettings;
  activateTtsEngine: (engine: ActiveTtsEngineKey) => Promise<void>;
  v2HeaderEngineDropdownOpen: boolean;
  setV2HeaderEngineDropdownOpen: (open: boolean) => void;
  v2HeaderEngineDropdownRef: React.RefObject<HTMLDivElement | null>;
}

const ENGINE_OPTIONS = [
  {
    id: "PRIME",
    label: "V-Flow AI Prime v2",
    desc: "HQ neural voice generation",
    badge: "HQ",
    Icon: Sparkles,
    color: "text-[color:var(--vf-accent-primary)]",
  },
  {
    id: "NOVA",
    label: "V-Flow AI Prime v2 Enhanced",
    desc: "Enhanced neural voice quality",
    badge: "HD",
    Icon: Sparkles,
    color: "text-[color:var(--vf-accent-primary)]",
  },
  {
    id: "VECTOR",
    label: "V-Flow AI Vector",
    desc: "Ultra fast generation speed",
    badge: "Fast",
    Icon: Zap,
    color: "text-[color:var(--vf-accent-tertiary)]",
  },
] as const;

export const EngineSelector: React.FC<EngineSelectorProps> = ({
  isPhone,
  engineSwitchInProgress,
  settings,
  activateTtsEngine,
  v2HeaderEngineDropdownOpen,
  setV2HeaderEngineDropdownOpen,
  v2HeaderEngineDropdownRef,
}) => {
  return (
    <div className="relative" ref={v2HeaderEngineDropdownRef}>
      {isPhone ? (
        <button
          onClick={() => setV2HeaderEngineDropdownOpen(!v2HeaderEngineDropdownOpen)}
          className={`flex items-center justify-center w-8 h-8 rounded-xl bg-[color:var(--vf-surface-soft)]/60 hover:bg-[color:var(--vf-surface-soft)]/80 border transition-all cursor-pointer select-none text-[color:var(--vf-text)] animate-fade-in ${
            settings.engine === "PRIME" || settings.engine === "NOVA"
              ? "border-[color:var(--vf-accent-primary)]/30 shadow-[0_0_10px_var(--vf-accent-primary-glow)]"
              : "border-[color:var(--vf-accent-tertiary)]/30 shadow-[0_0_10px_var(--vf-accent-tertiary-glow)]"
          }`}
          title={`Change Voice Engine (Current: ${settings.engine === "PRIME" || settings.engine === "NOVA" ? "Prime v2" : "Vector"})`}
          aria-label={`Change Voice Engine (Current: ${settings.engine === "PRIME" ? "Prime v2" : "Vector"})`}
        >
          {engineSwitchInProgress ? (
            <Loader2 className="h-4 w-4 text-[color:var(--vf-accent-primary)] animate-spin" aria-hidden="true" />
          ) : settings.engine === "PRIME" || settings.engine === "NOVA" ? (
            <Sparkles className="h-4 w-4 text-[color:var(--vf-accent-primary)] animate-pulse" aria-hidden="true" />
          ) : (
            <Zap className="h-4 w-4 text-[color:var(--vf-accent-tertiary)]" aria-hidden="true" />
          )}
        </button>
      ) : (
        <button
          onClick={() => setV2HeaderEngineDropdownOpen(!v2HeaderEngineDropdownOpen)}
          className="flex items-center gap-2 h-8.5 px-3 rounded-xl bg-[color:var(--vf-surface-soft)]/60 hover:bg-[color:var(--vf-surface-soft)]/80 border border-[color:var(--vf-border)]/50 hover:border-[color:var(--vf-accent-primary)]/30 text-xs font-semibold transition-all cursor-pointer select-none text-[color:var(--vf-text)] animate-fade-in"
          title="Change Voice Synthesis Engine"
          aria-label="Change Voice Synthesis Engine"
        >
          {engineSwitchInProgress ? (
            <Loader2 className="h-3.5 w-3.5 text-[color:var(--vf-accent-primary)] animate-spin" aria-hidden="true" />
          ) : settings.engine === "PRIME" || settings.engine === "NOVA" ? (
            <Sparkles className="h-3.5 w-3.5 text-[color:var(--vf-accent-primary)] animate-pulse" aria-hidden="true" />
          ) : (
            <Zap className="h-3.5 w-3.5 text-[color:var(--vf-accent-tertiary)]" aria-hidden="true" />
          )}
          <span>
            {engineSwitchInProgress
              ? "Switching..."
              : settings.engine === "PRIME"
                ? "Prime v2 (HQ)"
                : settings.engine === "NOVA"
                  ? "Prime v2 (Enhanced)"
                  : "Vector (Fast)"}
          </span>
          <ChevronDown
            className={`h-3 w-3 text-[color:var(--vf-text-muted)] transition-transform duration-200 ${v2HeaderEngineDropdownOpen ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
      )}

      <AnimatePresence>
        {v2HeaderEngineDropdownOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-[-80px] md:right-0 mt-1.5 w-64 bg-[color:var(--vf-surface)] border border-[color:var(--vf-border)]/50 rounded-xl p-1 shadow-2xl z-[51] overflow-hidden"
          >
            {ENGINE_OPTIONS.map((opt) => {
              const isSelected = settings.engine === opt.id;
              const active = isSelected && !engineSwitchInProgress;
              const pending = engineSwitchInProgress === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={Boolean(engineSwitchInProgress)}
                  onClick={() => {
                    if (isSelected) return;
                    void activateTtsEngine(opt.id as ActiveTtsEngineKey);
                    setV2HeaderEngineDropdownOpen(false);
                  }}
                  className={`w-full flex items-start gap-3 p-2.5 rounded-lg text-left transition-all ${
                    active
                      ? "bg-gradient-to-r from-[color:var(--vf-accent-primary)]/10 to-[color:var(--vf-accent-secondary)]/10 border border-[color:var(--vf-border)]/50"
                      : "hover:bg-[color:var(--vf-surface-soft)]/50 border border-transparent"
                  } ${engineSwitchInProgress ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                >
                  {pending ? (
                    <Loader2 className="h-4 w-4 mt-0.5 shrink-0 text-[color:var(--vf-text-muted)] animate-spin" aria-hidden="true" />
                  ) : (
                    <opt.Icon className={`h-4 w-4 mt-0.5 shrink-0 ${opt.color}`} aria-hidden="true" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[color:var(--vf-text)]">
                        {opt.label}
                      </span>
                      <span
                        className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                          opt.id === "PRIME" || opt.id === "NOVA"
                            ? "bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)]"
                            : "bg-[color:var(--vf-accent-tertiary-soft)] text-[color:var(--vf-accent-tertiary)]"
                        }`}
                      >
                        {opt.badge}
                      </span>
                    </div>
                    <span className="block text-[10px] text-[color:var(--vf-text-muted)] leading-normal mt-0.5">
                      {opt.desc}
                    </span>
                  </div>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
