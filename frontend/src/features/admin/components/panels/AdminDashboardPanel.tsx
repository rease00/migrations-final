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
  return <span className={`inline-block h-1 w-1 rounded-full ${colors[status] || 'bg-gray-400'}`} />;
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
      <div className="flex items-center gap-1.5 rounded-lg border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1.5 text-[10px] text-[color:var(--vf-text-muted)]">
        <AlertTriangle size={10} className="shrink-0 text-[color:var(--vf-accent-warning)]" />
        Unable to load dashboard.
      </div>
    );
  }

  return (
    <div className="space-y-0.5 p-1">
      {/* KPI Strip — compact row */}
      <div className="grid grid-cols-4 gap-px">
        {[
          { label: 'Users', value: asNumber(dashboardSummary?.metrics?.totalUsers).toLocaleString() },
          { label: 'Spend', value: `₹${asNumber(dashboardSummary?.spending?.monthInr).toLocaleString()}` },
          { label: 'Backlog', value: asNumber(health.supportBacklog).toLocaleString() },
          { label: 'Status', value: String(status).toUpperCase(), dot: status },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-[color:var(--vf-surface)] px-1.5 py-1 text-center">
            <div className="text-[8px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">{kpi.label}</div>
            <div className="flex items-center justify-center gap-0.5 text-xs font-bold text-[color:var(--vf-text)]">
              {'dot' in kpi ? <StatusDot status={kpi.dot!} /> : null}
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Bottom row — incidents + queues */}
      <div className="grid grid-cols-2 gap-px">
        <div className="bg-[color:var(--vf-surface)] px-1.5 py-1">
          <div className="flex items-center justify-between mb-0.5">
            <span className="flex items-center gap-0.5 text-[9px] font-semibold text-[color:var(--vf-text)]">
              <Activity size={8} className="text-[color:var(--vf-accent-primary)]" /> Incidents
            </span>
            <button onClick={onOpenSafety} className="text-[8px] text-[color:var(--vf-accent-primary)] hover:underline">Open</button>
          </div>
          {incidents.length > 0 ? incidents.slice(0, 1).map((inc: any) => (
            <div key={inc.incidentId} className="flex items-center gap-1 rounded border border-[color:var(--vf-accent-danger)]/20 bg-[color:var(--vf-accent-danger)]/5 px-1.5 py-0.5 text-[9px]">
              <AlertTriangle size={8} className="shrink-0 text-[color:var(--vf-accent-danger)]" />
              <span className="font-medium text-[color:var(--vf-text)] truncate">{inc.title}</span>
            </div>
          )) : (
            <div className="flex items-center gap-0.5 text-[9px] text-[color:var(--vf-text-muted)]">
              <CheckCircle size={8} className="text-[color:var(--vf-accent-success)]" />
              All clear
            </div>
          )}
        </div>

        <div className="bg-[color:var(--vf-surface)] px-1.5 py-1">
          <div className="flex items-center justify-between mb-0.5">
            <span className="flex items-center gap-0.5 text-[9px] font-semibold text-[color:var(--vf-text)]">
              <Shield size={8} className="text-[color:var(--vf-accent-primary)]" /> Queues
            </span>
            <button onClick={onOpenRuntime} className="text-[8px] text-[color:var(--vf-accent-primary)] hover:underline">Open</button>
          </div>
          <div className="grid grid-cols-4 gap-px">
            {[
              { label: 'Crit', value: asNumber(dashboardSummary?.support?.critical) },
              { label: 'Block', value: asNumber(dashboardSummary?.support?.blocked) },
              { label: 'Link', value: asNumber(dashboardSummary?.support?.incidentLinked) },
              { label: 'Auto', value: asNumber(dashboardSummary?.support?.autoHandled) },
            ].map((q) => (
              <div key={q.label} className="text-center bg-[color:var(--vf-surface-elevated)]/50 py-0.5">
                <div className="text-xs font-bold text-[color:var(--vf-text)]">{q.value}</div>
                <div className="text-[7px] font-semibold uppercase text-[color:var(--vf-text-muted)]">{q.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
