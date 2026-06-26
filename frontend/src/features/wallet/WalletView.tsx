import React, { useState, useCallback } from 'react';
import { useNavigation } from 'react-router';
import {
  Wallet,
  ArrowDownToLine,
  Mic,
  Zap,
  ChevronRight,
  RefreshCw,
  Clock,
} from 'lucide-react';
/* ────────────────────────────── Types ────────────────────────────── */

export type WalletTab = 'vf' | 'vc';

export interface WalletBalances {
  vfSpendable: number;
  vfFreeRemaining: number;
  vfPaid: number;
  vcSpendable: number;
  /** ISO date string of when purchased pack VF credits expire. */
  packVfExpiresAt?: string;
  /** ISO date string of when purchased VC pack credits expire. */
  packVcExpiresAt?: string;
}

export interface WalletViewProps {
  balances: WalletBalances;
  isAuthor?: boolean;
  onBuyTokens?: (tab: 'token' | 'vc') => void;
  onWithdraw?: () => void;
  onRefresh?: () => void;
}

/* ────────────────────────────── Helpers ──────────────────────────── */

function fmt(n: number): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(
    Math.max(0, n),
  );
}

function formatExpiry(isoDate: string | undefined): string | null {
  if (!isoDate) return null;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function isExpired(isoDate: string | undefined): boolean {
  if (!isoDate) return false;
  return new Date(isoDate).getTime() <= Date.now();
}

const TAB_META: Record<WalletTab, { label: string; icon: React.ReactNode; color: string }> = {
  vf: { label: 'Voice Flow', icon: <Zap className="h-4 w-4" />, color: 'text-amber-400' },
  vc: { label: 'Voice Credits', icon: <Mic className="h-4 w-4" />, color: 'text-purple-400' },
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

  const navigation = useNavigation();
  const isRouteLoading = navigation.state === 'loading';

  const handleBuy = useCallback(() => {
    const mapping: Record<WalletTab, 'token' | 'vc'> = {
      vf: 'token',
      vc: 'vc',
    };
    onBuyTokens?.(mapping[activeTab]);
  }, [activeTab, onBuyTokens]);

  /* ────────────── Render ────────────── */
  return (
    <div
      className="flex min-h-0 flex-col rounded-2xl border border-[color:var(--vf-border)]/50 bg-[color:var(--vf-surface)]"
      aria-busy={isRouteLoading}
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
          <>
            <BalanceGrid
              items={[
                { label: 'Spendable', value: fmt(balances.vfSpendable), unit: 'VF' },
                { label: 'Free remaining', value: fmt(balances.vfFreeRemaining), unit: 'VF' },
                { label: 'Paid credits', value: fmt(balances.vfPaid), unit: 'VF' },
              ]}
            />
            {balances.packVfExpiresAt && (
              <PackExpiryBadge
                expiresAt={balances.packVfExpiresAt}
                label="Pack VF credits"
              />
            )}
          </>
        )}
        {activeTab === 'vc' && (
          <>
            <BalanceGrid
              items={[
                { label: 'Spendable', value: fmt(balances.vcSpendable), unit: 'VC' },
              ]}
            />
            {balances.packVcExpiresAt && (
              <PackExpiryBadge
                expiresAt={balances.packVcExpiresAt}
                label="Pack VC credits"
              />
            )}
          </>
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
        </div>
      </div>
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

/* ────────── Pack expiry badge ────────── */

function PackExpiryBadge({ expiresAt, label }: { expiresAt: string; label: string }) {
  const expired = isExpired(expiresAt);
  const formatted = formatExpiry(expiresAt);
  if (!formatted) return null;
  return (
    <div className={`mt-2 flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs ${
      expired
        ? 'border-red-500/20 bg-red-500/8 text-red-300'
        : 'border-amber-500/20 bg-amber-500/8 text-amber-300'
    }`}>
      <Clock className="h-3.5 w-3.5 shrink-0" />
      <span>
        {expired
          ? `${label} expired on ${formatted}`
          : `${label} valid until ${formatted}`
        }
      </span>
    </div>
  );
}

/* ────────── Compact wallet badge for header/nav ────────── */

export function WalletBadge({
  vfBalance,
  onClick,
}: {
  vfBalance: number;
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
      <ChevronRight className="h-3 w-3 text-slate-500" />
    </button>
  );
}
