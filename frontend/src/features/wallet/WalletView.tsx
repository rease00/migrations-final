import React, { useState, useCallback, useEffect } from 'react';
import { useNavigation } from 'react-router';
import {
  Wallet,
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  Mic,
  Zap,
  ChevronRight,
  RefreshCw,
  AlertCircle,
  Receipt,
} from 'lucide-react';
import type {
  VnTransaction,
} from '../../../types';
import { fetchVnTransactions } from '@services/vnTokenService';
import { EmptyState } from '@/ui/EmptyState';
import { Spinner } from '@/ui/Spinner';

/* ────────────────────────────── Types ────────────────────────────── */

export type WalletTab = 'vf' | 'vc' | 'vn';

export interface WalletBalances {
  vfSpendable: number;
  vfFreeRemaining: number;
  vfPaid: number;
  vcSpendable: number;
  vnBalance: number;
}

export interface WalletViewProps {
  balances: WalletBalances;
  isAuthor?: boolean;
  onBuyTokens?: (tab: 'token' | 'vc' | 'vn') => void;
  onWithdraw?: () => void;
  onRefresh?: () => void;
}

/* ────────────────────────────── Helpers ──────────────────────────── */

function fmt(n: number): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(
    Math.max(0, n),
  );
}

const TAB_META: Record<WalletTab, { label: string; icon: React.ReactNode; color: string }> = {
  vf: { label: 'Voice Flow', icon: <Zap className="h-4 w-4" />, color: 'text-amber-400' },
  vc: { label: 'Voice Credits', icon: <Mic className="h-4 w-4" />, color: 'text-purple-400' },
  vn: { label: 'Novel Tokens', icon: <BookOpen className="h-4 w-4" />, color: 'text-emerald-400' },
};

const TXN_TYPE_LABELS: Record<string, string> = {
  vn_purchase: 'Purchased VN',
  chapter_unlock: 'Chapter unlock',
  full_novel_unlock: 'Novel unlock',
  author_earning: 'Author earning',
  withdrawal: 'Withdrawal',
  refund: 'Refund',
  daily_free_unlock: 'Daily free unlock',
};

/* ────────────────────────────── Component ────────────────────────── */

export default function WalletView({
  balances,
  isAuthor = false,
  onBuyTokens,
  onWithdraw,
  onRefresh,
}: WalletViewProps) {
  const [activeTab, setActiveTab] = useState<WalletTab>('vf');
  const [transactions, setTransactions] = useState<VnTransaction[]>([]);
  const [loadingTxns, setLoadingTxns] = useState(false);
  const [txnsError, setTxnsError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const navigation = useNavigation();
  const isRouteLoading = navigation.state === 'loading';

  const retryTxns = useCallback(() => {
    setTxnsError(null);
    setReloadKey((k) => k + 1);
  }, []);

  /* ── Fetch VN transactions when VN tab is active ── */
  useEffect(() => {
    if (activeTab !== 'vn') return;
    let cancelled = false;
    setLoadingTxns(true);
    setTxnsError(null);
    fetchVnTransactions(20)
      .then((txns) => {
        if (!cancelled) setTransactions(txns);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Failed to load transactions.';
          setTxnsError(msg);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingTxns(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, reloadKey]);

  const handleBuy = useCallback(() => {
    const mapping: Record<WalletTab, 'token' | 'vc' | 'vn'> = {
      vf: 'token',
      vc: 'vc',
      vn: 'vn',
    };
    onBuyTokens?.(mapping[activeTab]);
  }, [activeTab, onBuyTokens]);

  /* ────────────── Render ────────────── */
  return (
    <div
      className="flex min-h-0 flex-col rounded-2xl border border-[color:var(--vf-border)]/50 bg-[color:var(--vf-surface)]/80 backdrop-blur-md"
      aria-busy={isRouteLoading || loadingTxns}
    >
      {/* ── Header ── */}
      <div className="flex items-center justify-between border-b border-[color:var(--vf-border)]/30 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <Wallet className="h-5 w-5 text-[color:var(--vf-text-muted)]" />
          <h2 className="text-base font-semibold text-[color:var(--vf-text)] sm:text-lg">Wallet</h2>
        </div>
        {onRefresh && (
          <button
            onClick={onRefresh}
            className="rounded-lg p-1.5 text-[color:var(--vf-text-muted)] transition hover:bg-[color:var(--vf-surface-soft)] hover:text-[color:var(--vf-text)]"
            aria-label="Refresh balances"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* ── Tab bar ── */}
      <div className="flex border-b border-[color:var(--vf-border)]/30">
        {(Object.keys(TAB_META) as WalletTab[]).map((tab) => {
          const meta = TAB_META[tab];
          const isActive = tab === activeTab;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex flex-1 items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-medium transition sm:text-sm ${
                isActive
                  ? `border-b-2 ${meta.color} border-current bg-[color:var(--vf-surface-soft)]`
                  : 'text-[color:var(--vf-text-muted)] hover:bg-[color:var(--vf-surface-soft)] hover:text-[color:var(--vf-text)]'
              }`}
            >
              {meta.icon}
              <span className="hidden sm:inline">{meta.label}</span>
              <span className="sm:hidden">{tab.toUpperCase()}</span>
            </button>
          );
        })}
      </div>

      {/* ── Balance cards ── */}
      <div className="p-4 sm:p-6">
        {activeTab === 'vf' && (
          <BalanceGrid
            items={[
              { label: 'Spendable', value: fmt(balances.vfSpendable), unit: 'VF' },
              { label: 'Free remaining', value: fmt(balances.vfFreeRemaining), unit: 'VF' },
              { label: 'Paid credits', value: fmt(balances.vfPaid), unit: 'VF' },
            ]}
          />
        )}
        {activeTab === 'vc' && (
          <BalanceGrid
            items={[
              { label: 'Spendable', value: fmt(balances.vcSpendable), unit: 'VC' },
            ]}
          />
        )}
        {activeTab === 'vn' && (
          <BalanceGrid
            items={[
              { label: 'Balance', value: fmt(balances.vnBalance), unit: 'VN' },
            ]}
          />
        )}

        {/* ── Action buttons ── */}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            onClick={handleBuy}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
          >
            <ArrowDownToLine className="h-4 w-4" />
            Buy {activeTab.toUpperCase()} Tokens
          </button>
          {isAuthor && activeTab === 'vn' && onWithdraw && (
            <button
              onClick={onWithdraw}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[color:var(--vf-border)]/50 bg-[color:var(--vf-surface-soft)] px-4 py-2.5 text-sm font-semibold text-[color:var(--vf-text-muted)] transition hover:bg-[color:var(--vf-surface-soft)]/80"
            >
              <ArrowUpFromLine className="h-4 w-4" />
              Withdraw VN
            </button>
          )}
        </div>
      </div>

      {/* ── Transaction history (VN tab only) ── */}
      {activeTab === 'vn' && (
        <div className="border-t border-[color:var(--vf-border)]/30 px-4 pb-4 pt-3 sm:px-6" aria-busy={loadingTxns}>
          <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-[color:var(--vf-text-muted)]">
            Recent Transactions
          </h3>
          {loadingTxns ? (
            <div
              role="status"
              aria-live="polite"
              aria-label="Loading transactions"
              className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500"
            >
              <Spinner size="sm" />
              <span>Loading…</span>
            </div>
          ) : txnsError ? (
            <div
              role="alert"
              aria-live="assertive"
              className="flex flex-col items-center justify-center gap-3 py-6 text-center"
            >
              <AlertCircle aria-hidden="true" className="h-6 w-6 text-rose-400" />
              <p className="text-xs text-rose-200">{txnsError}</p>
              <button
                type="button"
                onClick={retryTxns}
                className="rounded-md border border-rose-400/30 px-3 py-1 text-xs font-semibold text-rose-100 transition hover:bg-rose-400/10"
              >
                Try again
              </button>
            </div>
          ) : transactions.length === 0 ? (
            <EmptyState
              icon={<Receipt aria-hidden="true" />}
              title="No transactions yet"
              description="Your VN earnings and spends will show up here as soon as activity starts."
              className="py-6"
            />
          ) : (
            <ul className="space-y-1.5">
              {transactions.map((tx) => (
                <TransactionRow key={tx.id} tx={tx} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/* ────────────────────────────── Sub-components ───────────────────── */

function BalanceGrid({ items }: { items: { label: string; value: string; unit: string }[] }) {
  return (
    <div
      className={`grid gap-3 ${
        items.length === 1 ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3'
      }`}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)]/50 px-3 py-2.5"
        >
          <div className="text-xs text-[color:var(--vf-text-muted)]">{item.label}</div>
          <div className="mt-0.5 text-lg font-bold text-[color:var(--vf-text)] sm:text-xl">
            {item.value}{' '}
            <span className="text-xs font-normal text-[color:var(--vf-text-muted)]">{item.unit}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function TransactionRow({ tx }: { tx: VnTransaction }) {
  const isCredit = tx.amount > 0;
  return (
    <li className="flex items-center justify-between rounded-lg bg-[color:var(--vf-surface-soft)]/40 px-3 py-2 text-xs">
      <div className="flex items-center gap-2">
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
            isCredit ? 'bg-emerald-900/50 text-emerald-400' : 'bg-red-900/50 text-red-400'
          }`}
        >
          {isCredit ? '+' : '−'}
        </span>
        <span className="text-[color:var(--vf-text-muted)]">{TXN_TYPE_LABELS[tx.type] ?? tx.type}</span>
      </div>
      <span className={`font-semibold ${isCredit ? 'text-emerald-400' : 'text-red-400'}`}>
        {isCredit ? '+' : ''}
        {fmt(tx.amount)} VN
      </span>
    </li>
  );
}

/* ────────── Compact wallet badge for header/nav ────────── */

export function WalletBadge({
  vfBalance,
  vnBalance,
  onClick,
}: {
  vfBalance: number;
  vnBalance: number;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 rounded-full border border-[color:var(--vf-border)]/50 bg-[color:var(--vf-surface-soft)]/70 px-3 py-1 text-xs text-[color:var(--vf-text-muted)] transition hover:bg-[color:var(--vf-surface-soft)]"
      aria-label="Open wallet"
    >
      <Wallet className="h-3.5 w-3.5 text-[color:var(--vf-text-muted)]" />
      <span className="font-medium text-amber-400">{fmt(vfBalance)}</span>
      <span className="text-slate-500">|</span>
      <span className="font-medium text-emerald-400">{fmt(vnBalance)}</span>
      <ChevronRight className="h-3 w-3 text-slate-500" />
    </button>
  );
}
