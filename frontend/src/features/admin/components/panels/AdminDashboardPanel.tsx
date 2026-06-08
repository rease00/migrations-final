import React from 'react';
import { Shield } from 'lucide-react';
import { asNumber, formatDate } from '@/components/adminPanelHelpers';

export interface AdminDashboardPanelProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  dashboardSummary: any | null;
  supportQueues: any[];
  isLoadingDashboardSummary: boolean;
  isLoadingSupportQueues: boolean;
  onRefreshSupportQueues: () => void;
  onOpenSafety: () => void;
  onOpenRuntime: () => void;
}

export const AdminDashboardPanel: React.FC<AdminDashboardPanelProps> = ({
  dashboardSummary,
  supportQueues,
  isLoadingDashboardSummary,
  isLoadingSupportQueues,
  onOpenSafety,
  onOpenRuntime,
}) => {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
            <Shield size={16} className="text-indigo-600" />
            Solo Operator Today
          </div>
          <div className="mt-1 text-xs text-gray-500">
            Fast signal for health, spend, backlog, incidents, and risky changes.
          </div>
        </div>
        <div className={`rounded px-2 py-1 text-xs font-semibold ${
          dashboardSummary?.health?.status === 'critical'
            ? 'bg-red-100 text-red-700'
            : dashboardSummary?.health?.status === 'warning'
              ? 'bg-amber-100 text-amber-700'
              : 'bg-emerald-100 text-emerald-700'
        }`}>
          {isLoadingDashboardSummary ? 'Refreshing...' : String(dashboardSummary?.health?.status || 'ok').toUpperCase()}
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
          <div className="text-gray-500">Active incidents</div>
          <div className="mt-1 text-lg font-bold text-gray-900">{asNumber(dashboardSummary?.health?.activeIncidents).toLocaleString()}</div>
        </div>
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
          <div className="text-gray-500">Open alerts</div>
          <div className="mt-1 text-lg font-bold text-gray-900">{asNumber(dashboardSummary?.health?.openAlerts).toLocaleString()}</div>
        </div>
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
          <div className="text-gray-500">Support backlog</div>
          <div className="mt-1 text-lg font-bold text-gray-900">{asNumber(dashboardSummary?.health?.supportBacklog).toLocaleString()}</div>
        </div>
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
          <div className="text-gray-500">Month spend</div>
          <div className="mt-1 text-lg font-bold text-gray-900">INR {asNumber(dashboardSummary?.spending?.monthInr).toLocaleString()}</div>
        </div>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-[1.2fr_1fr]">
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="font-semibold text-gray-800">Incident and anomaly watch</div>
            <button
              onClick={() => { onOpenSafety(); }}
              className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700"
            >
              Open Safety
            </button>
          </div>
          <div className="space-y-2">
            {(dashboardSummary?.incidents || []).slice(0, 3).map((incident: any) => (
              <div key={incident.incidentId} className="rounded-lg border border-gray-200 bg-white p-2">
                <div className="font-semibold text-gray-800">{incident.title}</div>
                <div className="text-xs text-gray-500">{incident.severity} &bull; {incident.status}</div>
              </div>
            ))}
            {(dashboardSummary?.anomalies || []).slice(0, 3).map((anomaly: any) => (
              <div key={anomaly.id} className="rounded-lg border border-amber-200 bg-amber-50 p-2">
                <div className="font-semibold text-amber-800">{anomaly.title}</div>
                <div className="text-xs text-amber-700">{anomaly.detail}</div>
              </div>
            ))}
            {(dashboardSummary?.incidents || []).length === 0 && (dashboardSummary?.anomalies || []).length === 0 && (
              <div className="rounded-lg border border-gray-200 bg-white p-2 text-gray-500">No active incidents or anomalies right now.</div>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="font-semibold text-gray-800">Queues and recent risky actions</div>
            <button
              onClick={() => { onOpenRuntime(); }}
              className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700"
            >
              Open Runtime
            </button>
          </div>
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-gray-200 bg-white p-2">Critical: <strong>{asNumber(dashboardSummary?.support?.critical)}</strong></div>
              <div className="rounded-lg border border-gray-200 bg-white p-2">Blocked: <strong>{asNumber(dashboardSummary?.support?.blocked)}</strong></div>
              <div className="rounded-lg border border-gray-200 bg-white p-2">Incident-linked: <strong>{asNumber(dashboardSummary?.support?.incidentLinked)}</strong></div>
              <div className="rounded-lg border border-gray-200 bg-white p-2">Auto-handled: <strong>{asNumber(dashboardSummary?.support?.autoHandled)}</strong></div>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-2">
              <div className="mb-1 font-semibold text-gray-800">Queue preview</div>
              {isLoadingSupportQueues ? (
                <div className="text-xs text-gray-500">Refreshing queues...</div>
              ) : supportQueues.length > 0 ? (
                <div className="space-y-1">
                  {supportQueues.slice(0, 4).map((queue: any) => (
                    <div key={queue.queue} className="flex items-center justify-between gap-2 text-xs text-gray-600">
                      <span>{queue.queue}</span>
                      <strong>{asNumber(queue.count)}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-gray-500">No queue preview loaded.</div>
              )}
            </div>
            {(dashboardSummary?.recentRiskyActions || []).slice(0, 4).map((eventItem: any) => (
              <div key={String(eventItem.eventId || eventItem.sequence || eventItem.ts)} className="rounded-lg border border-gray-200 bg-white p-2">
                <div className="font-semibold text-gray-800">{eventItem.action}</div>
                <div className="text-xs text-gray-500">{eventItem.resourceType} &bull; {formatDate(eventItem.ts)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
