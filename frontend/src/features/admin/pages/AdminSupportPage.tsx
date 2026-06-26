/**
 * AdminSupportPage.tsx
 *
 * Support & IT Operations — ticket system, user impersonation helper,
 * system health dashboard, and cron job run history.
 */

import React, { useState, useCallback, useEffect } from 'react';
import { useAdminPermissions } from '../context/AdminPermissionContext';
import {
  fetchAdminSupportConversations,
  fetchAdminSupportConversationById,
  replyAdminSupportConversation,
  resolveAdminSupportConversation,
  fetchAdminSupportAiPolicy,
  patchAdminSupportAiPolicy,
  fetchAdminBroadcastNotices,
  createAdminBroadcastNotice,
  deleteAdminBroadcastNotice,
  fetchAdminCronJobHistory,
  runAdminAccountCleanup,
  invalidateAdminSystemCache,
} from '@/services/adminService';
import { formatDate } from '@/components/adminPanelHelpers';

interface AdminSupportPageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

export const AdminSupportPage: React.FC<AdminSupportPageProps> = ({
  adminApiBaseUrl,
  onToast,
}) => {
  const perms = useAdminPermissions();
  const [supportView, setSupportView] = useState<'tickets' | 'broadcast' | 'it-ops'>('tickets');

  // Tickets state
  const [conversations, setConversations] = useState<any[]>([]);
  const [isLoadingConversations, setIsLoadingConversations] = useState(false);
  const [selectedConvId, setSelectedConvId] = useState('');
  const [selectedConv, setSelectedConv] = useState<any | null>(null);
  const [selectedMessages, setSelectedMessages] = useState<any[]>([]);
  const [replyText, setReplyText] = useState('');
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  // Broadcast notice state
  const [notices, setNotices] = useState<any[]>([]);
  const [isLoadingNotices, setIsLoadingNotices] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [noticeDetails, setNoticeDetails] = useState('');
  const [noticeExpiresAt, setNoticeExpiresAt] = useState('');

  // IT Ops state
  const [cronJobs, setCronJobs] = useState<any[]>([]);
  const [isLoadingCronJobs, setIsLoadingCronJobs] = useState(false);
  const [cleanupDryRun, setCleanupDryRun] = useState(true);
  const [cleanupResult, setCleanupResult] = useState<any | null>(null);
  const [cacheResult, setCacheResult] = useState<any | null>(null);
  const [impersonationUid, setImpersonationUid] = useState('');

  // AI Policy state
  const [aiPolicy, setAiPolicy] = useState<any | null>(null);
  const [aiPolicyDraft, setAiPolicyDraft] = useState<any | null>(null);
  const [isLoadingAiPolicy, setIsLoadingAiPolicy] = useState(false);

  const reloadConversations = useCallback(async () => {
    setIsLoadingConversations(true);
    try {
      const items = await fetchAdminSupportConversations(adminApiBaseUrl);
      setConversations(items);
    } catch {
      onToast('Failed to load conversations.', 'error');
    } finally {
      setIsLoadingConversations(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const loadConversationDetail = async (convId: string) => {
    setIsLoadingDetail(true);
    try {
      const detail = await fetchAdminSupportConversationById(adminApiBaseUrl, convId);
      setSelectedConv(detail);
      setSelectedMessages((detail as any)?.messages || []);
      setSelectedConvId(convId);
    } catch {
      onToast('Failed to load conversation detail.', 'error');
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleReply = async () => {
    const text = replyText.trim();
    if (!text || !selectedConvId) return;
    await perms.withSaving('support_reply', async () => {
      await replyAdminSupportConversation(adminApiBaseUrl, selectedConvId, text);
      setReplyText('');
      await loadConversationDetail(selectedConvId);
      onToast('Reply sent.', 'success');
    });
  };

  const handleResolve = async (convId: string) => {
    await perms.withSaving('support_resolve', async () => {
      await resolveAdminSupportConversation(adminApiBaseUrl, convId);
      await reloadConversations();
      setSelectedConvId('');
      setSelectedConv(null);
      setSelectedMessages([]);
      onToast('Conversation resolved.', 'success');
    });
  };

  const reloadNotices = useCallback(async () => {
    setIsLoadingNotices(true);
    try {
      const items = await fetchAdminBroadcastNotices(adminApiBaseUrl);
      setNotices(Array.isArray(items) ? items : []);
    } catch {
      // Non-critical
    } finally {
      setIsLoadingNotices(false);
    }
  }, [adminApiBaseUrl]);

  const handleCreateNotice = async () => {
    if (!noticeTitle.trim() || !noticeMessage.trim()) {
      onToast('Title and message required.', 'info');
      return;
    }
    await perms.withSaving('notice_create', async () => {
      await createAdminBroadcastNotice({
        title: noticeTitle.trim(),
        message: noticeMessage.trim(),
        details: noticeDetails.trim() || undefined,
        expiresAt: noticeExpiresAt || undefined,
      }, adminApiBaseUrl);
      setNoticeTitle('');
      setNoticeMessage('');
      setNoticeDetails('');
      setNoticeExpiresAt('');
      await reloadNotices();
      onToast('Notice created.', 'success');
    });
  };

  const handleDeleteNotice = async (noticeId: string) => {
    await perms.withSaving('notice_delete', async () => {
      await deleteAdminBroadcastNotice(adminApiBaseUrl, noticeId);
      await reloadNotices();
      onToast('Notice deleted.', 'success');
    });
  };

  const reloadCronJobs = useCallback(async () => {
    setIsLoadingCronJobs(true);
    try {
      const items = await fetchAdminCronJobHistory(adminApiBaseUrl, 50);
      setCronJobs(items);
    } catch {
      onToast('Failed to load cron job history.', 'error');
    } finally {
      setIsLoadingCronJobs(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const handleAccountCleanup = async () => {
    await perms.withSaving('account_cleanup', async () => {
      const result = await runAdminAccountCleanup(adminApiBaseUrl, { dryRun: cleanupDryRun, olderThanDays: 365 });
      setCleanupResult(result);
      onToast(cleanupDryRun ? `Dry-run complete: ${result.candidatesFound} candidates.` : `Cleanup complete: ${result.cleanedUp} accounts.`, 'success');
    });
  };

  const handleCacheInvalidate = async () => {
    await perms.withSaving('cache_invalidate', async () => {
      const result = await invalidateAdminSystemCache(adminApiBaseUrl);
      setCacheResult(result);
      onToast('Cache invalidated.', 'success');
    });
  };

  useEffect(() => {
    void reloadConversations();
    void reloadNotices();
  }, [reloadConversations, reloadNotices]);

  return (
    <section className="rounded-2xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-4 shadow-[var(--vf-shadow-soft)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-bold text-[color:var(--vf-text)]">Support & IT Operations</div>
          <p className="mt-1 text-xs text-[color:var(--vf-text-muted)]">
            Ticket management, broadcast notices, cron jobs, and IT admin tools.
          </p>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {([
          ['tickets', 'Tickets'],
          ['broadcast', 'Broadcast'],
          ['it-ops', 'IT Ops'],
        ] as const).map(([tabId, label]) => (
          <button
            key={tabId}
            onClick={() => setSupportView(tabId)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
              supportView === tabId
                ? 'border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)]'
                : 'border-[color:var(--vf-border)]/40 text-[color:var(--vf-text)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tickets view */}
      {supportView === 'tickets' && (
        <div className="grid gap-4 lg:grid-cols-[1fr_1.5fr]">
          {/* Conversation list */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[color:var(--vf-text)]">Conversations</span>
              <button onClick={() => { void reloadConversations(); }} className="rounded px-2 py-0.5 text-[9px] text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)]">
                Refresh
              </button>
            </div>
            <div className="max-h-96 space-y-1 overflow-y-auto">
              {isLoadingConversations ? (
                <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">Loading...</div>
              ) : conversations.length === 0 ? (
                <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">No conversations.</div>
              ) : (
                conversations.map((conv) => (
                  <button
                    key={conv.conversationId}
                    onClick={() => { void loadConversationDetail(conv.conversationId); }}
                    className={`w-full rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      selectedConvId === conv.conversationId
                        ? 'border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)]'
                        : 'border-[color:var(--vf-border)]/30 hover:bg-[color:var(--vf-surface-soft)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">{conv.subject || 'No subject'}</span>
                      <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-semibold shrink-0 ${
                        conv.status === 'open' ? 'bg-green-500/20 text-green-500'
                        : conv.status === 'pending_user' ? 'bg-amber-500/20 text-amber-500'
                        : 'bg-blue-500/20 text-blue-500'
                      }`}>
                        {conv.status}
                      </span>
                    </div>
                    <div className="mt-1 text-[9px] text-[color:var(--vf-text-muted)]">
                      {conv.uid?.slice(0, 12)} — {conv.lastMessageAt ? formatDate(conv.lastMessageAt) : '-'}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Conversation detail */}
          <div className="space-y-3">
            {!selectedConv ? (
              <div className="flex items-center justify-center py-12 text-xs text-[color:var(--vf-text-muted)]">
                Select a conversation to view details.
              </div>
            ) : isLoadingDetail ? (
              <div className="flex items-center justify-center py-12 text-xs text-[color:var(--vf-text-muted)]">
                Loading conversation...
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-[color:var(--vf-text)]">{selectedConv.subject}</div>
                    <div className="text-[9px] text-[color:var(--vf-text-muted)]">
                      {selectedConv.uid} — Priority: {selectedConv.priority}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => { void handleResolve(selectedConvId); }}
                      className="rounded px-2 py-1 text-[9px] font-semibold bg-green-500/20 text-green-500"
                    >
                      Resolve
                    </button>
                  </div>
                </div>

                {/* Messages */}
                <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-[color:var(--vf-border)]/20 bg-[color:var(--vf-surface-soft)] p-3">
                  {selectedMessages.length === 0 ? (
                    <div className="text-center text-[9px] text-[color:var(--vf-text-muted)]">No messages.</div>
                  ) : (
                    selectedMessages.map((msg: any) => (
                      <div
                        key={msg.messageId}
                        className={`rounded-lg px-3 py-2 text-[10px] ${
                          msg.fromType === 'agent'
                            ? 'ml-6 bg-[color:var(--vf-accent-primary-soft)]'
                            : 'mr-6 bg-[color:var(--vf-surface)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[9px]">{msg.fromType === 'agent' ? 'Agent' : 'User'}</span>
                          <span className="text-[8px] text-[color:var(--vf-text-muted)]">{formatDate(msg.createdAt)}</span>
                        </div>
                        <div className="mt-1">{msg.text}</div>
                      </div>
                    ))
                  )}
                </div>

                {/* Reply box */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type reply..."
                    className="flex-1 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1.5 text-xs"
                    onKeyDown={(e) => { if (e.key === 'Enter') { void handleReply(); } }}
                  />
                  <button onClick={handleReply} className="rounded bg-[color:var(--vf-accent-primary)] px-3 py-1.5 text-xs font-semibold text-white">
                    Send
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Broadcast view */}
      {supportView === 'broadcast' && (
        <div className="space-y-4">
          {/* Create notice */}
          <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
            <div className="mb-3 text-xs font-semibold text-[color:var(--vf-text)]">Create Broadcast Notice</div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
              <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Title
              <input type="text" value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} className="mt-1 block w-full rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1.5 text-xs" /></label>
              </div>
              <div>
              <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Expires At
              <input type="date" value={noticeExpiresAt} onChange={(e) => setNoticeExpiresAt(e.target.value)} className="mt-1 block w-full rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1.5 text-xs" /></label>
              </div>
              <div className="md:col-span-2">
              <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Message
              <textarea value={noticeMessage} onChange={(e) => setNoticeMessage(e.target.value)} rows={2} className="mt-1 block w-full rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1.5 text-xs" /></label>
              </div>
              <div className="md:col-span-2">
              <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Details (optional)
              <textarea value={noticeDetails} onChange={(e) => setNoticeDetails(e.target.value)} rows={2} className="mt-1 block w-full rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1.5 text-xs" /></label>
              </div>
            </div>
            <button onClick={handleCreateNotice} className="mt-3 rounded bg-[color:var(--vf-accent-primary)] px-3 py-1.5 text-xs font-semibold text-white">
              Create Notice
            </button>
          </div>

          {/* Existing notices */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[color:var(--vf-text)]">Active Notices ({notices.length})</div>
            {isLoadingNotices ? (
              <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">Loading...</div>
            ) : notices.length === 0 ? (
              <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">No broadcast notices.</div>
            ) : (
              notices.map((notice: any) => (
                <div key={notice.noticeId || notice.id} className="flex items-center justify-between rounded-lg border border-[color:var(--vf-border)]/30 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[color:var(--vf-text)]">{notice.title}</div>
                    <div className="mt-0.5 text-[10px] text-[color:var(--vf-text-muted)] truncate">{notice.message}</div>
                    <div className="mt-0.5 text-[9px] text-[color:var(--vf-text-muted)]">
                      Expires: {notice.expiresAt ? new Date(notice.expiresAt).toLocaleDateString() : 'Never'}
                    </div>
                  </div>
                  <button onClick={() => { void handleDeleteNotice(notice.noticeId || notice.id); }} className="ml-2 rounded px-2 py-0.5 text-[9px] font-semibold text-red-500 hover:bg-red-500/20">
                    Delete
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* IT Ops view */}
      {supportView === 'it-ops' && (
        <div className="space-y-4">
          {/* User Impersonation */}
          <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
            <div className="mb-2 text-xs font-semibold text-[color:var(--vf-text)]">User Impersonation (Debugging)</div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={impersonationUid}
                onChange={(e) => setImpersonationUid(e.target.value)}
                placeholder="Enter UID to impersonate..."
                className="flex-1 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1.5 text-xs font-mono"
              />
              <button
                onClick={() => {
                  if (!impersonationUid.trim()) { onToast('Enter a UID first.', 'info'); return; }
                  onToast(`Impersonation request for ${impersonationUid.slice(0, 12)}... (manual step: update auth token)`, 'info');
                }}
                className="rounded bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-500"
              >
                Impersonate
              </button>
            </div>
            <div className="mt-1 text-[9px] text-[color:var(--vf-text-muted)]">
              Note: Full impersonation requires auth token manipulation — use for debugging only.
            </div>
          </div>

          {/* Cache Invalidation */}
          <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-[color:var(--vf-text)]">Cache Invalidation</span>
              <button
                onClick={handleCacheInvalidate}
                className="rounded bg-[color:var(--vf-accent-primary)] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Invalidate Cache
              </button>
            </div>
            {cacheResult && (
              <div className="mt-2 rounded bg-green-500/10 px-3 py-2 text-[10px] text-green-500">
                Invalidated: {cacheResult.clearedKeys?.join(', ')}
              </div>
            )}
          </div>

          {/* Account Cleanup */}
          <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-[color:var(--vf-text)]">Account Cleanup Tools</span>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1 text-[9px] text-[color:var(--vf-text-muted)]">
                  <input type="checkbox" checked={cleanupDryRun} onChange={(e) => setCleanupDryRun(e.target.checked)} className="rounded" />
                  Dry Run
                </label>
                <button
                  onClick={handleAccountCleanup}
                  className="rounded bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-500"
                >
                  {cleanupDryRun ? 'Dry-Run' : 'Run Cleanup'}
                </button>
              </div>
            </div>
            {cleanupResult && (
              <div className="mt-2 rounded bg-blue-500/10 px-3 py-2 text-[10px] text-blue-500">
                Found {cleanupResult.candidatesFound} candidates (cutoff: {cleanupResult.cutoff?.slice(0, 10)})
                {!cleanupResult.dryRun && ` | Cleaned: ${cleanupResult.cleanedUp}`}
                {cleanupResult.errors?.length > 0 && ` | Errors: ${cleanupResult.errors.length}`}
              </div>
            )}
          </div>

          {/* Cron Job History */}
          <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-[color:var(--vf-text)]">Cron Job Run History</span>
              <button onClick={() => { void reloadCronJobs(); }} className="rounded px-2 py-0.5 text-[9px] text-[color:var(--vf-text-muted)]">
                Refresh
              </button>
            </div>
            {(isLoadingCronJobs) ? (
              <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">Loading...</div>
            ) : cronJobs.length === 0 ? (
              <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">No cron job runs recorded.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[color:var(--vf-border)]/20 text-[color:var(--vf-text-muted)]">
                      <th className="px-2 py-1.5 text-left font-semibold">Task</th>
                      <th className="px-2 py-1.5 text-left font-semibold">Status</th>
                      <th className="px-2 py-1.5 text-left font-semibold">Started</th>
                      <th className="px-2 py-1.5 text-left font-semibold">Logs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cronJobs.map((job: any) => (
                      <tr key={job.id} className="border-b border-[color:var(--vf-border)]/10 hover:bg-[color:var(--vf-surface-soft)]/50">
                        <td className="px-2 py-1.5 font-mono text-[10px]">{job.taskId?.slice(0, 16) || job.id?.slice(0, 16)}</td>
                        <td className="px-2 py-1.5">
                          <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                            job.status === 'success' ? 'bg-green-500/20 text-green-500'
                            : job.status === 'failed' ? 'bg-red-500/20 text-red-500'
                            : 'bg-amber-500/20 text-amber-500'
                          }`}>
                            {job.status}
                          </span>
                        </td>
                        <td className="px-2 py-1.5">{job.startedAt ? formatDate(job.startedAt) : '-'}</td>
                        <td className="px-2 py-1.5 text-[10px] text-[color:var(--vf-text-muted)] truncate max-w-[200px]">{job.logs || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
