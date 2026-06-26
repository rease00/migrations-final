/**
 * EngineEconomics.tsx — Per-engine VF credit cost breakdown and comparison.
 */

import { Cpu, Sparkles, Crown } from 'lucide-react';
import { ENGINE_VF_RATES } from '@/shared/plans';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { formatPrice } from '@/shared/billing/currency';

// ── Props ────────────────────────────────────────────────────────

interface EngineEconomicsProps {
  currency: SupportedCurrency;
}

// ── Engine display config ────────────────────────────────────────

/** Base VF credit cost in INR (₹0.01/VF). */
const VF_COST_INR = 0.01;

interface EngineMeta {
  key: keyof typeof ENGINE_VF_RATES;
  label: string;
  icon: typeof Cpu;
  badge?: string;
  color: string;      // tailwind accent color family
  ringColor: string;   // ring/border
  badgeBg: string;
  badgeText: string;
}

const ENGINES: EngineMeta[] = [
  {
    key: 'VECTOR',
    label: 'VECTOR',
    icon: Cpu,
    badge: 'Most Efficient',
    color: 'emerald',
    ringColor: 'border-emerald-500/30',
    badgeBg: 'bg-emerald-500/15',
    badgeText: 'text-emerald-400',
  },
  {
    key: 'PRIME',
    label: 'PRIME',
    icon: Sparkles,
    color: 'blue',
    ringColor: 'border-blue-500/30',
    badgeBg: '',
    badgeText: '',
  },
  {
    key: 'PRIME_V2',
    label: 'PRIME V2',
    icon: Crown,
    badge: 'Highest Quality',
    color: 'purple',
    ringColor: 'border-purple-500/30',
    badgeBg: 'bg-purple-500/15',
    badgeText: 'text-purple-400',
  },
];

const COLOR_TEXT: Record<string, string> = {
  emerald: 'text-emerald-400',
  blue: 'text-blue-400',
  purple: 'text-purple-400',
};

const COLOR_ICON_BG: Record<string, string> = {
  emerald: 'bg-emerald-500/15',
  blue: 'bg-blue-500/15',
  purple: 'bg-purple-500/15',
};

// ── Component ────────────────────────────────────────────────────

export function EngineEconomics({ currency }: EngineEconomicsProps) {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-medium text-slate-200">Engine Economics</h3>
        <p className="text-xs text-slate-500">How VF credits are consumed per character</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {ENGINES.map((eng) => {
          const rate = ENGINE_VF_RATES[eng.key];
          const charsPerVf = Math.round(10_000 / rate);
          const costPer1k = (rate / 10_000) * VF_COST_INR * 1_000;
          const Icon = eng.icon;

          return (
            <div
              key={eng.key}
              className={`relative flex flex-col gap-3 rounded-xl border ${eng.ringColor} bg-slate-900/60 p-4`}
            >
              {/* Header */}
              <div className="flex items-center gap-2">
                <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${COLOR_ICON_BG[eng.color]}`}>
                  <Icon className={`h-4 w-4 ${COLOR_TEXT[eng.color]}`} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{eng.label}</p>
                  {eng.badge && (
                    <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${eng.badgeBg} ${eng.badgeText}`}>
                      {eng.badge}
                    </span>
                  )}
                </div>
              </div>

              {/* Stats */}
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">VF / char</span>
                  <span className={`font-medium ${COLOR_TEXT[eng.color]}`}>{rate}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Chars / VF</span>
                  <span className="font-medium text-slate-300">{charsPerVf.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-800 pt-2">
                  <span className="text-slate-500">Cost per 1K chars</span>
                  <span className="font-medium text-white">{formatPrice(costPer1k, currency)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-xs text-slate-600">
        All engines use the same VF credit pool. Higher quality = more credits per character.
      </p>
    </div>
  );
}
