/**
 * AdminFeatureFlagsPage.tsx
 *
 * Dedicated Feature Flags admin panel — toggle features globally, per-plan,
 * or per-user, with audit trail, KV cache invalidation, and quick-access
 * kill switches for critical systems.
 */

import React, { useState, useCallback, useEffect } from 'react';
import { useAdminPermissions } from '../context/AdminPermissionContext';
import {
  fetchAdminFeatureFlagsList,
  toggleAdminFeatureFlag,
  patchAdminFeatureFlagWithScope,
  fetchAdminFeatureFlagAuditTrail,
  invalidateAdminSystemCache,
} from '@/services/adminService';
import { formatDate } from '@/components/adminPanelHelpers';

interface AdminFeatureFlagsPageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

type FlagsView = 'overview' | 'scoped' | 'audit' | 'quick';

const SCOPE_PLANS = ['Free', 'Starter', 'Creator', 'Pro', 'Creator Pro'] as const;
const QUICK_FLAGS = [
  { key: 'tts_engine_enabled', label: 'Engine Kill Switch', description: 'Disables all TTS engine processing globally', danger: true },
  { key: 'billing_enabled', label: 'Billing Lock', description: 'Prevents new billing transactions and subscriptions', danger: false },
  { key: 'maintenance_mode', label: 'Maintenance Mode', description: 'Shows maintenance page to all users', danger: false },
  { key: 'new_user_signups', label: 'New User Signups', description: 'Allow new user registrations', danger: false },
  { key: 'voice_clone_enabled', label: 'Voice Clone', description: 'Enable voice cloning features', danger: false },
] as const;

export const AdminFeatureFlagsPage: React.FC<AdminFeatureFlagsPageProps> = ({
  adminApiBaseUrl,
  onToast,
}) => {
  const perms = useAdminPermissions();
  const [flagsView, setFlagsView] = useState<FlagsView>('overview');

  // Feature flags
  const [featureFlags, setFeatureFlags] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Audit trail
  const [auditTrail, setAuditTrail] = useState<any[]>([]);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);

  // Scoped flag state
  const [selectedScope, setSelectedScope] = useState<'global' | 'plan' | 'user'>('global');
  const [selectedPlan, setSelectedPlan] = useState<string>('Free');
  const [selectedUserUid, setSelectedUserUid] = useState('');
  const [scopedFlags, setScopedFlags] = useState<any[]>([]);
  const [isLoadingScoped, setIsLoadingScoped] = useState(false);

  // Cache invalidation
  const [cacheResult, setCacheResult] = useState<any | null>(null);

  const reloadFlags = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchAdminFeatureFlagsList(adminApiBaseUrl);
      setFeatureFlags(Array.isArray(data) ? data : []);
    } catch {
      onToast('Failed to load feature flags.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const reloadAudit = useCallback(async () => {
    setIsLoadingAudit(true);
    try {
      const data = await fetchAdminFeatureFlagAuditTrail(adminApiBaseUrl);
      setAuditTrail(Array.isArray(data) ? data : []);
    } catch {
      onToast('Failed to load audit trail.', 'error');
    } finally {
      setIsLoadingAudit(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const reloadScoped = useCallback(async () => {
    setIsLoadingScoped(true);
    try {
      const data = await fetchAdminFeatureFlagsList(adminApiBaseUrl);
      let items = Array.isArray(data) ? data : [];
      if (selectedScope === 'plan') {
        items = items.filter((f: any) => f.scope === 'plan' || !f.scope);
      } else if (selectedScope === 'user') {
        items = items.filter((f: any) => f.scope === 'user' || !f.scope);
      }
      setScopedFlags(items);
    } catch {
      onToast('Failed to load scoped flags.', 'error');
    } finally {
      setIsLoadingScoped(false);
    }
  }, [adminApiBaseUrl, onToast, selectedScope]);

  useEffect(() => {
    void reloadFlags();
  }, [reloadFlags]);

  const handleToggleFlag = async (key: string, enabled: boolean, description?: string) => {
    await perms.withSaving(`flag_${key}`, async () => {
      await toggleAdminFeatureFlag(adminApiBaseUrl, key, !enabled, description);
      setFeatureFlags((prev) => prev.map((f) => (f.key === key ? { ...f, enabled: !enabled } : f)));
      onToast(`Feature flag "${key}" set to ${!enabled}.`, 'success');
    });
  };

  const handleToggleScopedFlag = async (key: string, enabled: boolean) => {
    await perms.withSaving(`scoped_flag_${key}`, async () => {
      const scope = selectedScope === 'plan' ? 'plan' : selectedScope === 'user' ? 'user' : 'global';
      const scopeValue = selectedScope === 'plan' ? selectedPlan : selectedScope === 'user' ? selectedUserUid : undefined;
      await patchAdminFeatureFlagWithScope(adminApiBaseUrl, key, {
        enabled: !enabled,
        scope,
        scopeValue,
      });
      setScopedFlags((prev) => prev.map((f) => (f.key === key ? { ...f, enabled: !enabled } : f)));
      onToast(`Flag "${key}" ${!enabled ? 'enabled' : 'disabled'} for ${scope}.`, 'success');
    });
  };

  const handleCacheInvalidate = async () => {
    await perms.withSaving('cache_invalidate', async () => {
      const result = await invalidateAdminSystemCache(adminApiBaseUrl);
      setCacheResult(result);
      onToast('KV cache invalidated.', 'success');
    });
  };

  const handleQuickFlagToggle = async (key: string, currentEnabled: boolean) => {
    await perms.withSaving(`quick_${key}`, async () => {
      await toggleAdminFeatureFlag(adminApiBaseUrl, key, !currentEnabled);
      setFeatureFlags((prev) => prev.map((f) => (f.key === key ? { ...f, enabled: !currentEnabled } : f)));
      onToast(`${key} set to ${!currentEnabled}.`, 'success');
    });
  };

  const getFlagEnabled = (key: string): boolean => {
    const flag = featureFlags.find((f) => f.key === key);
    return flag?.enabled ?? true;
  };

  return (
    <section className="rounded-2xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-4 shadow-[var(--vf-shadow-soft)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-[color:var(--vf-text)]">
            Feature Flags
          </div>
          <p className="mt-1 text-xs text-[color:var(--vf-text-muted)]">
            Toggle features globally, per-plan, or per-user. All changes are audit-logged.
          </p>
        </div>
        <button
          onClick={() => { void reloadFlags(); void reloadAudit(); }}
          className="rounded border-[color:var(--vf-border)]/40 px-2.5 py-1.5 text-xs font-semibold text-[color:var(--vf-text)]"
        >
          Refresh
        </button>
      </div>

      {/* View tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        {([
          ['overview', 'Overview'],
          ['scoped', 'Scoped'],
          ['audit', 'Audit Trail'],
          ['quick', 'Quick Access'],
        ] as const).map(([tabId, label]) => (
          <button
            key={tabId}
            onClick={() => {
              setFlagsView(tabId);
              if (tabId === 'audit') void reloadAudit();
              if (tabId === 'scoped') void reloadScoped();
            }}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
              flagsView === tabId
                ? 'border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)]'
                : 'border-[color:var(--vf-border)]/40 text-[color:var(--vf-text)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Overview — all flags grid */}
      {flagsView === 'overview' && (
        <div className="space-y-3">
          {isLoading ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">Loading feature flags...</div>
          ) : featureFlags.length === 0 ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">No feature flags configured.</div>
          ) : (
            <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
              {featureFlags.map((flag) => {
                const scopeLabel = flag.scope === 'plan' ? `Plan: ${flag.scopeValue || 'all'}` : flag.scope === 'user' ? 'Per-user' : 'Global';
                return (
                  <div
                    key={flag.key}
                    className="flex items-center justify-between rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-[color:var(--vf-text)]">{flag.key}</span>
                        <span className="rounded bg-[color:var(--vf-surface)] px-1 py-0.5 text-[8px] font-medium text-[color:var(--vf-text-muted)]">{scopeLabel}</span>
                      </div>
                      <div className="mt-0.5 text-[9px] text-[color:var(--vf-text-muted)] truncate">{flag.description || flag.key}</div>
                    </div>
                    <button
                      onClick={() => { void handleToggleFlag(flag.key, flag.enabled, flag.description); }}
                      className={`ml-2 rounded-full px-2.5 py-1 text-[9px] font-semibold transition-colors ${
                        flag.enabled
                          ? 'bg-green-500/20 text-green-500 hover:bg-green-500/30'
                          : 'bg-gray-500/20 text-gray-500 hover:bg-gray-500/30'
                      }`}
                    >
                      {flag.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Scoped — per-plan / per-user */}
      {flagsView === 'scoped' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3 rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Scope</label>
              <select
                value={selectedScope}
                onChange={(e) => setSelectedScope(e.target.value as any)}
                className="mt-1 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1 text-xs"
              >
                <option value="global">Global</option>
                <option value="plan">Per Plan</option>
                <option value="user">Per User</option>
              </select>
            </div>
            {selectedScope === 'plan' && (
              <div>
                <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Plan</label>
                <select
                  value={selectedPlan}
                  onChange={(e) => setSelectedPlan(e.target.value)}
                  className="mt-1 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1 text-xs"
                >
                  {SCOPE_PLANS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
            )}
            {selectedScope === 'user' && (
              <div>
                <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">User UID</label>
                <input
                  type="text"
                  value={selectedUserUid}
                  onChange={(e) => setSelectedUserUid(e.target.value)}
                  placeholder="usr_..."
                  className="mt-1 w-40 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1 text-xs font-mono"
                />
              </div>
            )}
            <button
              onClick={() => { void reloadScoped(); }}
              className="rounded bg-[color:var(--vf-accent-primary)] px-3 py-1.5 text-xs font-semibold text-white"
            >
              Load
            </button>
          </div>

          {isLoadingScoped ? (
            <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">Loading scoped flags...</div>
          ) : scopedFlags.length === 0 ? (
            <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">No flags for this scope.</div>
          ) : (
            <div className="grid gap-2 md:grid-cols-2">
              {scopedFlags.map((flag) => (
                <div key={flag.key} className="flex items-center justify-between rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-semibold text-[color:var(--vf-text)]">{flag.key}</span>
                    <div className="mt-0.5 text-[9px] text-[color:var(--vf-text-muted)] truncate">{flag.description || ''}</div>
                  </div>
                  <button
                    onClick={() => { void handleToggleScopedFlag(flag.key, flag.enabled); }}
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

      {/* Audit Trail */}
      {flagsView === 'audit' && (
        <div className="space-y-3">
          {isLoadingAudit ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">Loading audit trail...</div>
          ) : auditTrail.length === 0 ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">No flag audit events recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[color:var(--vf-border)]/20 text-[color:var(--vf-text-muted)]">
                    <th className="px-2 py-1.5 text-left font-semibold">Timestamp</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Action</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Flag Key</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Actor</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Before</th>
                    <th className="px-2 py-1.5 text-left font-semibold">After</th>
                  </tr>
                </thead>
                <tbody>
                  {auditTrail.map((event: any, i: number) => (
                    <tr key={event.eventId || i} className="border-b border-[color:var(--vf-border)]/10 hover:bg-[color:var(--vf-surface-soft)]/50">
                      <td className="px-2 py-1.5 text-[10px]">{event.ts ? formatDate(event.ts) : '-'}</td>
                      <td className="px-2 py-1.5">
                        <span className="rounded bg-[color:var(--vf-surface)] px-1 py-0.5 text-[9px] font-medium">
                          {event.action?.replace('admin.', '') || '-'}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 font-mono text-[10px]">{event.resourceId || '-'}</td>
                      <td className="px-2 py-1.5 font-mono text-[10px]">{event.actorUid?.slice(0, 12) || '-'}</td>
                      <td className="px-2 py-1.5 text-[10px]">{event.before ? JSON.stringify(event.before) : '-'}</td>
                      <td className="px-2 py-1.5 text-[10px]">{event.after ? JSON.stringify(event.after) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Quick Access — kill switches */}
      {flagsView === 'quick' && (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            {QUICK_FLAGS.map((qf) => {
              const enabled = getFlagEnabled(qf.key);
              return (
                <div
                  key={qf.key}
                  className={`rounded-xl border p-4 ${
                    qf.danger
                      ? 'border-red-500/30 bg-red-500/5'
                      : 'border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className={`text-xs font-bold ${
                        qf.danger ? 'text-red-500' : 'text-[color:var(--vf-text)]'
                      }`}>
                        {qf.label}
                      </div>
                      <div className="mt-0.5 text-[9px] text-[color:var(--vf-text-muted)]">{qf.description}</div>
                    </div>
                    <button
                      onClick={() => { void handleQuickFlagToggle(qf.key, enabled); }}
                      className={`ml-2 rounded-full px-3 py-1.5 text-[10px] font-bold transition-colors ${
                        enabled
                          ? qf.danger
                            ? 'bg-red-500/20 text-red-500 hover:bg-red-500/30'
                            : 'bg-green-500/20 text-green-500 hover:bg-green-500/30'
                          : 'bg-gray-500/20 text-gray-500 hover:bg-gray-500/30'
                      }`}
                    >
                      {enabled ? 'ACTIVE' : 'DISABLED'}
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className={`h-1.5 w-1.5 rounded-full ${
                      enabled ? (qf.danger ? 'bg-red-500' : 'bg-green-500') : 'bg-gray-500'
                    }`} />
                    <span className="text-[9px] text-[color:var(--vf-text-muted)]">
                      {enabled ? 'Running' : 'Stopped'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* KV Cache Invalidation */}
          <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-[color:var(--vf-text)]">KV Cache Invalidation</div>
                <div className="mt-0.5 text-[10px] text-[color:var(--vf-text-muted)]">
                  Invalidate KV caches to propagate flag changes in real-time
                </div>
              </div>
              <button
                onClick={handleCacheInvalidate}
                className="rounded bg-blue-500/20 px-3 py-1.5 text-xs font-semibold text-blue-500 hover:bg-blue-500/30"
              >
                Invalidate Cache
              </button>
            </div>
            {cacheResult && (
              <div className="mt-2 rounded bg-green-500/10 px-3 py-2 text-[10px] text-green-500">
                Cleared: {cacheResult.clearedKeys?.join(', ') || 'All feature flag caches'}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
