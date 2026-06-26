/**
 * AdminSystemHealthPage.tsx
 *
 * System Health dashboard — component status checks, KV/R2/Queue status,
 * cache invalidation buttons, cron run history, and feature flag toggles.
 */

import React, { useState, useCallback, useEffect } from 'react';
import { useAdminPermissions } from '../context/AdminPermissionContext';
import {
  fetchAdminSystemHealth,
  fetchAdminFeatureFlagsList as fetchAdminFeatureFlags,
  toggleAdminFeatureFlag,
  invalidateAdminSystemCache,
  fetchAdminCronJobHistory,
  fetchAdminSystemDetailedMetrics,
} from '@/services/adminService';
import { formatDate } from '@/components/adminPanelHelpers';

interface AdminSystemHealthPageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

const ComponentStatusBadge: React.FC<{ status: string; label?: string }> = ({ status, label }) => {
  const colorMap: Record<string, string> = {
    ok: 'bg-green-500/20 text-green-500 border-green-500/30',
    warn: 'bg-amber-500/20 text-amber-500 border-amber-500/30',
    error: 'bg-red-500/20 text-red-500 border-red-500/30',
    unknown: 'bg-gray-500/20 text-gray-500 border-gray-500/30',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${colorMap[status] || colorMap.unknown}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${
        status === 'ok' ? 'bg-green-500'
        : status === 'warn' ? 'bg-amber-500'
        : status === 'error' ? 'bg-red-500'
        : 'bg-gray-500'
      }`} />
      {label || status}
    </span>
  );
};

export const AdminSystemHealthPage: React.FC<AdminSystemHealthPageProps> = ({
  adminApiBaseUrl,
  onToast,
}) => {
  const perms = useAdminPermissions();
  const [healthView, setHealthView] = useState<'dashboard' | 'flags' | 'cron' | 'metrics'>('dashboard');

  // System health
  const [components, setComponents] = useState<any[]>([]);
  const [isLoadingHealth, setIsLoadingHealth] = useState(false);
  const [cacheResult, setCacheResult] = useState<any | null>(null);

  // Feature flags
  const [featureFlags, setFeatureFlags] = useState<any[]>([]);
  const [isLoadingFlags, setIsLoadingFlags] = useState(false);

  // Cron jobs
  const [cronJobs, setCronJobs] = useState<any[]>([]);
  const [isLoadingCron, setIsLoadingCron] = useState(false);

  // Detailed metrics
  const [detailedMetrics, setDetailedMetrics] = useState<any | null>(null);
  const [isLoadingMetrics, setIsLoadingMetrics] = useState(false);

  const reloadHealth = useCallback(async () => {
    setIsLoadingHealth(true);
    try {
      const items = await fetchAdminSystemHealth(adminApiBaseUrl);
      setComponents(items);
    } catch {
      onToast('Failed to load system health.', 'error');
    } finally {
      setIsLoadingHealth(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const reloadFlags = useCallback(async () => {
    setIsLoadingFlags(true);
    try {
      const items = await fetchAdminFeatureFlags(adminApiBaseUrl);
      setFeatureFlags(items);
    } catch {
      onToast('Failed to load feature flags.', 'error');
    } finally {
      setIsLoadingFlags(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const reloadCron = useCallback(async () => {
    setIsLoadingCron(true);
    try {
      const items = await fetchAdminCronJobHistory(adminApiBaseUrl, 100);
      setCronJobs(items);
    } catch {
      onToast('Failed to load cron jobs.', 'error');
    } finally {
      setIsLoadingCron(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const reloadDetailedMetrics = useCallback(async () => {
    setIsLoadingMetrics(true);
    try {
      const data = await fetchAdminSystemDetailedMetrics(adminApiBaseUrl);
      setDetailedMetrics(data);
    } catch {
      onToast('Failed to load detailed metrics.', 'error');
    } finally {
      setIsLoadingMetrics(false);
    }
  }, [adminApiBaseUrl, onToast]);

  useEffect(() => {
    void reloadHealth();
    void reloadFlags();
    void reloadCron();
  }, [reloadHealth, reloadFlags, reloadCron]);

  const handleToggleFlag = async (key: string, enabled: boolean) => {
    await perms.withSaving(`flag_${key}`, async () => {
      await toggleAdminFeatureFlag(adminApiBaseUrl, key, !enabled, featureFlags.find(f => f.key === key)?.description);
      setFeatureFlags((prev) => prev.map((f) => (f.key === key ? { ...f, enabled: !enabled } : f)));
      onToast(`Feature flag "${key}" set to ${!enabled}.`, 'success');
    });
  };

  const handleCacheInvalidate = async () => {
    await perms.withSaving('cache_invalidate', async () => {
      const result = await invalidateAdminSystemCache(adminApiBaseUrl);
      setCacheResult(result);
      onToast('Cache invalidated.', 'success');
    });
  };

  const overallStatus = components.length > 0
    ? components.some(c => c.status === 'error') ? 'error'
      : components.some(c => c.status === 'warn') ? 'warn'
      : 'ok'
    : 'unknown';

  return (
    <section className="rounded-2xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-4 shadow-[var(--vf-shadow-soft)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-[color:var(--vf-text)]">
            System Health
            <ComponentStatusBadge status={overallStatus} label={overallStatus.toUpperCase()} />
          </div>
          <p className="mt-1 text-xs text-[color:var(--vf-text-muted)]">
            Component status, feature flags, and cron job monitoring.
          </p>
        </div>
        <button
          onClick={() => { void reloadHealth(); void reloadFlags(); void reloadCron(); void reloadDetailedMetrics(); }}
          className="rounded border-[color:var(--vf-border)]/40 px-2.5 py-1.5 text-xs font-semibold text-[color:var(--vf-text)]"
        >
          Refresh All
        </button>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {([
          ['dashboard', 'Dashboard'],
          ['flags', 'Feature Flags'],
          ['cron', 'Cron Jobs'],
          ['metrics', 'Metrics'],
        ] as const).map(([tabId, label]) => (
          <button
            key={tabId}
            onClick={() => { setHealthView(tabId); if (tabId === 'metrics') void reloadDetailedMetrics(); }}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
              healthView === tabId
                ? 'border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)]'
                : 'border-[color:var(--vf-border)]/40 text-[color:var(--vf-text)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Health Dashboard */}
      {healthView === 'dashboard' && (
        <div className="space-y-4">
          {isLoadingHealth ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">Loading system health...</div>
          ) : components.length === 0 ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">No health data available.</div>
          ) : (
            <>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {components.map((comp: any, i: number) => (
                  <div
                    key={comp.component || i}
                    className={`rounded-xl border p-4 ${
                      comp.status === 'ok'
                        ? 'border-green-500/20 bg-green-500/5'
                        : comp.status === 'warn'
                        ? 'border-amber-500/20 bg-amber-500/5'
                        : comp.status === 'error'
                        ? 'border-red-500/20 bg-red-500/5'
                        : 'border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[color:var(--vf-text)] uppercase">{comp.component}</span>
                      <ComponentStatusBadge status={comp.status} />
                    </div>
                    <div className="mt-2 text-[10px] text-[color:var(--vf-text-muted)]">{comp.message || '-'}</div>
                    <div className="mt-1 text-[9px] text-[color:var(--vf-text-muted)]">
                      {comp.latencyMs != null && `Latency: ${comp.latencyMs}ms | `}
                      Checked: {comp.lastChecked ? formatDate(comp.lastChecked) : '-'}
                    </div>
                  </div>
                ))}
              </div>

              {/* Cache invalidation */}
              <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-[color:var(--vf-text)]">Cache Invalidation</div>
                    <div className="mt-0.5 text-[10px] text-[color:var(--vf-text-muted)]">Invalidate KV admin caches</div>
                  </div>
                  <button
                    onClick={handleCacheInvalidate}
                    className="rounded bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-500"
                  >
                    Invalidate Cache
                  </button>
                </div>
                {cacheResult && (
                  <div className="mt-2 rounded bg-green-500/10 px-3 py-2 text-[10px] text-green-500">
                    Cleared: {cacheResult.clearedKeys?.join(', ')}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Feature Flags */}
      {healthView === 'flags' && (
        <div className="space-y-3">
          {isLoadingFlags ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">Loading feature flags...</div>
          ) : featureFlags.length === 0 ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">No feature flags configured.</div>
          ) : (
            <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
              {featureFlags.map((flag) => (
                <div
                  key={flag.key}
                  className="flex items-center justify-between rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[color:var(--vf-text)]">{flag.key}</div>
                    <div className="mt-0.5 text-[9px] text-[color:var(--vf-text-muted)] truncate">{flag.description}</div>
                  </div>
                  <button
                    onClick={() => { void handleToggleFlag(flag.key, flag.enabled); }}
                    className={`ml-2 rounded-full px-2.5 py-1 text-[9px] font-semibold transition-colors ${
                      flag.enabled
                        ? 'bg-green-500/20 text-green-500 hover:bg-green-500/30'
                        : 'bg-gray-500/20 text-gray-500 hover:bg-gray-500/30'
                    }`}
                  >
                    {flag.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Cron Jobs */}
      {healthView === 'cron' && (
        <div className="space-y-3">
          {isLoadingCron ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">Loading cron job history...</div>
          ) : cronJobs.length === 0 ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">No cron job runs recorded.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[color:var(--vf-border)]/20 text-[color:var(--vf-text-muted)]">
                    <th className="px-2 py-1.5 text-left font-semibold">Task ID</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Run ID</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Status</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Started</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Completed</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Logs</th>
                  </tr>
                </thead>
                <tbody>
                  {cronJobs.map((job: any) => (
                    <tr key={job.runId || job.id} className="border-b border-[color:var(--vf-border)]/10 hover:bg-[color:var(--vf-surface-soft)]/50">
                      <td className="px-2 py-1.5 font-mono text-[10px]">{job.taskId?.slice(0, 16) || '-'}</td>
                      <td className="px-2 py-1.5 font-mono text-[10px]">{job.runId?.slice(0, 12) || job.id?.slice(0, 12)}</td>
                      <td className="px-2 py-1.5">
                        <ComponentStatusBadge status={job.status === 'success' ? 'ok' : job.status === 'failed' ? 'error' : 'warn'} label={job.status} />
                      </td>
                      <td className="px-2 py-1.5 text-[10px]">{job.startedAt ? formatDate(job.startedAt) : '-'}</td>
                      <td className="px-2 py-1.5 text-[10px]">{job.completedAt ? formatDate(job.completedAt) : '-'}</td>
                      <td className="px-2 py-1.5 text-[10px] text-[color:var(--vf-text-muted)] truncate max-w-[150px]">{job.logs || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Detailed Metrics */}
      {healthView === 'metrics' && (
        <div className="space-y-4">
          {isLoadingMetrics ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">Loading detailed metrics...</div>
          ) : detailedMetrics ? (
            <>
              {/* Cloudflare Workers */}
              <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
                <div className="mb-3 text-xs font-bold text-[color:var(--vf-text)] uppercase">Cloudflare Workers</div>
                <div className="grid gap-3 md:grid-cols-3">
                  <div>
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">CPU Time</div>
                    <div className={`mt-1 text-sm font-bold ${detailedMetrics.workers.cpuMs >= 2000 ? 'text-red-500' : detailedMetrics.workers.cpuMs >= 500 ? 'text-amber-500' : 'text-green-500'}`}>
                      {detailedMetrics.workers.cpuMs} ms
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Request Count</div>
                    <div className="mt-1 text-sm font-bold text-[color:var(--vf-text)]">{detailedMetrics.workers.requestCount.toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Error Rate</div>
                    <div className={`mt-1 text-sm font-bold ${detailedMetrics.workers.errorRate >= 0.05 ? 'text-red-500' : detailedMetrics.workers.errorRate >= 0.01 ? 'text-amber-500' : 'text-green-500'}`}>
                      {(detailedMetrics.workers.errorRate * 100).toFixed(2)}%
                    </div>
                  </div>
                </div>
              </div>

              {/* R2 Storage */}
              <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
                <div className="mb-3 text-xs font-bold text-[color:var(--vf-text)] uppercase">R2 Storage</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[color:var(--vf-border)]/20 text-[color:var(--vf-text-muted)]">
                        <th className="px-2 py-1.5 text-left font-semibold">Bucket</th>
                        <th className="px-2 py-1.5 text-right font-semibold">Bytes Used</th>
                        <th className="px-2 py-1.5 text-right font-semibold">Class A Ops</th>
                        <th className="px-2 py-1.5 text-right font-semibold">Class B Ops</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailedMetrics.r2?.map((b: any, i: number) => {
                        const fmt = (bytes: number) => {
                          if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
                          if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
                          if (bytes >= 1e3) return `${(bytes / 1e3).toFixed(1)} KB`;
                          return `${bytes} B`;
                        };
                        return (
                          <tr key={b.bucket || i} className="border-b border-[color:var(--vf-border)]/10 hover:bg-[color:var(--vf-surface-soft)]/50">
                            <td className="px-2 py-1.5 font-semibold">{b.bucket}</td>
                            <td className="px-2 py-1.5 text-right font-mono text-[10px]">{fmt(b.bytesUsed)}</td>
                            <td className="px-2 py-1.5 text-right font-mono text-[10px]">{b.classAOps?.toLocaleString()}</td>
                            <td className="px-2 py-1.5 text-right font-mono text-[10px]">{b.classBOps?.toLocaleString()}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Database grid */}
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
                  <div className="mb-2 text-xs font-bold text-[color:var(--vf-text)] uppercase">Turso</div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[color:var(--vf-text-muted)]">Row Reads (24h)</span>
                      <span className="font-semibold text-[color:var(--vf-text)]">{detailedMetrics.turso?.rowReads?.toLocaleString() || 0}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[color:var(--vf-text-muted)]">Row Writes (24h)</span>
                      <span className="font-semibold text-[color:var(--vf-text)]">{detailedMetrics.turso?.rowWrites?.toLocaleString() || 0}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[color:var(--vf-text-muted)]">Active Connections</span>
                      <span className="font-semibold text-[color:var(--vf-text)]">{detailedMetrics.turso?.activeConnections || 0}</span>
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
                  <div className="mb-2 text-xs font-bold text-[color:var(--vf-text)] uppercase">D1</div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[color:var(--vf-text-muted)]">Row Reads (24h)</span>
                      <span className="font-semibold text-[color:var(--vf-text)]">{detailedMetrics.d1?.rowReads?.toLocaleString() || 0}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[color:var(--vf-text-muted)]">Row Writes (24h)</span>
                      <span className="font-semibold text-[color:var(--vf-text)]">{detailedMetrics.d1?.rowWrites?.toLocaleString() || 0}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[color:var(--vf-text-muted)]">Storage</span>
                      <span className="font-semibold text-[color:var(--vf-text)]">
                        {detailedMetrics.d1?.storageBytes ? `${(detailedMetrics.d1.storageBytes / 1e9).toFixed(2)} GB` : '0 B'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Gemini API */}
              <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
                <div className="mb-3 text-xs font-bold text-[color:var(--vf-text)] uppercase">Gemini API — {detailedMetrics.gemini?.region || 'us-central1'}</div>
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Quota Used</div>
                    <div className="mt-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className={detailedMetrics.gemini?.quotaUsedPct >= 80 ? 'text-red-500 font-bold' : detailedMetrics.gemini?.quotaUsedPct >= 60 ? 'text-amber-500' : 'text-green-500'}>
                          {detailedMetrics.gemini?.quotaUsedPct || 0}%
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[color:var(--vf-surface)]">
                        <div
                          className={`h-full rounded-full ${
                            (detailedMetrics.gemini?.quotaUsedPct || 0) >= 80
                              ? 'bg-red-500'
                              : (detailedMetrics.gemini?.quotaUsedPct || 0) >= 60
                              ? 'bg-amber-500'
                              : 'bg-green-500'
                          }`}
                          style={{ width: `${Math.min(100, detailedMetrics.gemini?.quotaUsedPct || 0)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Daily Requests</div>
                    <div className="mt-1 text-sm font-bold text-[color:var(--vf-text)]">{detailedMetrics.gemini?.dailyRequests?.toLocaleString() || 0}</div>
                  </div>
                  <div>
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Region</div>
                    <div className="mt-1 text-sm font-bold text-[color:var(--vf-text)]">{detailedMetrics.gemini?.region || 'N/A'}</div>
                  </div>
                </div>
              </div>

              {/* Queue Depth */}
              <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
                <div className="mb-3 text-xs font-bold text-[color:var(--vf-text)] uppercase">TTS Queue Depth</div>
                <div className="grid gap-3 md:grid-cols-4">
                  <div>
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Pending</div>
                    <div className="mt-1 text-lg font-bold text-amber-500">{detailedMetrics.queue?.pending || 0}</div>
                  </div>
                  <div>
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">In Flight</div>
                    <div className="mt-1 text-lg font-bold text-blue-500">{detailedMetrics.queue?.inFlight || 0}</div>
                  </div>
                  <div>
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Completed (24h)</div>
                    <div className="mt-1 text-lg font-bold text-green-500">{detailedMetrics.queue?.completed?.toLocaleString() || 0}</div>
                  </div>
                  <div>
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">DLQ</div>
                    <div className="mt-1 text-lg font-bold text-red-500">{detailedMetrics.queue?.dlq || 0}</div>
                  </div>
                </div>
              </div>

              {/* Durable Objects */}
              <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-[color:var(--vf-text)] uppercase">Durable Objects</div>
                    <div className="mt-0.5 text-[10px] text-[color:var(--vf-text-muted)]">Active WebSocket sessions</div>
                  </div>
                  <span className="text-lg font-bold text-[color:var(--vf-text)]">{detailedMetrics.durableObjects?.activeWebSockets || 0}</span>
                </div>
              </div>
            </>
          ) : (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">No metrics data available.</div>
          )}
        </div>
      )}
    </section>
  );
};
