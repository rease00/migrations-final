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
    <section className="rounded-2xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-4 shadow-[var(--vf-shadow-soft)]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[color:var(--vf-text)]">
          <Key size={16} className="text-[color:var(--vf-accent-primary)]" />
          GCP Slot Health
        </div>
      </div>
      {!canOpsRead ? (
        <div className="rounded-xl border border-[color:var(--vf-accent-warning)]/30 bg-[color:var(--vf-accent-warning)]/10 p-3 text-xs text-[color:var(--vf-accent-warning)]">Missing `ops.read` permission.</div>
      ) : isLoadingGeminiPool ? (
        <div className="inline-flex items-center gap-2 text-xs text-gray-500">
          <Loader2 size={13} className="animate-spin" />
          Loading service-account slot status...
        </div>
      ) : (
        <div className="space-y-3 text-xs">
          {geminiWarnings.length > 0 && (
            <div className="rounded-xl border border-[color:var(--vf-accent-warning)]/30 bg-[color:var(--vf-accent-warning)]/10 p-3 text-[color:var(--vf-accent-warning)]">
              {geminiWarnings.map((warning: string, index: number) => (
                <div key={`pool-warning-${index}`}>{sanitizeUiText(String(warning || ''))}</div>
              ))}
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-3">
              <div className="mb-1 font-semibold text-[color:var(--vf-text)]">Slot Summary</div>
              <div className="text-[color:var(--vf-text-muted)]">Total slots: <strong className="text-[color:var(--vf-text)]">{geminiSlotSummary.total}</strong></div>
              <div className="text-[color:var(--vf-text-muted)]">Healthy: <strong className="text-[color:var(--vf-accent-success)]">{geminiSlotSummary.healthy}</strong></div>
              <div className="text-[color:var(--vf-text-muted)]">Warnings: <strong className="text-[color:var(--vf-accent-warning)]">{geminiSlotSummary.warnings}</strong></div>
              <div className="text-[color:var(--vf-text-muted)]">Critical: <strong className="text-[color:var(--vf-accent-danger)]">{geminiSlotSummary.bad}</strong></div>
            </div>
            <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-3">
              <div className="mb-1 font-semibold text-[color:var(--vf-text)]">Backend Snapshot</div>
              <div className="text-[color:var(--vf-text-muted)]">Slots: <strong className="text-[color:var(--vf-text)]">{Array.isArray(geminiSlotStatus?.backend?.slots) ? geminiSlotStatus.backend.slots.length : asNumber((geminiSlotStatus?.backend as Record<string, unknown> | undefined)?.slotCount)}</strong></div>
              <div className="text-[color:var(--vf-text-muted)]">Last update: <strong className="text-[color:var(--vf-text)]">{formatDate(geminiSlotStatus?.backend?.lastCheckedAt as string || geminiSlotStatus?.backend?.updatedAt as string || geminiSlotStatus?.updatedAt as string || '')}</strong></div>
              <div className="text-[color:var(--vf-text-muted)]">Status: <strong className="text-[color:var(--vf-accent-success)]">{String(geminiSlotStatus?.backend?.ok === false ? 'degraded' : 'ok')}</strong></div>
            </div>
            <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-3">
              <div className="mb-1 font-semibold text-[color:var(--vf-text)]">Runtime Snapshot</div>
              <div className="text-[color:var(--vf-text-muted)]">Slots: <strong className="text-[color:var(--vf-text)]">{Array.isArray(geminiSlotStatus?.runtime?.slots) ? geminiSlotStatus.runtime.slots.length : asNumber((geminiSlotStatus?.runtime as Record<string, unknown> | undefined)?.slotCount)}</strong></div>
              <div className="text-[color:var(--vf-text-muted)]">Last update: <strong className="text-[color:var(--vf-text)]">{formatDate(geminiSlotStatus?.runtime?.lastCheckedAt as string || geminiSlotStatus?.runtime?.updatedAt as string || '')}</strong></div>
              <div className="text-[color:var(--vf-text-muted)]">Status: <strong className="text-[color:var(--vf-accent-success)]">{String(geminiSlotStatus?.runtime?.ok === false ? 'degraded' : 'ok')}</strong></div>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)]">
            <table className="min-w-full text-xs">
              <thead className="bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)]">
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
                    ? 'bg-[color:var(--vf-accent-danger)]/10 text-[color:var(--vf-accent-danger)]'
                    : tone === 'warn'
                      ? 'bg-[color:var(--vf-accent-warning)]/10 text-[color:var(--vf-accent-warning)]'
                      : tone === 'ok'
                        ? 'bg-[color:var(--vf-accent-success)]/10 text-[color:var(--vf-accent-success)]'
                        : '';
                  return (
                    <tr key={`${slot.slotId}-${index}`} className={`border-t border-[color:var(--vf-border)]/40 ${rowClass}`}>
                      <td className="px-3 py-2">
                        <div className="font-semibold text-[color:var(--vf-text)]">{slot.label}</div>
                        <div className="text-xs text-[color:var(--vf-text-muted)]">{slot.slotId}</div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="text-[color:var(--vf-text-muted)]">Status: <strong className="text-[color:var(--vf-text)]">{slot.status || 'unknown'}</strong></div>
                        <div className="text-[color:var(--vf-text-muted)]">Healthy: <strong className="text-[color:var(--vf-text)]">{slot.healthy ? 'Yes' : 'No'}</strong></div>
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
