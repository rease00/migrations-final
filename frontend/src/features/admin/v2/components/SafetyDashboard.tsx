import React from 'react';
import { Shield, Key, MessageSquareText, UserCog, Loader2 } from 'lucide-react';
import { asNumber, formatDate } from '@/components/adminPanelHelpers';
import { sanitizeUiText } from '@/shared/ui/terminology';

interface SafetyDashboardProps {
  incidents: any[];
  isLoadingIncidents: boolean;
  featureFlags: any[];
  isLoadingFeatureFlags: boolean;
  automationRuns: any[];
  isLoadingAutomationRuns: boolean;
  moderationReports: any[];
  isLoadingModerationReports: boolean;
  onReloadSafety: () => void;
  onToggleFeatureFlag: (flag: any) => void;
  adminUnlockActive: boolean;
  canUseAdminUnlock: boolean;
  latestAdminUnlockKey: string;
  adminUnlockStatus: any;
  adminUnlockTokenPresent: boolean;
  onIssueUnlockKey: () => void;
  adminUnlockKeyInput: string;
  setAdminUnlockKeyInput: (v: string) => void;
  onVerifyUnlockKey: () => void;
  onClearLocalToken: () => void;
  onRefreshUnlockStatus: () => void;
  isIssuingAdminUnlockKey: boolean;
  isVerifyingAdminUnlockKey: boolean;
  isRefreshingAdminUnlockStatus: boolean;
  canSupportRead: boolean;
  adminMessagesTab: string;
  setAdminMessagesTab: (t: any) => void;
  supportSearch: string;
  setSupportSearch: (v: string) => void;
  onSearchSupport: (v: string) => void;
  onRefreshSupport: () => void;
  criticalSupportConversations: any[];
  userSupportConversations: any[];
  adminNotices: any[];
  filteredSupportConversations: any[];
  activeSupportConversations: any[];
  selectedSupportConversationId: string;
  onLoadSupportDetail: (id: string) => void;
  isLoadingSupportConversations: boolean;
  supportStatusToneClass: (status: string) => string;
  supportPriorityToneClass: (priority: string) => string;
  isLoadingSupportDetail: boolean;
  selectedSupportConversation: any;
  selectedSupportMessages: any[];
  supportReplyText: string;
  setSupportReplyText: (v: string) => void;
  onReplySupport: () => void;
  onResolveSupport: () => void;
  canSupportReply: boolean;
  canSupportAiReview: boolean;
  isLoadingSupportAiPolicy: boolean;
  supportAiPolicyDraft: any;
  canSupportAiConfig: boolean;
  updateSupportAiPolicyDraft: (patch: any) => void;
  onSaveSupportAiPolicy: () => void;
  adminNoticeTitle: string;
  setAdminNoticeTitle: (v: string) => void;
  adminNoticeMessage: string;
  setAdminNoticeMessage: (v: string) => void;
  adminNoticeDetails: string;
  setAdminNoticeDetails: (v: string) => void;
  adminNoticeExpiresAt: string;
  setAdminNoticeExpiresAt: (v: string) => void;
  handleCreateAdminNotice: () => void;
  canMutateBroadcastNotices: boolean;
  isSaving: string;
  isLoadingAdminNotices: boolean;
  sortedAdminNotices: any[];
  handleDeleteAdminNotice: (notice: any) => void;
  rbacSearch: string;
  setRbacSearch: (v: string) => void;
  onReloadRbac: (q: string) => void;
  canRbacRead: boolean;
  canRbacWrite: boolean;
  rbacCatalog: any;
  rbacAssignments: any[];
  isLoadingRbac: boolean;
  rbacDrafts: Record<string, any>;
  setRbacDraft: (uid: string, updater: (prev: any) => any) => void;
  isProtectedRbacAssignment: (assignment: any) => boolean;
  protectedRbacRows: Record<string, string>;
  onUpdateRbac: (uid: string, draft: any) => void;
  onEnableRbac: (uid: string) => void;
  onDisableRbac: (uid: string) => void;
}

export const SafetyDashboard: React.FC<SafetyDashboardProps> = ({
  incidents,
  isLoadingIncidents,
  featureFlags,
  isLoadingFeatureFlags,
  automationRuns,
  isLoadingAutomationRuns,
  moderationReports,
  isLoadingModerationReports,
  onReloadSafety,
  onToggleFeatureFlag,
  adminUnlockActive,
  canUseAdminUnlock,
  latestAdminUnlockKey,
  adminUnlockStatus,
  adminUnlockTokenPresent,
  onIssueUnlockKey,
  adminUnlockKeyInput,
  setAdminUnlockKeyInput,
  onVerifyUnlockKey,
  onClearLocalToken,
  onRefreshUnlockStatus,
  isIssuingAdminUnlockKey,
  isVerifyingAdminUnlockKey,
  isRefreshingAdminUnlockStatus,
  canSupportRead,
  adminMessagesTab,
  setAdminMessagesTab,
  supportSearch,
  setSupportSearch,
  onSearchSupport,
  onRefreshSupport,
  criticalSupportConversations,
  userSupportConversations,
  adminNotices,
  filteredSupportConversations,
  activeSupportConversations,
  selectedSupportConversationId,
  onLoadSupportDetail,
  isLoadingSupportConversations,
  supportStatusToneClass,
  supportPriorityToneClass,
  isLoadingSupportDetail,
  selectedSupportConversation,
  selectedSupportMessages,
  supportReplyText,
  setSupportReplyText,
  onReplySupport,
  onResolveSupport,
  canSupportReply,
  canSupportAiReview,
  isLoadingSupportAiPolicy,
  supportAiPolicyDraft,
  canSupportAiConfig,
  updateSupportAiPolicyDraft,
  onSaveSupportAiPolicy,
  adminNoticeTitle,
  setAdminNoticeTitle,
  adminNoticeMessage,
  setAdminNoticeMessage,
  adminNoticeDetails,
  setAdminNoticeDetails,
  adminNoticeExpiresAt,
  setAdminNoticeExpiresAt,
  handleCreateAdminNotice,
  canMutateBroadcastNotices,
  isSaving,
  isLoadingAdminNotices,
  sortedAdminNotices,
  handleDeleteAdminNotice,
  rbacSearch,
  setRbacSearch,
  onReloadRbac,
  canRbacRead,
  canRbacWrite,
  rbacCatalog,
  rbacAssignments,
  isLoadingRbac,
  rbacDrafts,
  setRbacDraft,
  isProtectedRbacAssignment,
  protectedRbacRows,
  onUpdateRbac,
  onEnableRbac,
  onDisableRbac,
}) => {
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
            <Shield size={16} className="text-indigo-600" />
            Safety Center
          </div>
          <button
            onClick={onReloadSafety}
            className="rounded border border-gray-200 px-2 py-1 text-[10px] font-semibold text-gray-700 hover:bg-gray-50"
          >
            {isLoadingIncidents || isLoadingFeatureFlags || isLoadingAutomationRuns || isLoadingModerationReports ? 'Refreshing...' : 'Refresh Safety'}
          </button>
        </div>
        <div className="grid gap-3 lg:grid-cols-2 text-xs">
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="mb-2 font-semibold text-gray-800">Incidents and flags</div>
            <div className="space-y-2">
              {(incidents || []).slice(0, 4).map((incident) => (
                <div key={incident.incidentId} className="rounded-lg border border-gray-200 bg-white p-2">
                  <div className="font-semibold text-gray-800">{incident.title}</div>
                  <div className="text-[11px] text-gray-500">{incident.severity} • {incident.status}</div>
                </div>
              ))}
              <div className="grid grid-cols-2 gap-2">
                {(featureFlags || []).slice(0, 4).map((flag) => (
                  <button
                    key={flag.key}
                    onClick={() => onToggleFeatureFlag(flag)}
                    className={`rounded-lg border px-2 py-2 text-left text-[11px] font-semibold transition ${
                      flag.enabled ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-gray-200 bg-white text-gray-700 hover:border-indigo-200'
                    }`}
                  >
                    {flag.key}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="mb-2 font-semibold text-gray-800">Automation and moderation</div>
            <div className="space-y-2">
              {(automationRuns || []).slice(0, 4).map((run) => (
                <div key={run.runId} className="rounded-lg border border-gray-200 bg-white p-2">
                  <div className="font-semibold text-gray-800">{run.feature}</div>
                  <div className="text-[11px] text-gray-500">{run.status} • {run.model}</div>
                </div>
              ))}
              {(moderationReports || []).slice(0, 3).map((report) => (
                <div key={report.reportId} className="rounded-lg border border-gray-200 bg-white p-2">
                  <div className="font-semibold text-gray-800">{report.subjectType}: {report.reason}</div>
                  <div className="text-[11px] text-gray-500">{report.status}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
            <Key size={16} className="text-indigo-600" />
            Admin Mutation Unlock
          </div>
          <div className={`rounded px-2 py-1 text-[11px] font-semibold ${
            adminUnlockActive ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
          }`}>
            {adminUnlockActive ? 'Unlocked' : 'Locked'}
          </div>
        </div>
        {!canUseAdminUnlock ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">
            Unlock not required for your current read-only permissions.
          </div>
        ) : (
          <div className="space-y-2 text-xs">
            <div className="grid gap-2 md:grid-cols-2">
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                <div>Issued key: <strong>{latestAdminUnlockKey || '-'}</strong></div>
                <div>Key expires: <strong>{formatDate(adminUnlockStatus?.keyExpiresAt || '')}</strong></div>
                <div>Attempts left: <strong>{asNumber(adminUnlockStatus?.attemptsRemaining || 0)}</strong></div>
              </div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                <div>Unlocked until: <strong>{formatDate(adminUnlockStatus?.unlockExpiresAt || '')}</strong></div>
                <div>Locked until: <strong>{formatDate(adminUnlockStatus?.lockedUntil || '')}</strong></div>
                <div>Tab token: <strong>{adminUnlockTokenPresent ? 'present' : 'missing'}</strong></div>
                <div className="mt-1 text-[10px] text-gray-500">Token stays in memory only and clears on refresh.</div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onIssueUnlockKey}
                disabled={isIssuingAdminUnlockKey}
                className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 disabled:opacity-60 hover:bg-indigo-100"
              >
                {isIssuingAdminUnlockKey ? 'Issuing...' : 'Issue Key'}
              </button>
              <input
                value={adminUnlockKeyInput}
                onChange={(event) => setAdminUnlockKeyInput(event.target.value.toUpperCase())}
                placeholder="Enter unlock key"
                className="h-8 min-w-[14rem] rounded border border-gray-200 px-2 font-mono text-[11px]"
              />
              <button
                onClick={onVerifyUnlockKey}
                disabled={isVerifyingAdminUnlockKey}
                className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 disabled:opacity-60 hover:bg-emerald-100"
              >
                {isVerifyingAdminUnlockKey ? 'Verifying...' : 'Verify & Unlock'}
              </button>
              <button
                onClick={onClearLocalToken}
                className="rounded border border-gray-200 px-2 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
              >
                Clear Local Token
              </button>
              <button
                onClick={onRefreshUnlockStatus}
                disabled={isRefreshingAdminUnlockStatus}
                className="rounded border border-gray-200 px-2 py-1 text-[11px] font-semibold text-gray-700 disabled:opacity-60 hover:bg-gray-50"
              >
                {isRefreshingAdminUnlockStatus ? 'Refreshing...' : 'Refresh Status'}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
            <MessageSquareText size={16} className="text-indigo-600" />
            Messages
          </div>
          {adminMessagesTab === 'broadcast' ? (
            <div className="text-xs text-gray-500">Broadcast notices are managed below.</div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={supportSearch}
                onChange={(event) => setSupportSearch(event.target.value)}
                placeholder="Search uid, userId, status"
                className="h-8 w-52 rounded border border-gray-200 px-2 text-xs"
              />
              <button
                onClick={() => onSearchSupport(supportSearch)}
                className="h-8 rounded border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                Search
              </button>
              <button
                onClick={onRefreshSupport}
                className="h-8 rounded border border-gray-200 px-2.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Refresh
              </button>
            </div>
          )}
        </div>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="rounded border border-red-200 bg-red-50 px-2 py-1 font-semibold text-red-700">
            Critical: {criticalSupportConversations.length}
          </span>
          <span className="rounded border border-blue-200 bg-blue-50 px-2 py-1 font-semibold text-blue-700">
            Users: {userSupportConversations.length}
          </span>
          <span className="rounded border border-violet-200 bg-violet-50 px-2 py-1 font-semibold text-violet-700">
            Broadcast: {adminNotices.length}
          </span>
          <span className="rounded border border-gray-200 bg-gray-50 px-2 py-1 text-gray-600">
            Total: {filteredSupportConversations.length}
          </span>
        </div>

        <div className="mb-3 inline-flex rounded-lg border border-gray-200 p-0.5">
          {(['critical', 'users', 'broadcast'] as const).map((tabId) => (
            <button
              key={tabId}
              onClick={() => setAdminMessagesTab(tabId)}
              className={`rounded px-3 py-1 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${
                adminMessagesTab === tabId ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              {tabId.charAt(0).toUpperCase() + tabId.slice(1)}
            </button>
          ))}
        </div>

        <div className={!canSupportRead ? '' : adminMessagesTab === 'broadcast' ? 'space-y-3' : 'grid gap-3 lg:grid-cols-[minmax(18rem,22rem)_1fr]'}>
          {!canSupportRead ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">Missing `support.read` permission.</div>
          ) : adminMessagesTab === 'broadcast' ? (
            <div className="grid gap-3 lg:grid-cols-[minmax(20rem,24rem)_1fr]">
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
                <div className="mb-2 text-xs font-semibold text-gray-700">Create broadcast notice</div>
                <div className="grid gap-2">
                  <label className="grid gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Title</span>
                    <input
                      value={adminNoticeTitle}
                      onChange={(event) => setAdminNoticeTitle(event.target.value)}
                      placeholder="Service maintenance tonight"
                      className="h-8 rounded border border-gray-200 px-2 text-xs"
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Message</span>
                    <textarea
                      value={adminNoticeMessage}
                      onChange={(event) => setAdminNoticeMessage(event.target.value)}
                      rows={5}
                      placeholder="Tell users what changed..."
                      className="rounded border border-gray-200 px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Details (optional)</span>
                    <textarea
                      value={adminNoticeDetails}
                      onChange={(event) => setAdminNoticeDetails(event.target.value)}
                      rows={3}
                      placeholder="Optional additional context..."
                      className="rounded border border-gray-200 px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Expires at</span>
                    <input
                      type="datetime-local"
                      value={adminNoticeExpiresAt}
                      onChange={(event) => setAdminNoticeExpiresAt(event.target.value)}
                      className="h-8 rounded border border-gray-200 px-2 text-xs"
                    />
                  </label>
                  <button
                    onClick={handleCreateAdminNotice}
                    disabled={!canMutateBroadcastNotices || Boolean(isSaving)}
                    className="rounded border border-violet-200 bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-700 disabled:opacity-60 hover:bg-violet-100"
                  >
                    {isSaving === 'admin_notice_create' ? 'Creating...' : 'Create Broadcast'}
                  </button>
                </div>
              </div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-gray-700">Broadcast notices</div>
                </div>
                {isLoadingAdminNotices ? (
                  <div className="inline-flex items-center gap-2 text-xs text-gray-500">
                    <Loader2 size={13} className="animate-spin" />
                    Loading broadcast notices...
                  </div>
                ) : sortedAdminNotices.length === 0 ? (
                  <div className="text-xs text-gray-500">No broadcast notices yet.</div>
                ) : (
                  <div className="space-y-2">
                    {sortedAdminNotices.map((notice) => {
                      const noticeId = String(notice.id || '').trim();
                      const statusToken = String(notice.status || '').trim().toLowerCase();
                      const statusClass = statusToken === 'deleted'
                        ? 'border-red-200 bg-red-50 text-red-700'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700';
                      return (
                        <div key={noticeId || `${notice.title}-${notice.createdAt}`} className="rounded-lg border border-gray-200 bg-white p-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="break-words text-xs font-semibold text-gray-800">{notice.title || '-'}</div>
                              <div className="mt-1 whitespace-pre-wrap break-words text-xs text-gray-700">{notice.message || '-'}</div>
                            </div>
                            <button
                              onClick={() => handleDeleteAdminNotice(notice)}
                              disabled={!canMutateBroadcastNotices || statusToken === 'deleted' || Boolean(isSaving)}
                              className="rounded border border-gray-200 px-2 py-1 text-[11px] font-semibold text-gray-700 disabled:opacity-60 hover:bg-gray-50"
                            >
                              Delete
                            </button>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px]">
                            <span className={`rounded border px-1.5 py-0.5 font-semibold ${statusClass}`}>{statusToken || 'active'}</span>
                            <span className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-gray-600">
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
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
              <div className="mb-2 text-xs font-semibold text-gray-700">
                {adminMessagesTab === 'critical' ? 'Critical queue' : 'Users queue'}
              </div>
              <div className="space-y-2">
                {isLoadingSupportConversations ? (
                  <div className="inline-flex items-center gap-2 text-xs text-gray-500">
                    <Loader2 size={13} className="animate-spin" />
                    Loading conversations...
                  </div>
                ) : activeSupportConversations.length === 0 ? (
                  <div className="text-xs text-gray-500">No conversations in this queue.</div>
                ) : (
                  activeSupportConversations.map((conversation) => {
                    const isSelected = conversation.conversationId === selectedSupportConversationId;
                    return (
                      <button
                        key={conversation.conversationId}
                        type="button"
                        onClick={() => onLoadSupportDetail(conversation.conversationId)}
                        className={`w-full rounded-lg border px-2 py-2 text-left text-xs transition ${
                          isSelected ? 'border-indigo-300 bg-indigo-50 shadow-sm' : 'border-gray-200 bg-white hover:border-indigo-200'
                        }`}
                      >
                        <div className="font-semibold text-gray-800">{conversation.userId || conversation.uid || conversation.conversationId}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${supportStatusToneClass(conversation.status || '')}`}>
                            {String(conversation.status || 'open')}
                          </span>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${supportPriorityToneClass(conversation.priority || '')}`}>
                            {String(conversation.priority || 'green')}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
                {!selectedSupportConversationId ? (
                  <div className="text-xs text-gray-500">Select a conversation to view details.</div>
                ) : isLoadingSupportDetail ? (
                  <div className="inline-flex items-center gap-2 text-xs text-gray-500">
                    <Loader2 size={13} className="animate-spin" />
                    Loading conversation...
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-gray-800">Conversation {selectedSupportConversationId}</div>
                    </div>
                    <div className="space-y-2 rounded border border-gray-200 bg-white p-2 max-h-64 overflow-y-auto">
                      {selectedSupportMessages.map((message) => (
                        <div key={message.messageId} className="rounded border border-gray-100 bg-gray-50 p-2">
                          <div className="mb-1 text-[10px] font-semibold uppercase text-gray-500">{message.fromType} | {formatDate(message.createdAt)}</div>
                          <div className="whitespace-pre-wrap break-words text-xs text-gray-800">{message.text || '-'}</div>
                        </div>
                      ))}
                    </div>
                    <textarea
                      value={supportReplyText}
                      onChange={(event) => setSupportReplyText(event.target.value)}
                      rows={3}
                      placeholder="Reply to this conversation"
                      className="w-full rounded border border-gray-200 px-2 py-1.5 text-xs"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={onReplySupport}
                        disabled={!canSupportReply || !selectedSupportConversationId || !supportReplyText.trim() || Boolean(isSaving)}
                        className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 disabled:opacity-60 hover:bg-indigo-100"
                      >
                        Send reply
                      </button>
                      <button
                        onClick={onResolveSupport}
                        disabled={!canSupportReply || !selectedSupportConversationId || String(selectedSupportConversation?.status || '').toLowerCase() === 'resolved' || Boolean(isSaving)}
                        className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 disabled:opacity-60 hover:bg-emerald-100"
                      >
                        Resolve
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {canSupportAiReview && (
                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
                  <div className="mb-2 font-semibold text-gray-800">Support AI policy</div>
                  <div className="grid gap-2">
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" checked={Boolean(supportAiPolicyDraft?.enabled)} onChange={(e) => updateSupportAiPolicyDraft({ enabled: e.target.checked })} disabled={!canSupportAiConfig} />
                      Enabled
                    </label>
                    <button onClick={onSaveSupportAiPolicy} disabled={!canSupportAiConfig || Boolean(isSaving)} className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100">Save AI policy</button>
                  </div>
                </div>
              )}
            </div>
            </>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
            <UserCog size={16} className="text-indigo-600" />
            Access Control
          </div>
          <div className="flex items-center gap-2">
            <input
              value={rbacSearch}
              onChange={(e) => setRbacSearch(e.target.value)}
              placeholder="Search operator uid"
              className="h-9 w-44 rounded-lg border border-gray-200 px-2.5 text-xs"
            />
            <button
              onClick={() => onReloadRbac(rbacSearch)}
              className="h-9 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              Refresh
            </button>
          </div>
        </div>
        {!canRbacRead ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">Missing `rbac.read` permission.</div>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="max-h-64 overflow-auto rounded-xl border border-gray-100">
              <table className="min-w-full text-xs">
                <thead className="sticky top-0 bg-gray-50 text-gray-600">
                  <tr><th className="px-2 py-2 text-left">UID</th><th className="px-2 py-2 text-left">Role</th><th className="px-2 py-2 text-left">Status</th><th className="px-2 py-2 text-left">Actions</th></tr>
                </thead>
                <tbody>
                  {isLoadingRbac && <tr><td colSpan={4} className="px-2 py-4 text-center"><Loader2 size={14} className="mx-auto animate-spin" /></td></tr>}
                  {!isLoadingRbac && rbacAssignments.map((assignment) => {
                    const draft = rbacDrafts[assignment.uid] || { role: assignment.role, status: assignment.status };
                    const isProtected = isProtectedRbacAssignment(assignment);
                    return (
                      <tr key={assignment.uid} className="border-t border-gray-100">
                        <td className="px-2 py-2"><div className="font-semibold">{assignment.uid}</div></td>
                        <td className="px-2 py-2">
                          <select value={draft.role} onChange={(e) => setRbacDraft(assignment.uid, (p) => ({ ...p, role: e.target.value }))} disabled={!canRbacWrite || isProtected} className="h-8 rounded border border-gray-200 px-2 text-xs">
                            {(rbacCatalog?.roles || []).map((r: string) => <option key={r} value={r}>{r}</option>)}
                          </select>
                        </td>
                        <td className="px-2 py-2">
                          <select value={draft.status} onChange={(e) => setRbacDraft(assignment.uid, (p) => ({ ...p, status: e.target.value }))} disabled={!canRbacWrite || isProtected} className="h-8 rounded border border-gray-200 px-2 text-xs">
                            <option value="active">active</option><option value="disabled">disabled</option>
                          </select>
                        </td>
                        <td className="px-2 py-2">
                          {canRbacWrite && !isProtected && (
                            <div className="flex gap-1">
                              <button onClick={() => onUpdateRbac(assignment.uid, draft)} className="rounded border border-indigo-200 px-2 py-1 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50">Save</button>
                              {assignment.status === 'disabled' 
                                ? <button onClick={() => onEnableRbac(assignment.uid)} className="rounded border border-emerald-200 px-2 py-1 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-50">Enable</button>
                                : <button onClick={() => onDisableRbac(assignment.uid)} className="rounded border border-red-200 px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-50">Disable</button>
                              }
                            </div>
                          )}
                          {isProtected && <span className="text-amber-700 font-semibold">Protected</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
