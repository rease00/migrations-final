import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, Sparkles, Loader2, Zap, ChevronDown, CloudCheck, Bell } from 'lucide-react';
import { GenerationSettings, ActiveTtsEngineKey } from '@/types';
import { HoloCircle } from '@/app/workspace/components/HoloCircle';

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
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  activeGenerationEngine: ActiveTtsEngineKey;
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
}) => {
  return (
    <header className="h-[52px] w-full shrink-0 flex items-center justify-between px-3 md:px-6 border-b border-cyan-500/10 bg-[#020b16]/60 backdrop-blur-xl z-30 shadow-[0_4px_30px_rgba(0,0,0,0.2)]">
      <div className="flex items-center gap-2 md:gap-3">
        {isPhone ? (
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-1.5 rounded-lg hover:bg-white/5 text-slate-300 hover:text-white transition"
            title="Open Navigation"
          >
            <Menu size={20} />
          </button>
        ) : (
          <div className="h-7 w-7 rounded-lg bg-gradient-to-tr from-cyan-500 via-indigo-500 to-fuchsia-500 flex items-center justify-center shadow">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
        )}
        <div>
          <h1 className="text-xs md:text-sm font-semibold tracking-wide flex items-center gap-1.5 text-white">
            {isPhone ? "VFlow Studio" : "Studio Workspace"}
            <span className="text-[9px] bg-white/5 text-slate-400 px-1 py-0.5 rounded font-medium">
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
              onClick={() => setV2HeaderEngineDropdownOpen(!v2HeaderEngineDropdownOpen)}
              className={`flex items-center justify-center w-8 h-8 rounded-xl bg-slate-900/60 hover:bg-slate-900/80 border transition-all cursor-pointer select-none text-white animate-fade-in ${
                settings.engine === "PRIME"
                  ? "border-cyan-500/30 shadow-[0_0_10px_rgba(6,182,212,0.15)]"
                  : "border-amber-500/30 shadow-[0_0_10px_rgba(245,158,11,0.15)]"
              }`}
              title={`Change Voice Engine (Current: ${settings.engine === "PRIME" ? "Prime v2" : "Vector"})`}
            >
              {engineSwitchInProgress ? (
                <Loader2 className="h-4 w-4 text-[var(--aurora-2)] animate-spin" />
              ) : settings.engine === "PRIME" ? (
                <Sparkles className="h-4 w-4 text-cyan-400 animate-pulse" />
              ) : (
                <Zap className="h-4 w-4 text-amber-400" />
              )}
            </button>
          ) : (
            <button
              onClick={() => setV2HeaderEngineDropdownOpen(!v2HeaderEngineDropdownOpen)}
              className="flex items-center gap-2 h-8.5 px-3 rounded-xl bg-slate-900/60 hover:bg-slate-900/80 border border-white/10 hover:border-[var(--aurora-2)]/30 text-xs font-semibold transition-all cursor-pointer select-none text-white animate-fade-in"
              title="Change Voice Synthesis Engine"
            >
              {engineSwitchInProgress ? (
                <Loader2 className="h-3.5 w-3.5 text-[var(--aurora-2)] animate-spin" />
              ) : settings.engine === "PRIME" ? (
                <Sparkles className="h-3.5 w-3.5 text-cyan-400 animate-pulse" />
              ) : (
                <Zap className="h-3.5 w-3.5 text-amber-400" />
              )}
              <span>
                {engineSwitchInProgress 
                  ? `Switching...` 
                  : settings.engine === "PRIME" 
                    ? "Prime v2 (HQ)" 
                    : "Vector (Fast)"
                }
              </span>
              <ChevronDown className={`h-3 w-3 text-slate-400 transition-transform duration-200 ${v2HeaderEngineDropdownOpen ? 'rotate-180' : ''}`} />
            </button>
          )}

          <AnimatePresence>
            {v2HeaderEngineDropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="absolute right-[-80px] md:right-0 mt-1.5 w-64 bg-[#0a1120]/95 backdrop-blur-xl border border-white/10 rounded-xl p-1 shadow-2xl z-50 overflow-hidden"
              >
                {([
                  {
                    id: "PRIME",
                    label: "V Flow Prime v2",
                    desc: "HQ neural voice generation",
                    badge: "HQ",
                    icon: Sparkles,
                    color: "text-cyan-400",
                  },
                  {
                    id: "VECTOR",
                    label: "V Flow Vector",
                    desc: "Ultra fast generation speed",
                    badge: "Fast",
                    icon: Zap,
                    color: "text-amber-400",
                  },
                ] as const).map((opt) => {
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
                          ? "bg-gradient-to-r from-cyan-500/10 to-indigo-500/10 border border-white/10"
                          : "hover:bg-white/5 border border-transparent"
                      } ${engineSwitchInProgress ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      {pending ? (
                        <Loader2 className="h-4 w-4 mt-0.5 shrink-0 text-slate-400 animate-spin" />
                      ) : (
                        <opt.icon className={`h-4 w-4 mt-0.5 shrink-0 ${opt.color}`} />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-100">{opt.label}</span>
                          <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                            opt.id === "PRIME" ? "bg-cyan-500/15 text-cyan-400" : "bg-amber-500/15 text-amber-400"
                          }`}>
                            {opt.badge}
                          </span>
                        </div>
                        <span className="block text-[10px] text-slate-400 leading-normal mt-0.5">{opt.desc}</span>
                      </div>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {isPhone ? (
          <button
            onClick={() => {
              showToast("Draft is auto-saved to workspace.", "success");
            }}
            className="p-1.5 rounded-lg hover:bg-white/5 text-slate-400 hover:text-white transition-all flex items-center justify-center cursor-pointer"
            title={isGenerating ? "Generating Speech..." : "Cloud Sync Active (Click to save draft)"}
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 text-cyan-400 animate-spin" />
            ) : (
              <CloudCheck className="h-4 w-4 text-emerald-400" />
            )}
          </button>
        ) : (
          <div className="flex items-center gap-1.5 text-xs text-slate-400 bg-white/5 px-2.5 py-1 rounded-lg">
            {isGenerating ? (
              <>
                <Loader2 className="h-3.5 w-3.5 text-cyan-400 animate-spin" />
                <span>Generating Speech...</span>
              </>
            ) : (
              <>
                <CloudCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span>Cloud Sync Active</span>
              </>
            )}
          </div>
        )}
        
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
          className="relative p-1.5 rounded-lg hover:bg-white/5 text-slate-300 hover:text-white transition cursor-pointer"
          title="Notifications"
        >
          <Bell size={16} />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 min-w-3.5 h-3.5 flex items-center justify-center rounded-full bg-rose-500 px-0.5 text-[8px] font-extrabold text-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
