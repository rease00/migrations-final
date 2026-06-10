import React from "react";
import {
  MetricCard,
  cardInsetClass,
  labelClass,
  subduedClass,
  SUMMARY_ICONS,
  formatNumber,
  formatVfValue,
  formatCompactNumber,
  StatusBadge,
} from "../AccountShared";
import { EngineLogo } from "@/components/EngineLogo";
import { getEngineDisplayName } from "@services/engineDisplay";
import { Sparkles } from "lucide-react";
import type { TtsEngineKey } from "@/types";

interface UsageSectionProps {
  isDarkUi: boolean;
  stats: any; // Ideally typed from UserContext
  summary: any; // Ideally typed from AccountBillingSummary
  hasUnlimitedAccess: boolean;
  monthlyUsed: number;
  monthlyLimit: number;
  availableBalance: number;
  allowedEngines: string[];
  engineRateRows: Array<{
    engine: TtsEngineKey;
    rate: number;
    isAllowed: boolean;
    usageLabel: string;
  }>;
  formatVfRatePerCharacter: (rate: number) => string;
  formatCharsPerVf: (rate: number) => string;
  usageTone: "success" | "warning" | "neutral";
  projectedUsage?: number;
  isProjectedUsageVisible?: boolean;
}

export const UsageSection: React.FC<UsageSectionProps> = ({
  isDarkUi,
  stats,
  summary,
  hasUnlimitedAccess,
  monthlyUsed,
  monthlyLimit,
  availableBalance,
  allowedEngines,
  engineRateRows,
  formatVfRatePerCharacter,
  formatCharsPerVf,
  usageTone,
  projectedUsage = 0,
  isProjectedUsageVisible = false,
}) => {
  const usagePercentage = hasUnlimitedAccess
    ? 0
    : Math.min(100, (monthlyUsed / monthlyLimit) * 100);

  return (
    <div className="space-y-3">
      {/* Prime Metric: Wallet & Balance */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
        <div
          className={`col-span-1 md:col-span-2 lg:col-span-3 relative overflow-hidden rounded-xl border p-3 transition-all hover:shadow-2xl ${cardInsetClass(isDarkUi)}`}
        >
          <div className="absolute -right-12 -top-12 h-24 w-24 rounded-full bg-cyan-500/10 blur-[45px] opacity-80" />
          <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/[0.03] to-transparent pointer-events-none" />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className={labelClass(isDarkUi)}>Spendable Now</div>
              <div
                className={`text-xl font-black tracking-tighter mt-1 ${isDarkUi ? "text-white" : "text-slate-900"}`}
              >
                {formatVfValue(availableBalance)}
              </div>
              <p
                className={`text-xs font-bold mt-1 opacity-50 max-w-sm leading-relaxed tracking-tight`}
              >
                Includes {formatNumber(stats.wallet?.monthlyFreeRemaining || 0)}{" "}
                free recurring credits allocated for this cycle.
              </p>
            </div>
            <div className="shrink-0 flex items-center justify-center h-10 w-10 rounded-full border border-cyan-500/20 relative shadow-inner">
              <div
                className="absolute inset-0 rounded-full border border-cyan-400/40 border-t-transparent animate-[spin_6s_linear_infinite]"
                style={{ borderRightColor: "transparent" }}
              />
              <Sparkles
                size={15}
                className="text-cyan-400 drop-shadow-[0_0_8px_rgba(34,211,238,0.4)]"
              />
            </div>
          </div>
        </div>

        {isProjectedUsageVisible && (
          <div
            className={`col-span-1 md:col-span-2 relative overflow-hidden rounded-xl border p-3 transition-all hover:shadow-2xl ${cardInsetClass(isDarkUi)} border-cyan-500/20`}
          >
            <div className="absolute -left-10 -bottom-10 h-28 w-24 rounded-full bg-cyan-500/10 blur-[35px]" />
            <div className="relative z-10">
              <div className={labelClass(isDarkUi)}>Projected Usage</div>
              <div
                className={`text-base font-black mt-1 tracking-tight ${isDarkUi ? "text-cyan-400" : "text-cyan-600"}`}
              >
                {formatNumber(projectedUsage)} VF
              </div>
              <div
                className={`mt-1.5 px-2 py-0.5 rounded-full bg-cyan-500/10 text-xs font-black uppercase tracking-widest text-cyan-500 inline-flex items-center gap-1.5 border border-cyan-500/10`}
              >
                <Sparkles size={11} /> Forecast
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <div className={`rounded-lg border p-3 ${cardInsetClass(isDarkUi)}`}>
          <div className={labelClass(isDarkUi)}>Monthly Quota</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span
              className={`text-base font-black ${isDarkUi ? "text-white" : "text-slate-900"}`}
            >
              {formatNumber(monthlyUsed)}
            </span>
            <span className={`text-xs font-bold opacity-40 mb-1`}>
              / {formatNumber(monthlyLimit)} VF
            </span>
          </div>
          <div className="mt-2 h-1 w-full rounded-full bg-slate-500/10 overflow-hidden">
            <div
              className={`h-full transition-all duration-1000 ease-out ${usageTone === "warning" ? "bg-amber-500" : "bg-cyan-500"}`}
              style={{ width: `${usagePercentage}%` }}
            />
          </div>
          <p
            className={`mt-1 text-xs font-bold uppercase tracking-wider opacity-40`}
          >
            {hasUnlimitedAccess
              ? "Unlimited tier"
              : `${Math.round(usagePercentage)}% used`}
          </p>
        </div>

        <MetricCard
          isDarkUi={isDarkUi}
          icon={SUMMARY_ICONS.currentPlan}
          eyebrow="Gen Limit"
          title={formatCompactNumber(
            summary.plan.maxCharsPerGeneration ||
              stats.limits?.maxCharsPerGeneration ||
              0,
          )}
          detail="Per request max."
        />

        <MetricCard
          isDarkUi={isDarkUi}
          icon={SUMMARY_ICONS.usage}
          eyebrow="History"
          title={`${formatNumber(Number(stats.vfUsage.lifetime?.totalVf || 0))} VF`}
          detail="Lifetime total."
        />
      </div>

      {/* Engine Economics Section */}
      <div className="space-y-2 pt-1">
        <div>
          <h3
            className={`text-xs font-black uppercase tracking-widest ${isDarkUi ? "text-white/40" : "text-slate-900/40"}`}
          >
            Economics
          </h3>
        </div>

        <div className="grid gap-1.5 md:grid-cols-2">
          {engineRateRows.map((row) => (
            <div
              key={row.engine}
              className={`group relative overflow-hidden rounded-lg border p-2 transition-all hover:border-cyan-500/30 ${cardInsetClass(isDarkUi)}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="p-1 rounded-lg bg-white/5 border border-white/5 group-hover:border-cyan-500/30 transition-colors shadow-inner">
                    <EngineLogo
                      engine={row.engine}
                      size="sm"
                      variant="ringed"
                    />
                  </div>
                  <div>
                    <div
                      className={`text-xs font-bold tracking-tight ${isDarkUi ? "text-white" : "text-slate-900"}`}
                    >
                      {getEngineDisplayName(row.engine)}
                    </div>
                    <div className="mt-0.5">
                      <StatusBadge
                        isDarkUi={isDarkUi}
                        tone={row.isAllowed ? "success" : "neutral"}
                        label={row.isAllowed ? "Active" : "Locked"}
                      />
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className={labelClass(isDarkUi)}>Rate</div>
                  <div
                    className={`text-xs font-black mt-0 ${isDarkUi ? "text-cyan-400" : "text-cyan-600"}`}
                  >
                    {formatVfRatePerCharacter(row.rate)}
                  </div>
                </div>
              </div>

              <div
                className={`mt-2 p-1.5 rounded border border-white/5 bg-black/10 text-xs font-bold tracking-wider flex justify-between items-center opacity-50`}
              >
                <span>{row.usageLabel}</span>
                <span>{formatCharsPerVf(row.rate)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
