import React from 'react';
import { Key, Loader2 } from 'lucide-react';
import { asNumber, formatDate } from '@/components/adminPanelHelpers';
import { sanitizeUiText } from '@/shared/ui/terminology';

export interface AdminGeminiSlotPanelProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  geminiSlotRows: any[];
  geminiSlotSummary: { total: number; healthy: number; warnings: number; bad: number };
  geminiWarnings: string[];
  geminiSlotStatus: any | null;
  isLoadingGeminiPool: boolean;
  canOpsRead: boolean;
}

export const AdminGeminiSlotPanel: React.FC<AdminGeminiSlotPanelProps> = ({
  geminiSlotRows,
  geminiSlotSummary,
  geminiWarnings,
  geminiSlotStatus,
  isLoadingGeminiPool,
  canOpsRead,
}) => {
  return (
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
        <div className="inline-flex items-center gap-2 text-xs text-gray-500">
          <Loader2 size={13} className="animate-spin" />
          Loading service-account slot status...
        </div>
      ) : (
        <div className="space-y-3 text-xs">
          {geminiWarnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-800">
              {geminiWarnings.map((warning: string, index: number) => (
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
              <div>Slots: <strong>{Array.isArray(geminiSlotStatus?.backend?.slots) ? geminiSlotStatus.backend.slots.length : asNumber((geminiSlotStatus?.backend as Record<string, unknown> | undefined)?.slotCount)}</strong></div>
              <div>Last update: <strong>{formatDate(geminiSlotStatus?.backend?.lastCheckedAt as string || geminiSlotStatus?.backend?.updatedAt as string || geminiSlotStatus?.updatedAt as string || '')}</strong></div>
              <div>Status: <strong>{String(geminiSlotStatus?.backend?.ok === false ? 'degraded' : 'ok')}</strong></div>
            </div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
              <div className="mb-1 font-semibold text-gray-800">Runtime Snapshot</div>
              <div>Slots: <strong>{Array.isArray(geminiSlotStatus?.runtime?.slots) ? geminiSlotStatus.runtime.slots.length : asNumber((geminiSlotStatus?.runtime as Record<string, unknown> | undefined)?.slotCount)}</strong></div>
              <div>Last update: <strong>{formatDate(geminiSlotStatus?.runtime?.lastCheckedAt as string || geminiSlotStatus?.runtime?.updatedAt as string || '')}</strong></div>
              <div>Status: <strong>{String(geminiSlotStatus?.runtime?.ok === false ? 'degraded' : 'ok')}</strong></div>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-gray-100 bg-white">
            <table className="min-w-full text-xs">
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
                {geminiSlotRows.map((slot: any, index: number) => {
                  const tone = slot._tone || 'neutral';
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
                        <div className="text-xs text-gray-500">{slot.slotId}</div>
                      </td>
                      <td className="px-3 py-2">
                        <div>Status: <strong>{slot.status || 'unknown'}</strong></div>
                        <div>Healthy: <strong>{slot.healthy ? 'Yes' : 'No'}</strong></div>
                        <div>In-flight: <strong>{slot.inFlight}</strong></div>
                      </td>
                      <td className="px-3 py-2">
                        <div>Requests: <strong>{slot.requests?.toLocaleString()}</strong></div>
                        <div>Tokens: <strong>{slot.tokens?.toLocaleString()}</strong></div>
                        <div>Failures: <strong>{slot.failures?.toLocaleString()}</strong></div>
                      </td>
                      <td className="px-3 py-2">{formatDate(slot.lastUsedAt)}</td>
                      <td className="px-3 py-2">
                        <div>{slot.quarantinedUntil ? formatDate(slot.quarantinedUntil) : '-'}</div>
                        <div className="text-xs text-gray-500">{tone === 'bad' ? 'critical' : tone === 'warn' ? 'watch' : 'normal'}</div>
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
  );
};
