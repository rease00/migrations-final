import React, { useState, useCallback } from 'react';
import { Activity, Shield, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';
import { AdminDashboardPanel } from '../components/panels/AdminDashboardPanel';
import { fetchAdminDashboardSummary, fetchAdminSupportQueues } from '@/services/adminService';
import { formatDate, asNumber } from '@/components/adminPanelHelpers';

interface AdminDashboardPageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  onNavigateSafety: () => void;
  onNavigateRuntime: () => void;
}

const StatusDot: React.FC<{ status: 'ok' | 'warning' | 'critical' | 'unknown' }> = ({ status }) => {
  const colors = {
    ok: 'bg-emerald-400',
    warning: 'bg-amber-400',
    critical: 'bg-red-400',
    unknown: 'bg-gray-300',
  };
  return <span className={`inline-block h-2 w-2 rounded-full ${colors[status] || colors.unknown}`} />;
};

const SystemHealthTimeline: React.FC<{ summary: any | null; isLoading: boolean }> = ({ summary, isLoading }) => {
  if (isLoading) {
    return (
      <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
        <div className="mb-2 text-xs font-semibold text-gray-700">System Health</div>
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <Activity size={13} className="animate-pulse" />
          Loading health status...
        </div>
      </div>
    );
  }

  const health = summary?.health;
  const incidents = summary?.incidents || [];
  const status: 'ok' | 'warning' | 'critical' | 'unknown' =
    health?.status === 'critical' ? 'critical'
    : health?.status === 'warning' ? 'warning'
    : health?.status === 'ok' ? 'ok'
    : 'unknown';

  const recentRiskyActions = summary?.recentRiskyActions || [];

  return (
    <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-gray-700">
          <Activity size={13} className="text-indigo-500" />
          System Health
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <StatusDot status={status} />
          <span className="font-medium text-gray-700">{String(status).toUpperCase()}</span>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-lg border border-gray-200 bg-white p-2">
          <div className="text-gray-500">Active incidents</div>
          <div className="mt-0.5 flex items-center gap-1 font-semibold text-gray-800">
            {asNumber(health?.activeIncidents) > 0 ? <AlertTriangle size={12} className="text-amber-500" /> : <CheckCircle size={12} className="text-emerald-500" />}
            {asNumber(health?.activeIncidents)}
          </div>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-2">
          <div className="text-gray-500">Open alerts</div>
          <div className="mt-0.5 font-semibold text-gray-800">{asNumber(health?.openAlerts)}</div>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-2">
          <div className="text-gray-500">Backlog</div>
          <div className="mt-0.5 font-semibold text-gray-800">{asNumber(health?.supportBacklog)}</div>
        </div>
      </div>
      {incidents.length > 0 && (
        <div className="mt-2">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Recent incidents</div>
          <div className="space-y-1">
            {incidents.slice(0, 3).map((inc: any) => (
              <div key={inc.incidentId || inc.id} className="flex items-center gap-2 rounded border border-red-100 bg-red-50/50 px-2 py-1 text-xs">
                <XCircle size={11} className="shrink-0 text-red-400" />
                <span className="text-gray-700">{inc.title || 'Incident'}</span>
                <span className="ml-auto text-[10px] text-gray-400">{formatDate(inc.timestamp || inc.ts || inc.createdAt)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {recentRiskyActions.length > 0 && (
        <div className="mt-2">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Recent risky actions</div>
          <div className="space-y-1">
            {recentRiskyActions.slice(0, 3).map((action: any, i: number) => (
              <div key={`risky-${i}`} className="flex items-center gap-2 rounded border border-amber-100 bg-amber-50/50 px-2 py-1 text-xs">
                <AlertTriangle size={11} className="shrink-0 text-amber-400" />
                <span className="text-gray-700">{action.action || action.title}</span>
                <span className="ml-auto text-[10px] text-gray-400">{formatDate(action.ts)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {!incidents.length && !recentRiskyActions.length && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-emerald-100 bg-emerald-50/50 px-2 py-2 text-xs text-emerald-700">
          <CheckCircle size={12} />
          All systems nominal
        </div>
      )}
    </div>
  );
};

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  adminApiBaseUrl,
  onToast,
  onNavigateSafety,
  onNavigateRuntime,
}) => {
  const [dashboardSummary, setDashboardSummary] = useState<any | null>(null);
  const [supportQueues, setSupportQueues] = useState<any[]>([]);
  const [isLoadingDashboardSummary, setIsLoadingDashboardSummary] = useState(false);
  const [isLoadingSupportQueues, setIsLoadingSupportQueues] = useState(false);

  const reloadDashboardSummarySafely = useCallback(async () => {
    setIsLoadingDashboardSummary(true);
    try {
      const data = await fetchAdminDashboardSummary(adminApiBaseUrl);
      setDashboardSummary(data);
    } catch {
      onToast('Failed to load dashboard statistics.', 'error');
    } finally {
      setIsLoadingDashboardSummary(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const reloadSupportQueuesSafely = useCallback(async () => {
    setIsLoadingSupportQueues(true);
    try {
      const items = await fetchAdminSupportQueues(adminApiBaseUrl);
      setSupportQueues(items);
    } catch {
      onToast('Failed to load support queues.', 'error');
    } finally {
      setIsLoadingSupportQueues(false);
    }
  }, [adminApiBaseUrl, onToast]);

  React.useEffect(() => {
    void reloadDashboardSummarySafely();
    void reloadSupportQueuesSafely();
  }, [reloadDashboardSummarySafely, reloadSupportQueuesSafely]);

  return (
    <div className="space-y-3">
      <SystemHealthTimeline summary={dashboardSummary} isLoading={isLoadingDashboardSummary} />
      <AdminDashboardPanel
        adminApiBaseUrl={adminApiBaseUrl}
        onToast={onToast}
        dashboardSummary={dashboardSummary}
        supportQueues={supportQueues}
        isLoadingDashboardSummary={isLoadingDashboardSummary}
        isLoadingSupportQueues={isLoadingSupportQueues}
        onRefreshSupportQueues={() => { void reloadSupportQueuesSafely(); }}
        onOpenSafety={onNavigateSafety}
        onOpenRuntime={onNavigateRuntime}
      />
    </div>
  );
};
