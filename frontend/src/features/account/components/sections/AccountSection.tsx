import React from 'react';
import { 
  cardInsetClass, 
  labelClass, 
  subduedClass, 
  StatusBadge,
  AccountSummaryStrip
} from '../AccountShared';
import { BookOpen, Mic, PenSquare, History as HistoryIcon, Coins, Sparkles, ArrowRight } from 'lucide-react';
import { Button } from '@/components/Button';

interface AccountSectionProps {
  isDarkUi: boolean;
  userDisplayName: string;
  userEmail: string;
  accountStatus: string;
  providerSummary: string;
  memberSinceLabel: string;
  summary: any;
  planName: string;
  hasUnlimitedAccess: boolean;
  readersSnapshot: any;
  accountOverviewItems: any[];
  allowedEngineSummary: string;
  renewalHeadline: string;
  recentActivity: any[];
  paymentMethodLabel: string;
  canManageBilling: boolean;
  readersFavoritesSummary: string;
  readersProgressSummary: string;
  writerWorkspaceSummary: string;
  openWorkspacePath: (path: string) => void;
  APP_ROUTE_PATHS: any;
  setTab: (tab: any) => void;
}

export const AccountSection: React.FC<AccountSectionProps> = ({
  isDarkUi,
  userDisplayName,
  userEmail,
  accountStatus,
  providerSummary,
  memberSinceLabel,
  summary,
  planName,
  hasUnlimitedAccess,
  readersSnapshot,
  accountOverviewItems,
  allowedEngineSummary,
  renewalHeadline,
  recentActivity,
  paymentMethodLabel,
  canManageBilling,
  readersFavoritesSummary,
  readersProgressSummary,
  writerWorkspaceSummary,
  openWorkspacePath,
  APP_ROUTE_PATHS,
  setTab,
}) => {
  return (
    <div className="space-y-4">
      {/* Managed Identity Hub */}
      <div className={`relative overflow-hidden rounded-xl border p-3 transition-all duration-500 ${cardInsetClass(isDarkUi)} shadow-xl hover:shadow-2xl group/identity`}>
        <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-cyan-500/10 blur-[50px] opacity-0 group-hover/identity:opacity-100 transition-opacity duration-700" />
        <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/[0.02] to-transparent pointer-events-none" />
        
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-sm font-black shadow-lg transition-transform duration-500 group-hover/identity:scale-105 ${isDarkUi ? 'border-white/10 bg-white/5 text-white' : 'border-slate-200 bg-white text-slate-900'}`}>
              {userDisplayName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2 className={`text-sm font-black tracking-tight truncate ${isDarkUi ? 'text-white' : 'text-slate-950'}`}>{userDisplayName}</h2>
              <div className="flex items-center gap-3 mt-1">
                 <p className={`text-[10px] font-bold opacity-50 truncate max-w-[150px]`}>{userEmail}</p>
                 <StatusBadge isDarkUi={isDarkUi} tone="success" label={accountStatus} />
              </div>
            </div>
          </div>
          <div className="flex items-center sm:flex-col sm:items-end gap-2 shrink-0">
             <div className={`px-3 py-1 rounded-lg border font-black uppercase tracking-widest text-[9px] shadow-sm transition-all duration-300 group-hover/identity:border-cyan-400/50 ${isDarkUi ? 'border-cyan-500/20 bg-cyan-500/10 text-cyan-400' : 'border-cyan-600 bg-cyan-600 text-white'}`}>
                {planName}
             </div>
             <p className={`text-[9px] font-bold uppercase tracking-widest opacity-30`}>Est. {memberSinceLabel}</p>
          </div>
        </div>
        
        <div className="mt-3">
          <AccountSummaryStrip isDarkUi={isDarkUi} items={accountOverviewItems} />
        </div>
      </div>

      {/* Infrastructure Governance */}
      <div className="space-y-4">
         <div className="flex items-center justify-between px-1">
            <h3 className={`text-[8px] font-black uppercase tracking-[0.3em] ${isDarkUi ? 'text-white/30' : 'text-slate-900/30'}`}>System Platforms</h3>
            <div className="h-px flex-1 ml-4 bg-gradient-to-r from-white/10 to-transparent" />
         </div>
         <div className="grid gap-3 lg:grid-cols-2">
            {/* Studio Platform Card */}
            <div className={`group relative overflow-hidden rounded-xl border p-3 transition-all duration-500 hover:shadow-2xl hover:-translate-y-1 ${cardInsetClass(isDarkUi)} hover:border-violet-500/30`}>
              <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-violet-500/[0.05] blur-[30px] group-hover:bg-violet-500/[0.1] transition-colors duration-500" />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/[0.1] text-violet-400 border border-violet-500/20 shadow-inner group-hover:scale-110 group-hover:bg-violet-500/[0.15] transition-all duration-500`}>
                    <Mic size={15} />
                  </div>
                  <div>
                    <h4 className={`text-sm font-black tracking-tight ${isDarkUi ? 'text-white' : 'text-slate-950'}`}>Audio Studio</h4>
                    <p className={`text-[10px] font-bold opacity-40 uppercase tracking-tighter`}>Production Pipeline</p>
                  </div>
                </div>
                <button
                  onClick={() => openWorkspacePath(APP_ROUTE_PATHS.studio)}
                  className="shrink-0 flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600/90 text-white hover:bg-violet-500 hover:shadow-[0_0_15px_rgba(139,92,246,0.4)] transition-all duration-300 shadow-sm active:scale-90"
                >
                  <ArrowRight size={12} />
                </button>
              </div>

              <div className="mt-4 grid gap-2 grid-cols-2">
                 <div className={`p-2 rounded-lg border border-white/5 bg-black/10 backdrop-blur-3xl transition-all group-hover:border-white/10`}>
                    <div className={labelClass(isDarkUi)}>Registry</div>
                    <div className="text-[11px] font-black truncate mt-1 text-white/80 tracking-tight">{allowedEngineSummary}</div>
                 </div>
                 <div className={`p-2 rounded-lg border border-white/5 bg-black/10 backdrop-blur-3xl transition-all group-hover:border-white/10`}>
                    <div className={labelClass(isDarkUi)}>Metrics</div>
                    <div className="text-[11px] font-black truncate mt-1 text-white/80 tracking-tight">{recentActivity.length} Runs Total</div>
                 </div>
              </div>
            </div>

            {/* Novels Platform Card */}
            <div className={`group relative overflow-hidden rounded-xl border p-3 transition-all duration-500 hover:shadow-2xl hover:-translate-y-1 ${cardInsetClass(isDarkUi)} hover:border-cyan-500/30`}>
              <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-cyan-500/[0.05] blur-[30px] group-hover:bg-cyan-500/[0.1] transition-colors duration-500" />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/[0.1] text-cyan-400 border border-cyan-500/20 shadow-inner group-hover:scale-110 group-hover:bg-cyan-500/[0.15] transition-all duration-500`}>
                    <BookOpen size={15} />
                  </div>
                  <div>
                    <h4 className={`text-sm font-black tracking-tight ${isDarkUi ? 'text-white' : 'text-slate-950'}`}>Novels Hub</h4>
                    <p className={`text-[10px] font-bold opacity-40 uppercase tracking-tighter`}>Immersive Runtime</p>
                  </div>
                </div>
                <button
                  onClick={() => openWorkspacePath(APP_ROUTE_PATHS.library)}
                  className="shrink-0 flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-600/90 text-white hover:bg-cyan-500 hover:shadow-[0_0_15px_rgba(6,182,212,0.4)] transition-all duration-300 shadow-sm active:scale-90"
                >
                  <ArrowRight size={12} />
                </button>
              </div>

              <div className="mt-4 grid gap-2 grid-cols-2">
                 <div className={`p-2 rounded-lg border border-white/5 bg-black/10 backdrop-blur-3xl transition-all group-hover:border-white/10`}>
                    <div className={labelClass(isDarkUi)}>Inventory</div>
                    <div className="text-[11px] font-black truncate mt-1 text-white/80 tracking-tight">{readersFavoritesSummary}</div>
                 </div>
                 <div className={`p-2 rounded-lg border border-white/5 bg-black/10 backdrop-blur-3xl transition-all group-hover:border-white/10`}>
                    <div className={labelClass(isDarkUi)}>Runtime</div>
                    <div className="text-[11px] font-black truncate mt-1 text-white/80 tracking-tight">{readersSnapshot.selectedProjectId ? 'Active Link' : 'Standby'}</div>
                 </div>
              </div>
            </div>
         </div>
      </div>

      {/* Quick Ops */}
      <div className="flex flex-wrap gap-2 pt-2 border-t border-white/5">
        <button onClick={() => setTab('billing')} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[8px] font-black uppercase tracking-widest transition-all duration-300 hover:bg-white/5 ${cardInsetClass(isDarkUi)} hover:border-cyan-500/20 hover:scale-105 active:scale-95`}>
           <Coins size={12} className="text-cyan-500" /> Audit
        </button>
        <button onClick={() => setTab('preferences')} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[8px] font-black uppercase tracking-widest transition-all duration-300 hover:bg-white/5 ${cardInsetClass(isDarkUi)} hover:border-cyan-500/20 hover:scale-105 active:scale-95`}>
           <PenSquare size={12} className="text-cyan-500" /> Logic
        </button>
        <button onClick={() => setTab('support')} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[8px] font-black uppercase tracking-widest transition-all duration-300 hover:bg-white/5 ${cardInsetClass(isDarkUi)} hover:border-cyan-500/20 hover:scale-105 active:scale-95`}>
           <HistoryIcon size={12} className="text-cyan-500" /> Core
        </button>
      </div>
    </div>
  );
};
