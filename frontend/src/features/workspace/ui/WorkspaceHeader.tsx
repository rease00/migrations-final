import React, { useState } from "react";
import { Menu, ChevronDown, Bell } from "lucide-react";
import { GenerationSettings, ActiveTtsEngineKey } from "@/types";
import { EngineSelector } from "./EngineSelector";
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
            <Menu size={20} aria-hidden="true" />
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
        <EngineSelector
          isPhone={isPhone}
          engineSwitchInProgress={engineSwitchInProgress}
          settings={settings}
          activateTtsEngine={activateTtsEngine}
          v2HeaderEngineDropdownOpen={v2HeaderEngineDropdownOpen}
          setV2HeaderEngineDropdownOpen={setV2HeaderEngineDropdownOpen}
          v2HeaderEngineDropdownRef={v2HeaderEngineDropdownRef}
        />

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
            aria-hidden="true"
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
          <Bell size={16} aria-hidden="true" />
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
