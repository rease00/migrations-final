import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Menu, Sparkles, Loader2, Zap, ChevronDown, Bell } from "lucide-react";
import { GenerationSettings, ActiveTtsEngineKey } from "@/types";
import { HoloCircle } from "@/app/workspace/components/HoloCircle";
import { AppearancePopover } from "./AppearancePopover";
import { useUiStore } from "@/features/workspace/stores/useUiStore";
import { useShallow } from "zustand/react/shallow";

const AppearanceOrb = () => (
  <div
    className="w-[18px] h-[18px] rounded-full shadow-sm ring-1 ring-[color:var(--vf-border)]/50"
    style={{
      background:
        "conic-gradient(from 90deg, #06b6d4, #8b5cf6, #ec4899, #f59e0b, #06b6d4)",
    }}
  />
);

interface WorkspaceHeaderProps {
  isPhone: boolean;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (open: boolean) => void;
  engineSwitchInProgress: boolean | string;
  settings: GenerationSettings;
  activateTtsEngine: (engine: ActiveTtsEngineKey) => Promise<void>;
  isGenerating: boolean;
  hasUnlimitedAccess: boolean;
  currentEngineSpendable: number;
  walletMonthlyFree: number;
  walletMonthlyFreeLimit: number;
  walletPaid: number;
  vcSpendableBalance: any;
  activePlanLabel: string;
  openBillingCenter: () => void;
  unreadCount: number;
  setCenterOpen: React.Dispatch<React.SetStateAction<boolean>>;
  v2HeaderEngineDropdownOpen: boolean;
  setV2HeaderEngineDropdownOpen: (open: boolean) => void;
  v2HeaderEngineDropdownRef: React.RefObject<HTMLDivElement | null>;
  showToast: (msg: string, type?: "success" | "error" | "info") => void;
  activeGenerationEngine: ActiveTtsEngineKey;
  setShowSettings: (show: boolean) => void;
  v2RightPanelOpen?: boolean;
}

export const WorkspaceHeader: React.FC<WorkspaceHeaderProps> = ({
  isPhone,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  engineSwitchInProgress,
  settings,
  activateTtsEngine,
  isGenerating,
  hasUnlimitedAccess,
  currentEngineSpendable,
  walletMonthlyFree,
  walletMonthlyFreeLimit,
  walletPaid,
  vcSpendableBalance,
  activePlanLabel,
  openBillingCenter,
  unreadCount,
  setCenterOpen,
  v2HeaderEngineDropdownOpen,
  setV2HeaderEngineDropdownOpen,
  v2HeaderEngineDropdownRef,
  showToast,
  activeGenerationEngine,
  setShowSettings,
  v2RightPanelOpen,
}) => {
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const {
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
    resolvedTheme,
  } = useUiStore(
    useShallow((s) => ({
      uiTheme: s.uiTheme,
      setUiTheme: s.setUiTheme,
      uiBrandTheme: s.uiBrandTheme,
      setUiBrandTheme: s.setUiBrandTheme,
      uiMotionLevel: s.uiMotionLevel,
      setUiMotionLevel: s.setUiMotionLevel,
      uiStaticMode: s.uiStaticMode,
      setUiStaticMode: s.setUiStaticMode,
      uiFontScale: s.uiFontScale,
      setUiFontScale: s.setUiFontScale,
      resolvedTheme: s.resolvedTheme,
    }))
  );
  return (
    <header className="vf-app-shell-header h-[52px] w-full shrink-0 flex items-center justify-between gap-2 px-3 md:px-6 border-b border-[color:var(--vf-border)]/60 bg-[color:var(--vf-surface)]/90 backdrop-blur-md z-40 shadow-[var(--vf-shadow-soft)]">
      <div className="flex items-center gap-2 md:gap-3">
        {isPhone ? (
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="min-h-[44px] min-w-[44px] p-2.5 rounded-lg hover:bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition-all duration-200 flex items-center justify-center active:scale-95"
            title={isMobileMenuOpen ? "Close Navigation" : "Open Navigation"}
            aria-label={isMobileMenuOpen ? "Close Navigation" : "Open Navigation"}
            aria-expanded={isMobileMenuOpen}
          >
            <Menu size={20} />
          </button>
        ) : (
          <div className="h-8 w-8 rounded-lg overflow-hidden flex items-center justify-center transition-transform hover:scale-105 duration-250 active:scale-95 cursor-pointer shadow">
            <img
              src="/brand-logo.svg"
              alt="V-Flow AI logo"
              width={32}
              height={32}
              className="h-full w-full object-contain"
              loading="eager"
              decoding="sync"
            />
          </div>
        )}
        <div>
          <h1 className="text-xs md:text-sm font-semibold tracking-wide flex items-center gap-1.5 text-[color:var(--vf-text)]">
            {isPhone ? "V-Flow AI" : "Studio Workspace"}
            <span className="text-[9px] bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)] px-1 py-0.5 rounded font-medium">
              V2
            </span>
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 md:gap-4">
        {/* Voice Synthesis Engine Switcher */}
        <div className="relative" ref={v2HeaderEngineDropdownRef}>
          {isPhone ? (
            <button
              onClick={() =>
                setV2HeaderEngineDropdownOpen(!v2HeaderEngineDropdownOpen)
              }
              className={`flex items-center justify-center w-8 h-8 rounded-xl bg-[color:var(--vf-surface-soft)]/60 hover:bg-[color:var(--vf-surface-soft)]/80 border transition-all cursor-pointer select-none text-[color:var(--vf-text)] animate-fade-in ${
                settings.engine === "PRIME" || settings.engine === "PRIME_V2"
                  ? "border-[color:var(--vf-accent-primary)]/30 shadow-[0_0_10px_var(--vf-accent-primary-glow)]"
                  : "border-[color:var(--vf-accent-tertiary)]/30 shadow-[0_0_10px_var(--vf-accent-tertiary-glow)]"
              }`}
              title={`Change Voice Engine (Current: ${settings.engine === "PRIME" || settings.engine === "PRIME_V2" ? "Prime v2" : "Vector"})`}
              aria-label={`Change Voice Engine (Current: ${settings.engine === "PRIME" ? "Prime v2" : "Vector"})`}
            >
              {engineSwitchInProgress ? (
                <Loader2 className="h-4 w-4 text-[color:var(--vf-accent-primary)] animate-spin" />
              ) : settings.engine === "PRIME" || settings.engine === "PRIME_V2" ? (
                <Sparkles className="h-4 w-4 text-[color:var(--vf-accent-primary)] animate-pulse" />
              ) : (
                <Zap className="h-4 w-4 text-[color:var(--vf-accent-tertiary)]" />
              )}
            </button>
          ) : (
            <button
              onClick={() =>
                setV2HeaderEngineDropdownOpen(!v2HeaderEngineDropdownOpen)
              }
              className="flex items-center gap-2 h-8.5 px-3 rounded-xl bg-[color:var(--vf-surface-soft)]/60 hover:bg-[color:var(--vf-surface-soft)]/80 border border-[color:var(--vf-border)]/50 hover:border-[color:var(--vf-accent-primary)]/30 text-xs font-semibold transition-all cursor-pointer select-none text-[color:var(--vf-text)] animate-fade-in"
              title="Change Voice Synthesis Engine"
              aria-label="Change Voice Synthesis Engine"
            >
              {engineSwitchInProgress ? (
                <Loader2 className="h-3.5 w-3.5 text-[color:var(--vf-accent-primary)] animate-spin" />
              ) : settings.engine === "PRIME" || settings.engine === "PRIME_V2" ? (
                <Sparkles className="h-3.5 w-3.5 text-[color:var(--vf-accent-primary)] animate-pulse" />
              ) : (
                <Zap className="h-3.5 w-3.5 text-[color:var(--vf-accent-tertiary)]" />
              )}
              <span>
                {engineSwitchInProgress
                  ? `Switching...`
                  : settings.engine === "PRIME"
                    ? "Prime v2 (HQ)"
                    : settings.engine === "PRIME_V2"
                      ? "Prime v2 (Enhanced)"
                      : "Vector (Fast)"}
              </span>
              <ChevronDown
                className={`h-3 w-3 text-[color:var(--vf-text-muted)] transition-transform duration-200 ${v2HeaderEngineDropdownOpen ? "rotate-180" : ""}`}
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
                {(
                  [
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
                      color: "text-[color:var(--vf-accent-tertiary)]",
                    },
                  ] as const
                ).map((opt) => {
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
                        void activateTtsEngine(opt.id);
                        setV2HeaderEngineDropdownOpen(false);
                      }}
                      className={`w-full flex items-start gap-3 p-2.5 rounded-lg text-left transition-all ${
                        active
                          ? "bg-gradient-to-r from-[color:var(--vf-accent-primary)]/10 to-[color:var(--vf-accent-secondary)]/10 border border-[color:var(--vf-border)]/50"
                          : "hover:bg-[color:var(--vf-surface-soft)]/50 border border-transparent"
                      } ${engineSwitchInProgress ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                    >
                      {pending ? (
                        <Loader2 className="h-4 w-4 mt-0.5 shrink-0 text-[color:var(--vf-text-muted)] animate-spin" />
                      ) : (
                        <opt.icon
                          className={`h-4 w-4 mt-0.5 shrink-0 ${opt.color}`}
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[color:var(--vf-text)]">
                            {opt.label}
                          </span>
                          <span
                            className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                              opt.id === "PRIME" || opt.id === "PRIME_V2"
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

        {/* Appearance */}
        <button
          onClick={() => setAppearanceOpen(true)}
          className="flex items-center gap-1.5 p-1.5 pr-2 rounded-lg hover:bg-[color:var(--vf-surface-soft)] transition cursor-pointer"
          title="Appearance Settings"
          aria-expanded={appearanceOpen}
          aria-haspopup="dialog"
        >
          <AppearanceOrb />
          <ChevronDown
            size={10}
            className="text-[color:var(--vf-text-muted)]"
          />
        </button>
        <AppearancePopover
          open={appearanceOpen}
          onClose={() => setAppearanceOpen(false)}
          rightPanelOpen={v2RightPanelOpen}
          isDarkUi={resolvedTheme === "dark"}
          uiTheme={uiTheme}
          setUiTheme={setUiTheme}
          uiBrandTheme={uiBrandTheme}
          setUiBrandTheme={setUiBrandTheme}
          uiStaticMode={uiStaticMode}
          setUiStaticMode={setUiStaticMode}
          uiFontScale={uiFontScale}
          setUiFontScale={setUiFontScale}
          resolvedTheme={resolvedTheme}
          showToast={showToast}
        />

        {/* Holographic Circular Balance Indicator */}
        <HoloCircle
          hasUnlimitedAccess={hasUnlimitedAccess}
          currentEngineSpendable={currentEngineSpendable}
          monthlyFreeRemaining={walletMonthlyFree}
          monthlyFreeLimit={walletMonthlyFreeLimit}
          paidVfBalance={walletPaid}
          vcSpendableBalance={vcSpendableBalance}
          activeEngine={activeGenerationEngine}
          planName={activePlanLabel}
          onOpenBilling={openBillingCenter}
        />

        <button
          onClick={() => setCenterOpen((prev) => !prev)}
          data-testid="notifications-trigger"
          className="relative p-2 rounded-lg hover:bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition cursor-pointer"
          title="Notifications"
          aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        >
          <Bell size={16} />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 min-w-3.5 h-3.5 flex items-center justify-center rounded-full bg-rose-500 px-0.5 text-[8px] font-extrabold text-white">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
