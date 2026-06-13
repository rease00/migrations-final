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
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
          <Shield size={16} className="text-indigo-600" />
          Safety Center
        </div>
        <button
          onClick={() => { onRefreshSafety(); }}
          className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700"
        >
          {isLoadingIncidents || isLoadingFeatureFlags || isLoadingAutomationRuns || isLoadingModerationReports ? 'Refreshing...' : 'Refresh Safety'}
        </button>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
          <div className="mb-2 font-semibold text-gray-800">Incidents and flags</div>
          <div className="space-y-2">
            {(incidents || []).slice(0, 4).map((incident: any) => (
              <div key={incident.incidentId} className="rounded-lg border border-gray-200 bg-white p-2">
                <div className="font-semibold text-gray-800">{incident.title}</div>
                <div className="text-xs text-gray-500">{incident.severity} &bull; {incident.status}</div>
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
                    flag.enabled ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-gray-200 bg-white text-gray-700'
                  }`}
                >
                  {flag.key}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
          <div className="mb-2 font-semibold text-gray-800">Automation and moderation</div>
          <div className="space-y-2">
            {(automationRuns || []).slice(0, 4).map((run: any) => (
              <div key={run.runId} className="rounded-lg border border-gray-200 bg-white p-2">
                <div className="font-semibold text-gray-800">{run.feature}</div>
                <div className="text-xs text-gray-500">{run.status} &bull; {run.model}</div>
              </div>
            ))}
            {(moderationReports || []).slice(0, 3).map((report: any) => (
              <div key={report.reportId} className="rounded-lg border border-gray-200 bg-white p-2">
                <div className="font-semibold text-gray-800">{report.subjectType}: {report.reason}</div>
                <div className="text-xs text-gray-500">{report.status}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
