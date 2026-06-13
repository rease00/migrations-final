import React from 'react';
import {
  cardInsetClass,
  labelClass,
  StatusBadge,
  AccountSummaryStrip
} from '../AccountShared';
import { BookOpen, Mic, Coins, ArrowRight } from 'lucide-react';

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
  memberSinceLabel,
  planName,
  accountOverviewItems,
  allowedEngineSummary,
  recentActivity,
  readersFavoritesSummary,
  readersSnapshot,
  openWorkspacePath,
  APP_ROUTE_PATHS,
  setTab,
}) => {
  return (
    <div className="space-y-3">
      {/* Identity card — compact */}
      <div className={`rounded-xl border p-3 ${cardInsetClass(isDarkUi)}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-sm font-bold ${isDarkUi ? 'border-white/10 bg-white/5 text-white' : 'border-slate-200 bg-white text-slate-900'}`}>
              {userDisplayName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[color:var(--vf-text)] truncate">{userDisplayName}</span>
                <StatusBadge isDarkUi={isDarkUi} tone="success" label={accountStatus} />
              </div>
              <p className="text-[11px] text-[color:var(--vf-text-muted)] truncate">{userEmail}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${isDarkUi ? 'border-cyan-500/20 bg-cyan-500/10 text-cyan-400' : 'border-cyan-600 bg-cyan-600 text-white'}`}>
              {planName}
            </span>
            <span className="text-[10px] text-[color:var(--vf-text-muted)]">{memberSinceLabel}</span>
          </div>
        </div>
        <div className="mt-2">
          <AccountSummaryStrip isDarkUi={isDarkUi} items={accountOverviewItems} />
        </div>
      </div>

      {/* Platform cards — two column */}
      <div className="grid grid-cols-2 gap-2">
        <div className={`rounded-xl border p-3 ${cardInsetClass(isDarkUi)}`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/10 text-violet-400">
                <Mic size={13} />
              </div>
              <span className="text-xs font-bold text-[color:var(--vf-text)]">Studio</span>
            </div>
            <button onClick={() => openWorkspacePath(APP_ROUTE_PATHS.studio)} className="flex h-6 w-6 items-center justify-center rounded-md bg-violet-600/80 text-white hover:bg-violet-500">
              <ArrowRight size={10} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-lg bg-black/5 dark:bg-white/5 p-1.5">
              <div className={labelClass(isDarkUi)}>Engines</div>
              <div className="text-[11px] font-semibold text-[color:var(--vf-text)] truncate">{allowedEngineSummary}</div>
            </div>
            <div className="rounded-lg bg-black/5 dark:bg-white/5 p-1.5">
              <div className={labelClass(isDarkUi)}>Runs</div>
              <div className="text-[11px] font-semibold text-[color:var(--vf-text)]">{recentActivity.length}</div>
            </div>
          </div>
        </div>

        <div className={`rounded-xl border p-3 ${cardInsetClass(isDarkUi)}`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-400">
                <BookOpen size={13} />
              </div>
              <span className="text-xs font-bold text-[color:var(--vf-text)]">Novels</span>
            </div>
            <button onClick={() => openWorkspacePath(APP_ROUTE_PATHS.library)} className="flex h-6 w-6 items-center justify-center rounded-md bg-cyan-600/80 text-white hover:bg-cyan-500">
              <ArrowRight size={10} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-lg bg-black/5 dark:bg-white/5 p-1.5">
              <div className={labelClass(isDarkUi)}>Saved</div>
              <div className="text-[11px] font-semibold text-[color:var(--vf-text)] truncate">{readersFavoritesSummary || '—'}</div>
            </div>
            <div className="rounded-lg bg-black/5 dark:bg-white/5 p-1.5">
              <div className={labelClass(isDarkUi)}>Status</div>
              <div className="text-[11px] font-semibold text-[color:var(--vf-text)]">{readersSnapshot.selectedProjectId ? 'Active' : 'Standby'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick nav */}
      <div className="flex gap-1.5">
        {[
          { id: 'billing', label: 'Billing', icon: Coins },
          { id: 'preferences', label: 'Settings', icon: BookOpen },
        ].map((item) => (
          <button key={item.id} onClick={() => setTab(item.id)} className="flex items-center gap-1.5 rounded-lg border border-[color:var(--vf-border)]/40 px-2.5 py-1.5 text-[11px] font-semibold text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface-soft)] transition-colors">
            <item.icon size={12} />
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
};
