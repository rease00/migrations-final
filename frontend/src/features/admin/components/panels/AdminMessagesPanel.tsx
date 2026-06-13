import React from 'react';
import { Loader2, MessageSquareText } from 'lucide-react';
import { ADMIN_MESSAGES_TAB_ORDER } from '@/features/admin/model/messages';
import { formatDate } from '@/components/adminPanelHelpers';

const supportPriorityToneClass = (priority: string): string => {
  const token = String(priority || '').trim().toLowerCase();
  if (token === 'red') return 'border-red-200 bg-red-50 text-red-700';
  if (token === 'yellow') return 'border-[color:var(--vf-accent-warning)]/30 bg-[color:var(--vf-accent-warning)]/10 text-[color:var(--vf-accent-warning)]';
  return 'border-emerald-200 bg-emerald-50 text-emerald-700';
};

const supportStatusToneClass = (status: string): string => {
  const token = String(status || '').trim().toLowerCase();
  if (token === 'resolved') return 'border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)]';
  if (token === 'needs_human') return 'border-[color:var(--vf-accent-danger)]/30 bg-[color:var(--vf-accent-danger)]/10 text-[color:var(--vf-accent-danger)]';
  if (token === 'ai_answered') return 'border-[color:var(--vf-accent-info)]/30 bg-[color:var(--vf-accent-info)]/10 text-[color:var(--vf-accent-info)]';
  return 'border-[color:var(--vf-accent-success)]/30 bg-[color:var(--vf-accent-success)]/10 text-[color:var(--vf-accent-success)]';
};

interface AdminMessagesPanelProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  withSaving: <T>(key: string, action: () => Promise<T>, fallback?: string) => Promise<T>;
  isSaving: string;
  canSupportRead: boolean;
  canSupportReply: boolean;
  canSupportAiReview: boolean;
  canSupportAiConfig: boolean;
  canMutateBroadcastNotices: boolean;
  adminUnlockRequired: boolean;
  adminUnlockTokenPresent: boolean;
  adminMessagesTab: 'critical' | 'users' | 'broadcast';
  onSetAdminMessagesTab: (tab: 'critical' | 'users' | 'broadcast') => void;
  onSetAdminMainTab: (tab: string) => void;
  supportConversations: any[];
  filteredSupportConversations: any[];
  criticalSupportConversations: any[];
  userSupportConversations: any[];
  activeSupportConversations: any[];
  isLoadingSupportConversations: boolean;
  selectedSupportConversationId: string;
  selectedSupportConversation: any | null;
  selectedSupportMessages: any[];
  isLoadingSupportDetail: boolean;
  supportSearch: string;
  supportReplyText: string;
  adminNotices: any[];
  sortedAdminNotices: any[];
  isLoadingAdminNotices: boolean;
  adminNoticeTitle: string;
  adminNoticeMessage: string;
  adminNoticeDetails: string;
  adminNoticeExpiresAt: string;
  supportAiPolicy: any | null;
  supportAiPolicyDraft: any | null;
  isLoadingSupportAiPolicy: boolean;
  onReloadSupportConversations: (query?: string) => void;
  onLoadConversationDetail: (id: string) => void;
  onSearchSupport: (query: string) => void;
  onSetSupportReply: (text: string) => void;
  onReplySupport: () => void;
  onResolveSupport: () => void;
  onReloadAdminNotices: () => Promise<boolean>;
  onCreateAdminNotice: () => void;
  onDeleteAdminNotice: (notice: any) => void;
  onSaveSupportAiPolicy: () => void;
  onUpdateSupportAiPolicyDraft: (patch: any) => void;
  onSetAdminNoticeTitle: (v: string) => void;
  onSetAdminNoticeMessage: (v: string) => void;
  onSetAdminNoticeDetails: (v: string) => void;
  onSetAdminNoticeExpiresAt: (v: string) => void;
  adminMessagesTabs: any;
}

export const AdminMessagesPanel: React.FC<AdminMessagesPanelProps> = ({
  isSaving,
  canSupportRead,
  canSupportReply,
  canSupportAiReview,
  canSupportAiConfig,
  canMutateBroadcastNotices,
  adminUnlockRequired,
  adminUnlockTokenPresent,
  adminMessagesTab,
  criticalSupportConversations,
  userSupportConversations,
  activeSupportConversations,
  isLoadingSupportConversations,
  selectedSupportConversationId,
  selectedSupportConversation,
  selectedSupportMessages,
  isLoadingSupportDetail,
  supportSearch,
  supportReplyText,
  adminNotices,
  sortedAdminNotices,
  isLoadingAdminNotices,
  adminNoticeTitle,
  adminNoticeMessage,
  adminNoticeDetails,
  adminNoticeExpiresAt,
  supportAiPolicyDraft,
  isLoadingSupportAiPolicy,
  onReloadSupportConversations,
  onLoadConversationDetail,
  onSearchSupport,
  onSetSupportReply,
  onReplySupport,
  onResolveSupport,
  onReloadAdminNotices,
  onCreateAdminNotice,
  onDeleteAdminNotice,
  onSaveSupportAiPolicy,
  onUpdateSupportAiPolicyDraft,
  onSetAdminNoticeTitle,
  onSetAdminNoticeMessage,
  onSetAdminNoticeDetails,
  onSetAdminNoticeExpiresAt,
  adminMessagesTabs,
}) => {
  return (
    <section className="rounded-2xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-4 shadow-[var(--vf-shadow-soft)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[color:var(--vf-text)]">
          <MessageSquareText size={16} className="text-[color:var(--vf-accent-primary)]" />
          Messages
        </div>
        {adminMessagesTab === 'broadcast' ? (
          <div className="text-xs text-[color:var(--vf-text-muted)]">Broadcast notices are managed below.</div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={supportSearch}
              onChange={(event) => onSearchSupport(event.target.value)}
              placeholder="Search uid, userId, status"
              className="h-8 w-52 rounded border-[color:var(--vf-border)]/40 px-2 text-xs"
            />
            <button
              onClick={() => onReloadSupportConversations(supportSearch)}
              className="h-8 rounded border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] px-2.5 text-xs font-semibold text-[color:var(--vf-accent-primary)]"
            >
              Search
            </button>
            <button
              onClick={() => onReloadSupportConversations(supportSearch)}
              className="h-8 rounded border-[color:var(--vf-border)]/40 px-2.5 text-xs font-semibold text-[color:var(--vf-text)]"
            >
              Refresh
            </button>
          </div>
        )}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded border border-red-200 bg-red-50 px-2 py-1 font-semibold text-red-700">
          Critical: {criticalSupportConversations.length}
        </span>
        <span className="rounded border border-blue-200 bg-blue-50 px-2 py-1 font-semibold text-blue-700">
          Users: {userSupportConversations.length}
        </span>
        <span className="rounded border border-violet-200 bg-violet-50 px-2 py-1 font-semibold text-violet-700">
          Broadcast: {adminNotices.length}
        </span>
      </div>

      <div className="mb-3 inline-flex rounded-lg border-[color:var(--vf-border)]/40 p-0.5" {...adminMessagesTabs.listProps}>
        <button
          {...adminMessagesTabs.getTabProps('critical')}
          className={`rounded px-2 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${
            adminMessagesTab === 'critical' ? 'bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)]' : 'text-[color:var(--vf-text-muted)]'
          }`}
        >
          Critical
        </button>
        <button
          {...adminMessagesTabs.getTabProps('users')}
          className={`rounded px-2 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${
            adminMessagesTab === 'users' ? 'bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)]' : 'text-[color:var(--vf-text-muted)]'
          }`}
        >
          Users
        </button>
        <button
          {...adminMessagesTabs.getTabProps('broadcast')}
          className={`rounded px-2 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${
            adminMessagesTab === 'broadcast' ? 'bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)]' : 'text-[color:var(--vf-text-muted)]'
          }`}
        >
          Broadcast
        </button>
      </div>

      <div
        {...adminMessagesTabs.getPanelProps(adminMessagesTab)}
        className={
          !canSupportRead
            ? ''
            : adminMessagesTab === 'broadcast'
            ? 'space-y-3'
            : 'grid gap-3 lg:grid-cols-[minmax(18rem,22rem)_1fr]'
        }
      >
        {!canSupportRead ? (
          <div className="rounded-xl border border-[color:var(--vf-accent-warning)]/30 bg-[color:var(--vf-accent-warning)]/10 p-3 text-xs text-[color:var(--vf-accent-warning)]">
            Missing `support.read` permission.
          </div>
        ) : adminMessagesTab === 'broadcast' ? (
          <div className="grid gap-3 lg:grid-cols-[minmax(20rem,24rem)_1fr]">
            <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-3">
              <div className="mb-2 text-xs font-semibold text-[color:var(--vf-text)]">Create broadcast notice</div>
              <div className="grid gap-2 text-xs">
                <label className="grid gap-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[color:var(--vf-text-muted)]">Title</span>
                  <input
                    value={adminNoticeTitle}
                    onChange={(event) => onSetAdminNoticeTitle(event.target.value)}
                    placeholder="Service maintenance tonight"
                    className="h-8 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 text-xs text-[color:var(--vf-text)]"
                  />
                </label>
                <label className="grid gap-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[color:var(--vf-text-muted)]">Message</span>
                  <textarea
                    value={adminNoticeMessage}
                    onChange={(event) => onSetAdminNoticeMessage(event.target.value)}
                    rows={5}
                    placeholder="Tell users what changed and what they should expect."
                    className="rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1.5 text-xs text-[color:var(--vf-text)]"
                  />
                </label>
                <label className="grid gap-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[color:var(--vf-text-muted)]">Details (optional)</span>
                  <textarea
                    value={adminNoticeDetails}
                    onChange={(event) => onSetAdminNoticeDetails(event.target.value)}
                    rows={3}
                    placeholder="Optional additional context for users."
                    className="rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1.5 text-xs text-[color:var(--vf-text)]"
                  />
                </label>
                <label className="grid gap-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[color:var(--vf-text-muted)]">Expires at</span>
                  <input
                    type="datetime-local"
                    value={adminNoticeExpiresAt}
                    onChange={(event) => onSetAdminNoticeExpiresAt(event.target.value)}
                    required
                    className="h-8 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 text-xs text-[color:var(--vf-text)]"
                  />
                </label>
                <button
                  onClick={() => onCreateAdminNotice()}
                  disabled={!canMutateBroadcastNotices || Boolean(isSaving)}
                  className="rounded border border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] px-2 py-1 text-xs font-semibold text-[color:var(--vf-accent-primary)] disabled:opacity-60"
                >
                  {isSaving === 'admin_notice_create' ? 'Creating...' : 'Create Broadcast'}
                </button>
                {adminUnlockRequired && !adminUnlockTokenPresent ? (
                  <div className="rounded border border-[color:var(--vf-accent-warning)]/30 bg-[color:var(--vf-accent-warning)]/10 px-2 py-1 text-xs text-[color:var(--vf-accent-warning)]">
                    Unlock is required for broadcast create/delete. Open the Unlock tab first.
                  </div>
                ) : null}
              </div>
            </div>

            <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[color:var(--vf-text)]">Broadcast notices</div>
                <button
                  onClick={() => onReloadAdminNotices()}
                  className="rounded border border-[color:var(--vf-border)]/40 px-2 py-1 text-xs font-semibold text-[color:var(--vf-text)]"
                >
                  {isLoadingAdminNotices ? 'Loading...' : 'Refresh'}
                </button>
              </div>
              {isLoadingAdminNotices ? (
                <div className="inline-flex items-center gap-2 text-xs text-[color:var(--vf-text-muted)]">
                  <Loader2 size={13} className="animate-spin" />
                  Loading broadcast notices...
                </div>
              ) : sortedAdminNotices.length === 0 ? (
                <div className="text-xs text-[color:var(--vf-text-muted)]">No broadcast notices yet.</div>
              ) : (
                <div className="space-y-2">
                  {sortedAdminNotices.map((notice: any) => {
                    const noticeId = String(notice.id || '').trim();
                    const statusToken = String(notice.status || '').trim().toLowerCase();
                    const statusClass = statusToken === 'deleted'
                      ? 'border-[color:var(--vf-accent-danger)]/30 bg-[color:var(--vf-accent-danger)]/10 text-[color:var(--vf-accent-danger)]'
                      : 'border-[color:var(--vf-accent-success)]/30 bg-[color:var(--vf-accent-success)]/10 text-[color:var(--vf-accent-success)]';
                    return (
                      <div key={noticeId || `${notice.title}-${notice.createdAt || notice.updatedAt || ''}`} className="rounded-lg border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-elevated)] p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="break-words text-xs font-semibold text-[color:var(--vf-text)]">{notice.title || '-'}</div>
                            <div className="mt-1 whitespace-pre-wrap break-words text-xs text-[color:var(--vf-text)]">{notice.message || '-'}</div>
                            {notice.details ? (
                              <div className="mt-1 whitespace-pre-wrap break-words text-xs text-[color:var(--vf-text-muted)]">{String(notice.details)}</div>
                            ) : null}
                          </div>
                          <button
                            onClick={() => onDeleteAdminNotice(notice)}
                            disabled={!canMutateBroadcastNotices || statusToken === 'deleted' || Boolean(isSaving)}
                            className="rounded border border-[color:var(--vf-border)]/40 px-2 py-1 text-xs font-semibold text-[color:var(--vf-text)] disabled:opacity-60"
                          >
                            {isSaving === `admin_notice_delete_${noticeId}` ? 'Deleting...' : 'Delete'}
                          </button>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1 text-xs">
                          <span className={`rounded border px-1.5 py-0.5 font-semibold ${statusClass}`}>{statusToken || 'active'}</span>
                          <span className="rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-1.5 py-0.5 text-[color:var(--vf-text-muted)]">
                            created {formatDate(notice.createdAt || notice.updatedAt || '')}
                          </span>
                          <span className="rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-1.5 py-0.5 text-[color:var(--vf-text-muted)]">
                            expires {formatDate(notice.expiresAt || '')}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-3">
              <div className="mb-2 text-xs font-semibold text-[color:var(--vf-text)]">
                {adminMessagesTab === 'critical' ? 'Critical queue' : 'Users queue'}
              </div>
              <div className="space-y-2">
                {isLoadingSupportConversations ? (
                  <div className="inline-flex items-center gap-2 text-xs text-[color:var(--vf-text-muted)]">
                    <Loader2 size={13} className="animate-spin" />
                    Loading conversations...
                  </div>
                ) : activeSupportConversations.length === 0 ? (
                  <div className="text-xs text-[color:var(--vf-text-muted)]">No conversations in this queue.</div>
                ) : (
                  activeSupportConversations.map((conversation: any) => {
                    const isSelected = conversation.conversationId === selectedSupportConversationId;
                    return (
                      <button
                        key={conversation.conversationId}
                        type="button"
                        onClick={() => onLoadConversationDetail(conversation.conversationId)}
                        className={`w-full rounded-lg border px-2 py-2 text-left text-xs transition ${
                          isSelected ? 'border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)]' : 'border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] hover:border-[color:var(--vf-accent-primary)]/30'
                        }`}
                      >
                        <div className="font-semibold text-[color:var(--vf-text)]">{conversation.userId || conversation.uid || conversation.conversationId}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <span className={`rounded border px-1.5 py-0.5 text-xs font-semibold ${supportStatusToneClass(conversation.status || '')}`}>
                            {String(conversation.status || 'open')}
                          </span>
                          <span className={`rounded border px-1.5 py-0.5 text-xs font-semibold ${supportPriorityToneClass(conversation.priority || '')}`}>
                            {String(conversation.priority || 'green')}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-[color:var(--vf-text-muted)]">
                          uid: {conversation.uid || '-'} | {formatDate(conversation.lastMessageAt)}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
                {!selectedSupportConversationId ? (
                  <div className="text-xs text-[color:var(--vf-text-muted)]">Select a conversation to view details.</div>
                ) : isLoadingSupportDetail ? (
                  <div className="inline-flex items-center gap-2 text-xs text-[color:var(--vf-text-muted)]">
                    <Loader2 size={13} className="animate-spin" />
                    Loading conversation...
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-[color:var(--vf-text)]">
                        Conversation {selectedSupportConversationId}
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className={`rounded border px-1.5 py-0.5 text-xs font-semibold ${supportStatusToneClass(selectedSupportConversation?.status || '')}`}>
                          {String(selectedSupportConversation?.status || '-')}
                        </span>
                        <span className={`rounded border px-1.5 py-0.5 text-xs font-semibold ${supportPriorityToneClass(selectedSupportConversation?.priority || '')}`}>
                          {String(selectedSupportConversation?.priority || '-')}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-2 rounded border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-2">
                      {selectedSupportMessages.length === 0 ? (
                        <div className="text-xs text-[color:var(--vf-text-muted)]">No messages found.</div>
                      ) : (
                        selectedSupportMessages.map((message: any) => (
                          <div key={message.messageId} className="rounded border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-2">
                            <div className="mb-1 text-xs font-semibold uppercase text-[color:var(--vf-text-muted)]">
                              {message.fromType} | {formatDate(message.createdAt)}
                            </div>
                            <div className="whitespace-pre-wrap break-words text-xs text-[color:var(--vf-text)]">{message.text || '-'}</div>
                          </div>
                        ))
                      )}
                    </div>
                    <textarea
                      value={supportReplyText}
                      onChange={(event) => onSetSupportReply(event.target.value)}
                      rows={3}
                      placeholder="Reply to this conversation"
                      className="w-full rounded border-[color:var(--vf-border)]/40 px-2 py-1.5 text-xs"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => onReplySupport()}
                        disabled={!canSupportReply || !selectedSupportConversationId || !supportReplyText.trim() || Boolean(isSaving)}
                        className="rounded border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] px-2 py-1 text-xs font-semibold text-[color:var(--vf-accent-primary)] disabled:opacity-60"
                      >
                        Send reply
                      </button>
                      <button
                        onClick={() => onResolveSupport()}
                        disabled={!canSupportReply || !selectedSupportConversationId || String(selectedSupportConversation?.status || '').trim().toLowerCase() === 'resolved' || Boolean(isSaving)}
                        className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 disabled:opacity-60"
                      >
                        Resolve
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {canSupportAiReview && (
                <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[color:var(--vf-text)]">Support AI policy</div>
                    {isLoadingSupportAiPolicy ? <Loader2 size={13} className="animate-spin text-[color:var(--vf-text-muted)]" /> : null}
                  </div>
                  {!supportAiPolicyDraft ? (
                    <div className="text-xs text-[color:var(--vf-text-muted)]">Policy not loaded.</div>
                  ) : (
                    <div className="grid gap-2 text-xs">
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(supportAiPolicyDraft.enabled)}
                          onChange={(event) => onUpdateSupportAiPolicyDraft({ enabled: event.target.checked })}
                          disabled={!canSupportAiConfig}
                        />
                        Enabled
                      </label>
                      <label className="grid gap-1">
                        <span className="text-xs font-semibold uppercase tracking-wide text-[color:var(--vf-text-muted)]">Confidence threshold</span>
                        <input
                          type="number"
                          min={0}
                          max={1}
                          step={0.01}
                          value={Number(supportAiPolicyDraft.confidenceThreshold || 0)}
                          onChange={(event) => onUpdateSupportAiPolicyDraft({ confidenceThreshold: Number(event.target.value) })}
                          disabled={!canSupportAiConfig}
                          className="h-8 rounded border-[color:var(--vf-border)]/40 px-2 text-xs"
                        />
                      </label>
                      <label className="grid gap-1">
                        <span className="text-xs font-semibold uppercase tracking-wide text-[color:var(--vf-text-muted)]">Max auto replies</span>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={Math.max(0, Math.floor(Number(supportAiPolicyDraft.maxAutoRepliesPerConversation || 0)))}
                          onChange={(event) => onUpdateSupportAiPolicyDraft({ maxAutoRepliesPerConversation: Number(event.target.value) })}
                          disabled={!canSupportAiConfig}
                          className="h-8 rounded border-[color:var(--vf-border)]/40 px-2 text-xs"
                        />
                      </label>
                      <label className="grid gap-1">
                        <span className="text-xs font-semibold uppercase tracking-wide text-[color:var(--vf-text-muted)]">Allowed actions (csv)</span>
                        <input
                          value={Array.isArray(supportAiPolicyDraft.allowedActions) ? supportAiPolicyDraft.allowedActions.join(', ') : ''}
                          onChange={(event) =>
                            onUpdateSupportAiPolicyDraft({
                              allowedActions: event.target.value.split(',').map((item: string) => item.trim()).filter(Boolean),
                            })
                          }
                          disabled={!canSupportAiConfig}
                          className="h-8 rounded border-[color:var(--vf-border)]/40 px-2 text-xs"
                        />
                      </label>
                      <label className="grid gap-1">
                        <span className="text-xs font-semibold uppercase tracking-wide text-[color:var(--vf-text-muted)]">Blocked topics (csv)</span>
                        <input
                          value={Array.isArray(supportAiPolicyDraft.blockedTopics) ? supportAiPolicyDraft.blockedTopics.join(', ') : ''}
                          onChange={(event) =>
                            onUpdateSupportAiPolicyDraft({
                              blockedTopics: event.target.value.split(',').map((item: string) => item.trim().toLowerCase()).filter(Boolean),
                            })
                          }
                          disabled={!canSupportAiConfig}
                          className="h-8 rounded border-[color:var(--vf-border)]/40 px-2 text-xs"
                        />
                      </label>
                      <label className="grid gap-1">
                        <span className="text-xs font-semibold uppercase tracking-wide text-[color:var(--vf-text-muted)]">Require human tags (csv)</span>
                        <input
                          value={Array.isArray(supportAiPolicyDraft.requireHumanForTags) ? supportAiPolicyDraft.requireHumanForTags.join(', ') : ''}
                          onChange={(event) =>
                            onUpdateSupportAiPolicyDraft({
                              requireHumanForTags: event.target.value.split(',').map((item: string) => item.trim().toLowerCase()).filter(Boolean),
                            })
                          }
                          disabled={!canSupportAiConfig}
                          className="h-8 rounded border-[color:var(--vf-border)]/40 px-2 text-xs"
                        />
                      </label>
                      <div className="mt-1">
                        <button
                          onClick={() => onSaveSupportAiPolicy()}
                          disabled={!canSupportAiConfig || Boolean(isSaving)}
                          className="rounded border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] px-2 py-1 text-xs font-semibold text-[color:var(--vf-accent-primary)] disabled:opacity-60"
                        >
                          Save AI policy
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {ADMIN_MESSAGES_TAB_ORDER.filter((tabId) => tabId !== adminMessagesTab).map((tabId) => (
        <div key={`admin-message-panel-${tabId}`} {...adminMessagesTabs.getPanelProps(tabId)} className="hidden" />
      ))}
    </section>
  );
};
