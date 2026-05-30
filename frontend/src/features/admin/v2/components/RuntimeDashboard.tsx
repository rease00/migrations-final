import React from 'react';
import { Activity, Key, RefreshCw, Loader2 } from 'lucide-react';
import { asNumber, formatDate } from '@/components/adminPanelHelpers';
import { sanitizeUiText } from '@/shared/ui/terminology';

interface RuntimeDashboardProps {
  runtimeSummary: any;
  isLoadingRuntimeSummary: boolean;
  onReloadSummary: () => void;
  canOpsRead: boolean;
  canOpsMutate: boolean;
  isLoadingGeminiPool: boolean;
  geminiWarnings: string[];
  geminiSlotSummary: { total: number; healthy: number; warnings: number; bad: number };
  geminiSlotStatus: any;
  geminiSlotRows: any[];
  geminiSlotTone: (slot: any) => 'ok' | 'warn' | 'bad' | 'neutral';
  opsTab: string;
  setOpsTab: (t: any) => void;
  opsTabIds: string[];
  opsTabLabels: Record<string, string>;
  isLoadingOps: boolean;
  voiceCloneProviderReady: boolean;
  voiceCloneProviderActive: string;
  voiceCloneProviderDefault: string;
  voiceCloneProviderInfo: any;
  voiceCloneProvider: any;
  opsUsage: any;
  opsQueue: any;
  opsApprovals: any;
  opsGuardian: any;
  lastRun: any;
  lastDailyDryRun: any;
  isDryRunningDailyReset: boolean;
  isExecutingDailyReset: boolean;
  onDryRunDailyReset: () => void;
  onExecuteDailyReset: () => void;
  canGuardianRead: boolean;
  canGuardianMutate: boolean;
  onRunGuardianAction: (action: string) => void;
  onReloadOps: () => void;
  isSaving: string;
}

export const RuntimeDashboard: React.FC<RuntimeDashboardProps> = ({
  runtimeSummary,
  isLoadingRuntimeSummary,
  onReloadSummary,
  canOpsRead,
  canOpsMutate,
  isLoadingGeminiPool,
  geminiWarnings,
  geminiSlotSummary,
  geminiSlotStatus,
  geminiSlotRows,
  geminiSlotTone,
  opsTab,
  setOpsTab,
  opsTabIds,
  opsTabLabels,
  isLoadingOps,
  voiceCloneProviderReady,
  voiceCloneProviderActive,
  voiceCloneProviderDefault,
  voiceCloneProviderInfo,
  voiceCloneProvider,
  opsUsage,
  opsQueue,
  opsApprovals,
  opsGuardian,
  lastRun,
  lastDailyDryRun,
  isDryRunningDailyReset,
  isExecutingDailyReset,
  onDryRunDailyReset,
  onExecuteDailyReset,
  canGuardianRead,
  canGuardianMutate,
  onRunGuardianAction,
  onReloadOps,
  isSaving,
}) => {
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
            <Activity size={16} className="text-indigo-600" />
            Runtime Summary
          </div>
          <button
            onClick={onReloadSummary}
            className="rounded border border-gray-200 px-2 py-1 text-[10px] font-semibold text-gray-700 hover:bg-gray-50"
          >
            {isLoadingRuntimeSummary ? 'Refreshing...' : 'Refresh Runtime'}
          </button>
        </div>
        <div className="grid gap-3 md:grid-cols-4 text-xs">
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="text-gray-500">Gemini pool</div>
            <div className="mt-1 text-lg font-bold text-gray-900">{String(runtimeSummary?.geminiPool?.status || 'ok')}</div>
          </div>
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="text-gray-500">Healthy slots</div>
            <div className="mt-1 text-lg font-bold text-gray-900">{asNumber(runtimeSummary?.geminiPool?.healthySlots).toLocaleString()}</div>
          </div>
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="text-gray-500">Queue pressure</div>
            <div className="mt-1 text-lg font-bold text-gray-900">{asNumber(runtimeSummary?.ttsQueue?.pressure).toLocaleString()}</div>
          </div>
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="text-gray-500">Voice clone</div>
            <div className="mt-1 text-lg font-bold text-gray-900">{String(runtimeSummary?.voiceCloneProvider?.provider || runtimeSummary?.voiceCloneProvider?.defaultProvider || 'unknown')}</div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
            <Key size={16} className="text-indigo-600" />
            GCP Slot Health
          </div>
        </div>
        {!canOpsRead ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">Missing `ops.read` permission.</div>
        ) : isLoadingGeminiPool ? (
          <div className="text-xs text-gray-500">Loading service-account slot status...</div>
        ) : (
          <div className="space-y-3 text-xs">
            {geminiWarnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-800">
                {geminiWarnings.map((warning, index) => (
                  <div key={`pool-warning-${index}`}>{sanitizeUiText(String(warning || ''))}</div>
                ))}
              </div>
            )}
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                <div className="mb-1 font-semibold text-gray-800">Slot Summary</div>
                <div>Total slots: <strong>{geminiSlotSummary.total}</strong></div>
                <div>Healthy: <strong>{geminiSlotSummary.healthy}</strong></div>
                <div>Warnings: <strong>{geminiSlotSummary.warnings}</strong></div>
                <div>Critical: <strong>{geminiSlotSummary.bad}</strong></div>
              </div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                <div className="mb-1 font-semibold text-gray-800">Backend Snapshot</div>
                <div>Slots: <strong>{Array.isArray(geminiSlotStatus?.backend?.slots) ? geminiSlotStatus.backend.slots.length : asNumber((geminiSlotStatus?.backend as any)?.slotCount)}</strong></div>
                <div>Last update: <strong>{formatDate(geminiSlotStatus?.backend?.lastCheckedAt || geminiSlotStatus?.backend?.updatedAt || geminiSlotStatus?.updatedAt || '')}</strong></div>
                <div>Status: <strong>{String(geminiSlotStatus?.backend?.ok === false ? 'degraded' : 'ok')}</strong></div>
              </div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                <div className="mb-1 font-semibold text-gray-800">Runtime Snapshot</div>
                <div>Slots: <strong>{Array.isArray(geminiSlotStatus?.runtime?.slots) ? geminiSlotStatus.runtime.slots.length : asNumber((geminiSlotStatus?.runtime as any)?.slotCount)}</strong></div>
                <div>Last update: <strong>{formatDate(geminiSlotStatus?.runtime?.lastCheckedAt || geminiSlotStatus?.runtime?.updatedAt || geminiSlotStatus?.updatedAt || '')}</strong></div>
                <div>Status: <strong>{String(geminiSlotStatus?.runtime?.ok === false ? 'degraded' : 'ok')}</strong></div>
              </div>
            </div>
            <div className="overflow-hidden rounded-xl border border-gray-100 bg-white">
              <table className="min-w-full text-[11px]">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-3 py-2 text-left">Slot</th>
                    <th className="px-3 py-2 text-left">Health</th>
                    <th className="px-3 py-2 text-left">Usage</th>
                    <th className="px-3 py-2 text-left">Last Used</th>
                    <th className="px-3 py-2 text-left">Quarantine</th>
                    <th className="px-3 py-2 text-left">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {geminiSlotRows.map((slot, index) => {
                    const tone = geminiSlotTone(slot);
                    const rowClass = tone === 'bad'
                      ? 'bg-red-50 text-red-800'
                      : tone === 'warn'
                        ? 'bg-amber-50 text-amber-800'
                        : tone === 'ok'
                          ? 'bg-emerald-50 text-emerald-800'
                          : '';
                    return (
                      <tr key={`${slot.slotId}-${index}`} className={`border-t border-gray-100 ${rowClass}`}>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-gray-900">{slot.label}</div>
                          <div className="text-[10px] text-gray-500">{slot.slotId}</div>
                        </td>
                        <td className="px-3 py-2">
                          <div>Status: <strong>{slot.status || 'unknown'}</strong></div>
                          <div>Healthy: <strong>{slot.healthy ? 'Yes' : 'No'}</strong></div>
                          <div>Reason: <strong>{slot.healthReason || '-'}</strong></div>
                          <div>In-flight: <strong>{slot.inFlight}</strong></div>
                        </td>
                        <td className="px-3 py-2">
                          <div>Requests: <strong>{slot.requests.toLocaleString()}</strong></div>
                          <div>Tokens: <strong>{slot.tokens.toLocaleString()}</strong></div>
                          <div>Failures: <strong>{slot.failures.toLocaleString()}</strong></div>
                        </td>
                        <td className="px-3 py-2">{formatDate(slot.lastUsedAt)}</td>
                        <td className="px-3 py-2">
                          <div>{slot.quarantinedUntil ? formatDate(slot.quarantinedUntil) : '-'}</div>
                          <div className="text-[10px] text-gray-500">{tone === 'bad' ? 'critical' : tone === 'warn' ? 'watch' : 'normal'}</div>
                        </td>
                        <td className="px-3 py-2">{slot.source || '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
            <Activity size={16} className="text-indigo-600" />
            Ops Details
          </div>
          <button onClick={onReloadOps} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50">
            <RefreshCw size={13} />
            Refresh
          </button>
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          {opsTabIds.map((tabId) => (
            <button
              key={tabId}
              onClick={() => setOpsTab(tabId)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${opsTab === tabId ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-gray-200 bg-white text-gray-700'}`}
            >
              {opsTabLabels[tabId] || tabId}
            </button>
          ))}
        </div>

        <div>
        {(opsTab === 'usage' || opsTab === 'tokens') && (!canOpsRead ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">Missing `ops.read` permission.</div> : (
          <div className="space-y-3 text-xs">
            {isLoadingOps ? <div className="text-gray-500">Loading ops telemetry...</div> : (
              <>
                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="font-semibold text-gray-800">Voice cloning runtime</div>
                    <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${voiceCloneProviderReady ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                      {voiceCloneProviderReady ? 'Ready' : 'Not ready'}
                    </span>
                  </div>
                  <div className="grid gap-2 md:grid-cols-5">
                    <div>Provider: <strong>{voiceCloneProviderActive}</strong></div>
                    <div>Default: <strong>{voiceCloneProviderDefault}</strong></div>
                    <div>Device: <strong>{String(voiceCloneProviderInfo?.device || voiceCloneProvider?.device || 'n/a')}</strong></div>
                    <div>GPU concurrency: <strong>{String(voiceCloneProvider?.runtimeGpuConcurrency || 0) || '0'} / {String(voiceCloneProvider?.expectedGpuConcurrency || 2)}</strong></div>
                    <div>Detail: <strong>{String(voiceCloneProviderInfo?.detail || voiceCloneProvider?.detail || 'n/a')}</strong></div>
                  </div>
                  <div className="mt-3 text-xs text-gray-500">
                    Modal is the only supported production VC runtime. Provider switching is disabled.
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Requests</div><div className="text-lg font-bold text-gray-900">{asNumber((opsUsage?.windows as any)?.total?.requests).toLocaleString()}</div></div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Queue depth</div><div className="text-lg font-bold text-gray-900">{asNumber((opsQueue?.queue as any)?.depth).toLocaleString()}</div></div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Pending approvals</div><div className="text-lg font-bold text-gray-900">{asNumber(opsApprovals?.count || opsGuardian?.pendingApprovalCount).toLocaleString()}</div></div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                  <div className="mb-1 font-semibold text-gray-800">Daily reset</div>
                  <div>Last run: <strong>{lastRun?.ranAt ? formatDate(lastRun.ranAt) : 'Never'}</strong></div>
                  <div>Dry run users: <strong>{asNumber(lastDailyDryRun?.usersAffected).toLocaleString()}</strong></div>
                  {canOpsMutate && (
                    <div className="mt-2 flex gap-2">
                      <button onClick={onDryRunDailyReset} className="rounded border border-gray-200 px-2 py-1 text-[10px] font-semibold text-gray-700 hover:bg-white">{isDryRunningDailyReset ? 'Running...' : 'Dry Run'}</button>
                      <button onClick={onExecuteDailyReset} className="rounded border border-red-200 bg-red-50 px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-100">{isExecutingDailyReset ? 'Running...' : 'Reset Daily'}</button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ))}

        {opsTab === 'guardian' && (!canGuardianRead ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">Missing `guardian.read` permission.</div> : (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="mb-1 font-semibold text-gray-800">Guardian status</div><div>Pending approvals: <strong>{asNumber(opsGuardian?.pendingApprovalCount)}</strong></div><div>Issues: <strong>{Array.isArray(opsGuardian?.issues) ? opsGuardian.issues.length : 0}</strong></div></div>
            {canGuardianMutate && (
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                <div className="mb-1 font-semibold text-gray-800">Guarded actions</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => onRunGuardianAction('refresh_gemini_pool')}
                    className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
                    disabled={Boolean(isSaving)}
                  >
                    Refresh Primary AI Pool
                  </button>
                  <button
                    onClick={() => onRunGuardianAction('enable_soft_shedding')}
                    className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-60"
                    disabled={Boolean(isSaving)}
                  >
                    Enable Soft Shedding
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        {/* Other tabs can be added here or kept minimal as per AdminPanel.tsx hidden logic */}
        </div>
      </section>
    </div>
  );
};
