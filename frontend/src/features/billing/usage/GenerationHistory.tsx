/**
 * GenerationHistory.tsx — Recent generation activity list (placeholder).
 * Shows up to 5 recent items; collapsible (collapsed by default).
 */

import { useState } from 'react';
import { ChevronDown, ChevronUp, History, ExternalLink, Cpu, Sparkles, Crown } from 'lucide-react';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { formatNumber } from '@/shared/billing/currency';

// ── Types ────────────────────────────────────────────────────────

export interface GenerationHistoryItem {
  date: string;
  engine: string;
  characters: number;
  vfUsed: number;
}

interface GenerationHistoryProps {
  items: GenerationHistoryItem[];
  currency: SupportedCurrency;
}

// ── Helpers ──────────────────────────────────────────────────────

const ENGINE_ICON: Record<string, typeof Cpu> = {
  VECTOR: Cpu,
  PRIME: Sparkles,
  PRIME_V2: Crown,
};

const ENGINE_COLOR: Record<string, string> = {
  VECTOR: 'text-emerald-400',
  PRIME: 'text-blue-400',
  PRIME_V2: 'text-purple-400',
};

function relativeTime(iso: string): string {
  try {
    const d = new Date(iso);
    const now = Date.now();
    const diffMs = now - d.getTime();
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  } catch {
    return iso;
  }
}

// ── Component ────────────────────────────────────────────────────

export function GenerationHistory({ items }: GenerationHistoryProps) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? items.slice(0, 5) : items.slice(0, 5);

  return (
    <div className="rounded-xl border border-slate-700/50 bg-slate-900/60">
      {/* Header */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-4 text-left"
      >
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-slate-400" />
          <h3 className="text-sm font-medium text-slate-200">Recent Generations</h3>
          {items.length > 0 && (
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-500">
              {items.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <a
            href="#generations"
            className="hidden text-xs text-cyan-400 hover:underline sm:inline"
          >
            View All
          </a>
          {items.length > 5 && (
            expanded
              ? <ChevronUp className="h-4 w-4 text-slate-500" />
              : <ChevronDown className="h-4 w-4 text-slate-500" />
          )}
        </div>
      </button>

      {/* List */}
      <div className="border-t border-slate-800">
        {visible.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-600">
            No generations yet — start creating!
          </div>
        ) : (
          <ul className="divide-y divide-slate-800/50">
            {visible.map((item, i) => {
              const Icon = ENGINE_ICON[item.engine] ?? Cpu;
              const color = ENGINE_COLOR[item.engine] ?? 'text-slate-400';

              return (
                <li key={`${item.date}-${i}`} className="flex items-center gap-3 px-5 py-3">
                  <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-800 ${color}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-200">
                      {item.engine}
                    </p>
                    <p className="text-xs text-slate-500">{relativeTime(item.date)}</p>
                  </div>

                  <div className="text-right">
                    <p className="text-sm text-slate-300">{formatNumber(item.characters)} chars</p>
                    <p className="text-xs text-slate-500">{item.vfUsed} VF</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Mobile "View All" */}
      {items.length > 0 && (
        <div className="border-t border-slate-800 px-5 py-3 sm:hidden">
          <a
            href="#generations"
            className="flex items-center gap-1 text-xs text-cyan-400 hover:underline"
          >
            View All <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}
    </div>
  );
}
