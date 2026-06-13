import React from 'react';
import { Shield } from 'lucide-react';
import { asNumber, formatDate } from '@/components/adminPanelHelpers';

export interface AdminSafetyPanelProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  withSaving: (key: string, action: () => Promise<any>, fallback?: string) => Promise<any>;
  incidents: any[];
  isLoadingIncidents: boolean;
  featureFlags: any[];
  isLoadingFeatureFlags: boolean;
  automationRuns: any[];
  isLoadingAutomationRuns: boolean;
  moderationReports: any[];
  isLoadingModerationReports: boolean;
  onRefreshSafety: () => void;
  onPatchFeatureFlag: (key: string, enabled: boolean) => Promise<void>;
}

export const AdminSafetyPanel: React.FC<AdminSafetyPanelProps> = ({
  withSaving,
  incidents,
  isLoadingIncidents,
  featureFlags,
  isLoadingFeatureFlags,
  automationRuns,
  isLoadingAutomationRuns,
  moderationReports,
  isLoadingModerationReports,
  onRefreshSafety,
  onPatchFeatureFlag,
}) => {
  return (
    <section className="rounded-2xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-4 shadow-[var(--vf-shadow-soft)]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[color:var(--vf-text)]">
          <Shield size={16} className="text-[color:var(--vf-accent-primary)]" />
          Safety Center
        </div>
        <button
          onClick={() => { onRefreshSafety(); }}
          className="rounded border-[color:var(--vf-border)]/40 px-2 py-1 text-xs font-semibold text-[color:var(--vf-text)]"
        >
          {isLoadingIncidents || isLoadingFeatureFlags || isLoadingAutomationRuns || isLoadingModerationReports ? 'Refreshing...' : 'Refresh Safety'}
        </button>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3 text-xs">
          <div className="mb-2 font-semibold text-[color:var(--vf-text)]">Incidents and flags</div>
          <div className="space-y-2">
            {(incidents || []).slice(0, 4).map((incident: any) => (
              <div key={incident.incidentId} className="rounded-lg border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-2">
                <div className="font-semibold text-[color:var(--vf-text)]">{incident.title}</div>
                <div className="text-xs text-[color:var(--vf-text-muted)]">{incident.severity} &bull; {incident.status}</div>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2">
              {(featureFlags || []).slice(0, 4).map((flag: any) => (
                <button
                  key={flag.key}
                  onClick={() => {
                    void withSaving(`flag_${flag.key}`, async () => {
                      await onPatchFeatureFlag(flag.key, !flag.enabled);
                    }, 'Failed to update feature flag.');
                  }}
                  className={`rounded-lg border px-2 py-2 text-left text-xs font-semibold ${
                    flag.enabled ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] text-[color:var(--vf-text)]'
                  }`}
                >
                  {flag.key}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3 text-xs">
          <div className="mb-2 font-semibold text-[color:var(--vf-text)]">Automation and moderation</div>
          <div className="space-y-2">
            {(automationRuns || []).slice(0, 4).map((run: any) => (
              <div key={run.runId} className="rounded-lg border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-2">
                <div className="font-semibold text-[color:var(--vf-text)]">{run.feature}</div>
                <div className="text-xs text-[color:var(--vf-text-muted)]">{run.status} &bull; {run.model}</div>
              </div>
            ))}
            {(moderationReports || []).slice(0, 3).map((report: any) => (
              <div key={report.reportId} className="rounded-lg border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-2">
                <div className="font-semibold text-[color:var(--vf-text)]">{report.subjectType}: {report.reason}</div>
                <div className="text-xs text-[color:var(--vf-text-muted)]">{report.status}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
