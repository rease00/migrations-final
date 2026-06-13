import React from 'react';
import { Activity, Shield, AlertTriangle, CheckCircle } from 'lucide-react';
import { asNumber } from '@/components/adminPanelHelpers';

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

const StatusDot: React.FC<{ status: string }> = ({ status }) => {
  const colors: Record<string, string> = {
    ok: 'bg-emerald-400',
    warning: 'bg-amber-400',
    critical: 'bg-red-400',
  };
  return <span className={`inline-block h-1.5 w-1.5 rounded-full ${colors[status] || 'bg-gray-400'}`} />;
};

export const AdminDashboardPanel: React.FC<AdminDashboardPanelProps> = ({
  dashboardSummary,
  isLoadingDashboardSummary,
  onOpenSafety,
  onOpenRuntime,
}) => {
  const health = dashboardSummary?.health || {};
  const status: string = health.status || (dashboardSummary ? 'ok' : 'loading');
  const incidents = dashboardSummary?.incidents || [];
  const anomalies = dashboardSummary?.anomalies || [];

  if (!dashboardSummary && !isLoadingDashboardSummary) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-4 py-3 text-xs text-[color:var(--vf-text-muted)]">
        <AlertTriangle size={13} className="shrink-0 text-[color:var(--vf-accent-warning)]" />
        Unable to load dashboard.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* KPI Strip — compact 4-column metric row */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: 'Users', value: asNumber(dashboardSummary?.metrics?.totalUsers).toLocaleString() },
          { label: 'Spend', value: `₹${asNumber(dashboardSummary?.spending?.monthInr).toLocaleString()}` },
          { label: 'Backlog', value: asNumber(health.supportBacklog).toLocaleString() },
          { label: 'Status', value: String(status).toUpperCase(), dot: status },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-elevated)] px-3 py-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">{kpi.label}</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-base font-bold text-[color:var(--vf-text)]">
              {'dot' in kpi ? <StatusDot status={kpi.dot!} /> : null}
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Bottom row — incidents + queues side by side */}
      <div className="grid grid-cols-2 gap-3">
        {/* Incidents */}
        <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[color:var(--vf-text)]">
              <Activity size={12} className="text-[color:var(--vf-accent-primary)]" />
              Incidents
            </div>
            <button onClick={onOpenSafety} className="text-[10px] font-semibold text-[color:var(--vf-accent-primary)] hover:underline">Open Safety</button>
          </div>
          {incidents.length > 0 ? incidents.slice(0, 2).map((inc: any) => (
            <div key={inc.incidentId} className="mb-1 flex items-center gap-2 rounded-lg border border-[color:var(--vf-accent-danger)]/20 bg-[color:var(--vf-accent-danger)]/5 px-2.5 py-1.5 text-xs">
              <AlertTriangle size={11} className="shrink-0 text-[color:var(--vf-accent-danger)]" />
              <span className="font-medium text-[color:var(--vf-text)]">{inc.title}</span>
            </div>
          )) : anomalies.length > 0 ? anomalies.slice(0, 2).map((a: any) => (
            <div key={a.id} className="mb-1 flex items-center gap-2 rounded-lg border border-[color:var(--vf-accent-warning)]/20 bg-[color:var(--vf-accent-warning)]/5 px-2.5 py-1.5 text-xs">
              <AlertTriangle size={11} className="shrink-0 text-[color:var(--vf-accent-warning)]" />
              <span className="font-medium text-[color:var(--vf-text)]">{a.title}</span>
            </div>
          )) : (
            <div className="flex items-center gap-1.5 text-xs text-[color:var(--vf-text-muted)]">
              <CheckCircle size={11} className="text-[color:var(--vf-accent-success)]" />
              All clear
            </div>
          )}
        </div>

        {/* Queues */}
        <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[color:var(--vf-text)]">
              <Shield size={12} className="text-[color:var(--vf-accent-primary)]" />
              Queues
            </div>
            <button onClick={onOpenRuntime} className="text-[10px] font-semibold text-[color:var(--vf-accent-primary)] hover:underline">Open Runtime</button>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { label: 'Critical', value: asNumber(dashboardSummary?.support?.critical) },
              { label: 'Blocked', value: asNumber(dashboardSummary?.support?.blocked) },
              { label: 'Linked', value: asNumber(dashboardSummary?.support?.incidentLinked) },
              { label: 'Auto', value: asNumber(dashboardSummary?.support?.autoHandled) },
            ].map((q) => (
              <div key={q.label} className="rounded-lg bg-[color:var(--vf-surface-elevated)] px-2 py-1.5 text-center">
                <div className="text-[18px] font-bold text-[color:var(--vf-text)]">{q.value}</div>
                <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">{q.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
