/**
 * AdminAuditPage.tsx
 *
 * Audit Log — view all admin actions, filter by user/action/date range,
 * export audit logs.
 */

import React, { useState, useCallback, useEffect } from 'react';
import { useAdminPermissions } from '../context/AdminPermissionContext';
import {
  fetchAdminAuditEvents,
  exportAdminAuditLog,
} from '@/services/adminService';
import { formatDate } from '@/components/adminPanelHelpers';

interface AdminAuditPageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

export const AdminAuditPage: React.FC<AdminAuditPageProps> = ({
  adminApiBaseUrl,
  onToast,
}) => {
  const perms = useAdminPermissions();

  // Audit events
  const [auditEvents, setAuditEvents] = useState<any[]>([]);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);

  // Filters
  const [auditActorUid, setAuditActorUid] = useState('');
  const [auditAction, setAuditAction] = useState('');
  const [auditResourceType, setAuditResourceType] = useState('');
  const [auditFrom, setAuditFrom] = useState('');
  const [auditTo, setAuditTo] = useState('');

  const reloadAuditEvents = useCallback(async () => {
    setIsLoadingAudit(true);
    try {
      const items = await fetchAdminAuditEvents(adminApiBaseUrl);
      setAuditEvents(items);
    } catch {
      onToast('Failed to load audit events.', 'error');
    } finally {
      setIsLoadingAudit(false);
    }
  }, [adminApiBaseUrl, onToast]);

  useEffect(() => {
    void reloadAuditEvents();
  }, [reloadAuditEvents]);

  const handleExport = async () => {
    try {
      const blob = await exportAdminAuditLog(adminApiBaseUrl, {
        actorUid: auditActorUid || undefined,
        action: auditAction || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('Audit log exported.', 'success');
    } catch {
      onToast('Failed to export audit log.', 'error');
    }
  };

  // Filtering logic
  const filteredEvents = auditEvents.filter((ev: any) => {
    if (auditActorUid && !ev.actorUid?.toLowerCase().includes(auditActorUid.toLowerCase())) return false;
    if (auditAction && !ev.action?.toLowerCase().includes(auditAction.toLowerCase())) return false;
    if (auditResourceType && !ev.resourceType?.toLowerCase().includes(auditResourceType.toLowerCase())) return false;
    if (auditFrom && ev.ts && new Date(ev.ts) < new Date(auditFrom)) return false;
    if (auditTo && ev.ts && new Date(ev.ts) > new Date(auditTo + 'T23:59:59')) return false;
    return true;
  });

  return (
    <section className="rounded-2xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-4 shadow-[var(--vf-shadow-soft)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-[color:var(--vf-text)]">
            Audit Log
          </div>
          <p className="mt-1 text-xs text-[color:var(--vf-text-muted)]">
            All admin actions with filtering and export.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExport}
            className="rounded border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] px-2.5 py-1.5 text-xs font-semibold text-[color:var(--vf-accent-primary)]"
          >
            Export JSON
          </button>
          <button
            onClick={() => { void reloadAuditEvents(); }}
            className="rounded border-[color:var(--vf-border)]/40 px-2.5 py-1.5 text-xs font-semibold text-[color:var(--vf-text)]"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3 rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
        <div>
          <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Actor UID
          <input
            type="text"
            value={auditActorUid}
            onChange={(e) => setAuditActorUid(e.target.value)}
            placeholder="Filter by actor..."
            className="mt-1 block w-28 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1 text-xs font-mono"
          /></label>
        </div>
        <div>
          <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Action
          <input
            type="text"
            value={auditAction}
            onChange={(e) => setAuditAction(e.target.value)}
            placeholder="e.g. users.patch"
            className="mt-1 block w-32 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1 text-xs"
          /></label>
        </div>
        <div>
          <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Resource Type
          <input
            type="text"
            value={auditResourceType}
            onChange={(e) => setAuditResourceType(e.target.value)}
            placeholder="e.g. user"
            className="mt-1 block w-24 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1 text-xs"
          /></label>
        </div>
        <div>
          <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">From
          <input
            type="date"
            value={auditFrom}
            onChange={(e) => setAuditFrom(e.target.value)}
            className="mt-1 block w-28 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1 text-xs"
          /></label>
        </div>
        <div>
          <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">To
          <input
            type="date"
            value={auditTo}
            onChange={(e) => setAuditTo(e.target.value)}
            className="mt-1 block w-28 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1 text-xs"
          /></label>
        </div>
        <div className="flex items-end">
          <div className="text-[10px] text-[color:var(--vf-text-muted)]">
            {filteredEvents.length} of {auditEvents.length} events
          </div>
        </div>
      </div>

      {/* Event list */}
      {isLoadingAudit ? (
        <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">Loading audit events...</div>
      ) : filteredEvents.length === 0 ? (
        <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">No audit events match the current filters.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[color:var(--vf-border)]/20 text-[color:var(--vf-text-muted)]">
                <th className="px-2 py-1.5 text-left font-semibold">Timestamp</th>
                <th className="px-2 py-1.5 text-left font-semibold">Actor</th>
                <th className="px-2 py-1.5 text-left font-semibold">Action</th>
                <th className="px-2 py-1.5 text-left font-semibold">Resource</th>
                <th className="px-2 py-1.5 text-left font-semibold">Subject</th>
                <th className="px-2 py-1.5 text-left font-semibold">Details</th>
              </tr>
            </thead>
            <tbody>
              {filteredEvents.slice(0, 200).map((ev: any, i: number) => (
                <tr key={ev.eventId || i} className="border-b border-[color:var(--vf-border)]/10 hover:bg-[color:var(--vf-surface-soft)]/50">
                  <td className="px-2 py-1.5 whitespace-nowrap text-[10px]">{ev.ts ? formatDate(ev.ts) : '-'}</td>
                  <td className="px-2 py-1.5 font-mono text-[10px]">{ev.actorUid?.slice(0, 12) || '-'}</td>
                  <td className="px-2 py-1.5">
                    <code className="rounded bg-[color:var(--vf-surface)] px-1.5 py-0.5 text-[9px]">{ev.action}</code>
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="text-[10px]">{ev.resourceType || '-'}</div>
                    <div className="text-[9px] text-[color:var(--vf-text-muted)] font-mono">{ev.resourceId?.slice(0, 20)}</div>
                  </td>
                  <td className="px-2 py-1.5 font-mono text-[10px]">{ev.subjectUid?.slice(0, 12) || '-'}</td>
                  <td className="px-2 py-1.5">
                    {ev.meta && (
                      <details className="text-[9px]">
                        <summary className="cursor-pointer text-[color:var(--vf-text-muted)]">Meta</summary>
                        <pre className="mt-1 whitespace-pre-wrap rounded bg-[color:var(--vf-surface)] p-1 text-[8px]">
                          {JSON.stringify(ev.meta, null, 1)}
                        </pre>
                      </details>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredEvents.length > 200 && (
            <div className="py-2 text-center text-[10px] text-[color:var(--vf-text-muted)]">
              Showing 200 of {filteredEvents.length} events. Use more specific filters.
            </div>
          )}
        </div>
      )}
    </section>
  );
};
