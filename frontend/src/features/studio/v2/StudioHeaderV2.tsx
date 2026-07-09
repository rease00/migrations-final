/**
 * StudioHeaderV2 — Slim top header with engine switcher and draft save.
 */
import { useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { useNavigate } from "react-router";
import { Button } from "@/ui/Button";
import {
  Sparkles,
  Zap,
  ChevronDown,
  CloudLightning,
  CloudCheck,
  Loader2,
  Menu,
} from "lucide-react";
import type { TtsEngineKey } from "@/types";

interface StudioHeaderV2Props {
  isPhone: boolean;
  engine: TtsEngineKey;
  onEngineChange: (engine: TtsEngineKey) => void;
  draftSaved: boolean;
  onSaveDraft: () => void;
  onToggleMobileMenu: () => void;
}

const ENGINE_OPTIONS = [
  { id: "PRIME" as TtsEngineKey, label: "V-Flow AI Prime v2", desc: "HQ neural voice generation", badge: "HQ", icon: Sparkles, color: "text-cyan-400" },
  { id: "NOVA" as TtsEngineKey, label: "V-Flow AI Prime v2 Enhanced", desc: "Enhanced neural voice quality", badge: "HD", icon: Sparkles, color: "text-cyan-400" },
  { id: "VECTOR" as TtsEngineKey, label: "V-Flow AI Vector", desc: "Ultra fast generation speed", badge: "Fast", icon: Zap, color: "text-amber-400" },
];

export function StudioHeaderV2({
  isPhone, engine, onEngineChange, draftSaved, onSaveDraft, onToggleMobileMenu,
}: StudioHeaderV2Props) {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const navigate = useNavigate();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const getEngineLabel = (e: TtsEngineKey): string => {
    if (e === "PRIME") return "Prime v2 (HQ)";
    if (e === "NOVA") return "Prime v2 (Enhanced)";
    return "Vector (Fast)";
  };

  return (
    <header className="h-[52px] w-full shrink-0 flex items-center justify-between px-3 md:px-6 border-b border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)]/70 z-10">
      <div className="flex items-center gap-2 md:gap-3">
        {isPhone ? (
          <button
            onClick={onToggleMobileMenu}
            className="p-1.5 rounded-lg hover:bg-white/5 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition"
            title="Open Navigation"
          >
            <Menu size={20} aria-hidden="true" />
          </button>
        ) : (
          <div className="h-7 w-7 rounded-lg bg-gradient-to-tr from-[var(--aurora-1)] to-[var(--aurora-3)] flex items-center justify-center shadow">
            <Sparkles className="h-4 w-4 text-white" aria-hidden="true" />
          </div>
        )}
        <div>
          <h1 className="text-xs md:text-sm font-semibold tracking-wide flex items-center gap-1.5">
            {isPhone ? "V-Flow AI" : "Studio Workspace"}
            <span className="text-xs bg-white/5 text-[var(--vf-color-text-muted)] px-1.5 py-0.5 rounded font-medium">V2</span>
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 md:gap-4">
        {!isPhone && (
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center gap-2 h-8.5 px-3 rounded-xl bg-[color:var(--vf-surface-soft)]/60 hover:bg-[color:var(--vf-surface-soft)]/80 border border-[color:var(--vf-border)]/40 hover:border-[var(--aurora-2)]/30 text-xs font-semibold transition-all cursor-pointer select-none text-white"
              title="Change Voice Synthesis Engine"
            >
              {engine === "PRIME" || engine === "NOVA" ? (
                <Sparkles className="h-3.5 w-3.5 text-cyan-400 animate-pulse" aria-hidden="true" />
              ) : (
                <Zap className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              )}
              <span>{getEngineLabel(engine)}</span>
              <ChevronDown className={`h-3 w-3 text-[color:var(--vf-text-muted)] transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            <AnimatePresence>
              {dropdownOpen && (
                <motion.div
                  initial={shouldReduceMotion ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={shouldReduceMotion ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.15 }}
                  className="absolute right-0 mt-1.5 w-64 bg-[color:var(--vf-surface)] border border-[color:var(--vf-border)]/40 rounded-xl p-1 shadow-2xl z-50 overflow-hidden"
                >
                  {ENGINE_OPTIONS.map((opt) => {
                    const isSelected = engine === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => { if (!isSelected) { onEngineChange(opt.id); setDropdownOpen(false); } }}
                        className={`w-full flex items-start gap-3 p-2.5 rounded-lg text-left transition-all cursor-pointer ${
                          isSelected
                            ? "bg-gradient-to-r from-cyan-500/10 to-indigo-500/10 border border-[color:var(--vf-border)]/40"
                            : "hover:bg-white/5 border border-transparent"
                        }`}
                      >
                        <opt.icon className={`h-4 w-4 mt-0.5 shrink-0 ${opt.color}`} aria-hidden="true" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[color:var(--vf-text)]">{opt.label}</span>
                            <span className={`text-xs font-extrabold px-1.5 py-0.5 rounded ${
                              opt.id === "PRIME" || opt.id === "NOVA" ? "bg-cyan-500/15 text-cyan-400" : "bg-amber-500/15 text-amber-400"
                            }`}>{opt.badge}</span>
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
            onClick={onSaveDraft}
            className="p-1.5 rounded-lg hover:bg-white/5 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition-all flex items-center justify-center"
            title={draftSaved ? "Saved" : "Saving draft..."}
          >
            {draftSaved ? (
              <CloudCheck className="h-4.5 w-4.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <CloudLightning className="h-4.5 w-4.5 text-amber-400 animate-pulse" aria-hidden="true" />
            )}
          </button>
        ) : (
          <>
            <div className="flex items-center gap-1.5 text-xs text-[var(--vf-color-text-muted)] bg-[color:var(--vf-surface-soft)]/40 px-2.5 py-1 rounded-lg">
              {draftSaved ? (
                <><CloudCheck className="h-3.5 w-3.5 text-emerald-400" /><span>Cloud Sync Active</span></>
              ) : (
                <><CloudLightning className="h-3.5 w-3.5 text-amber-400" /><span>Saving Draft…</span></>
              )}
            </div>
            <Button variant="secondary" size="sm" className="h-8.5 text-xs" onClick={onSaveDraft}>
              {draftSaved ? "Saved ✓" : "Save draft"}
            </Button>
          </>
        )}
      </div>
    </header>
  );
}
