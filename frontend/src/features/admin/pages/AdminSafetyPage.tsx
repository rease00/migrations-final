import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { useAdminPermissions } from '../context/AdminPermissionContext';
import { useManagedTabs } from '@/shared/ui/tabs';
import { useConfirmDialog } from '@/ui/useConfirmDialog';
import { AdminSafetyPanel } from '../components/panels/AdminSafetyPanel';
import { AdminUnlockPanel } from '../components/panels/AdminUnlockPanel';
import { AdminMessagesPanel } from '../components/panels/AdminMessagesPanel';
import { sanitizeUiText } from '@/shared/ui/terminology';
import {
  ADMIN_MESSAGES_TAB_ORDER,
  DEFAULT_ADMIN_MESSAGES_TAB,
  type AdminMessagesTab,
  segmentSupportConversations,
} from '@/features/admin/model/messages';
import { getAdminUnlockToken, clearAdminUnlockToken } from '@/services/adminService';
import {
  fetchAdminIncidents,
  fetchAdminFeatureFlags,
  fetchAdminAutomationRuns,
  fetchAdminModerationReports,
  patchAdminFeatureFlag,
  fetchAdminSessionUnlockStatus,
  issueAdminSessionUnlock,
  verifyAdminSessionUnlock,
  fetchAdminSupportConversations,
  fetchAdminSupportConversationById,
  fetchAdminBroadcastNotices,
  fetchAdminSupportAiPolicy,
  createAdminBroadcastNotice,
  deleteAdminBroadcastNotice,
  replyAdminSupportConversation,
  resolveAdminSupportConversation,
  patchAdminSupportAiPolicy,
  type AdminIncident,
  type AdminFeatureFlag,
  type AdminAutomationRun,
  type AdminNotice,
  type SupportConversation,
  type SupportMessage,
  type SupportAiPolicy,
} from '@/services/adminService';

interface AdminSafetyPageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  withSaving: <T>(key: string, action: () => Promise<T>, fallback?: string) => Promise<T>;
  isSaving: string;
}

const formatDate = (value?: string | null): string => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleString();
};

export const AdminSafetyPage: React.FC<AdminSafetyPageProps> = ({
  adminApiBaseUrl,
  onToast,
  withSaving,
  isSaving,
}) => {
  const perms = useAdminPermissions();
  const { confirm: confirmAction, ConfirmDialog } = useConfirmDialog();

  // Safety Center state
  const [incidents, setIncidents] = useState<AdminIncident[]>([]);
  const [featureFlags, setFeatureFlags] = useState<AdminFeatureFlag[]>([]);
  const [automationRuns, setAutomationRuns] = useState<AdminAutomationRun[]>([]);
  const [moderationReports, setModerationReports] = useState<any[]>([]);
  const [isLoadingIncidents, setIsLoadingIncidents] = useState(false);
  const [isLoadingFeatureFlags, setIsLoadingFeatureFlags] = useState(false);
  const [isLoadingAutomationRuns, setIsLoadingAutomationRuns] = useState(false);
  const [isLoadingModerationReports, setIsLoadingModerationReports] = useState(false);

  // Admin Unlock state
  const [adminUnlockStatusPayload, setAdminUnlockStatusPayload] = useState<any | null>(null);
  const [adminUnlockKeyInput, setAdminUnlockKeyInput] = useState('');
  const [latestAdminUnlockKey, setLatestAdminUnlockKey] = useState('');
  const [isIssuingAdminUnlockKey, setIsIssuingAdminUnlockKey] = useState(false);
  const [isVerifyingAdminUnlockKey, setIsVerifyingAdminUnlockKey] = useState(false);
  const [isRefreshingAdminUnlockStatus, setIsRefreshingAdminUnlockStatus] = useState(false);

  // Messages state
  const [adminMessagesTab, setAdminMessagesTab] = useState<AdminMessagesTab>(DEFAULT_ADMIN_MESSAGES_TAB);
  const [supportConversations, setSupportConversations] = useState<SupportConversation[]>([]);
  const [selectedSupportConversationId, setSelectedSupportConversationId] = useState('');
  const [selectedSupportConversation, setSelectedSupportConversation] = useState<SupportConversation | null>(null);
  const [selectedSupportMessages, setSelectedSupportMessages] = useState<SupportMessage[]>([]);
  const [supportSearch, setSupportSearch] = useState('');
  const [supportReplyText, setSupportReplyText] = useState('');
  const [supportAiPolicy, setSupportAiPolicy] = useState<SupportAiPolicy | null>(null);
  const [supportAiPolicyDraft, setSupportAiPolicyDraft] = useState<SupportAiPolicy | null>(null);
  const [adminNotices, setAdminNotices] = useState<AdminNotice[]>([]);
  const [adminNoticeTitle, setAdminNoticeTitle] = useState('');
  const [adminNoticeMessage, setAdminNoticeMessage] = useState('');
  const [adminNoticeDetails, setAdminNoticeDetails] = useState('');
  const [adminNoticeExpiresAt, setAdminNoticeExpiresAt] = useState('');
  const [isLoadingSupportConversations, setIsLoadingSupportConversations] = useState(false);
  const [isLoadingSupportDetail, setIsLoadingSupportDetail] = useState(false);
  const [isLoadingSupportAiPolicy, setIsLoadingSupportAiPolicy] = useState(false);
  const [isLoadingAdminNotices, setIsLoadingAdminNotices] = useState(false);

  const adminMessagesTabs = useManagedTabs({
    items: ADMIN_MESSAGES_TAB_ORDER.map((id) => ({ id })),
    activeId: adminMessagesTab,
    onChange: setAdminMessagesTab,
    label: 'Support message sections',
    idBase: 'admin-message-sections',
  });

  // Derived values
  const adminUnlockStatus = adminUnlockStatusPayload?.status || null;
  const adminUnlockRequired = Boolean(adminUnlockStatus?.unlockRequired);
  const adminUnlockTokenPresent = Boolean(getAdminUnlockToken());
  const adminUnlockActive = Boolean(adminUnlockStatus?.isUnlocked) && adminUnlockTokenPresent;
  const canMutateBroadcastNotices = perms.canSupportReply && (!adminUnlockRequired || adminUnlockTokenPresent);

  // ---- Data Fetching ----

  const refreshSafety = useCallback(() => {
    void reloadIncidentsSafely();
    void reloadFeatureFlagsSafely();
    void reloadAutomationRunsSafely();
    void reloadModerationReportsSafely();
  }, []);

  const reloadIncidentsSafely = useCallback(async () => {
    setIsLoadingIncidents(true);
    try { setIncidents(await fetchAdminIncidents(adminApiBaseUrl) as any); }
    catch { onToast('Failed to load incidents.', 'error'); }
    finally { setIsLoadingIncidents(false); }
  }, [adminApiBaseUrl, onToast]);

  const reloadFeatureFlagsSafely = useCallback(async () => {
    setIsLoadingFeatureFlags(true);
    try { setFeatureFlags(await fetchAdminFeatureFlags(adminApiBaseUrl) as any); }
    catch { onToast('Failed to load feature flags.', 'error'); }
    finally { setIsLoadingFeatureFlags(false); }
  }, [adminApiBaseUrl, onToast]);

  const reloadAutomationRunsSafely = useCallback(async () => {
    setIsLoadingAutomationRuns(true);
    try { setAutomationRuns(await fetchAdminAutomationRuns(adminApiBaseUrl) as any); }
    catch { onToast('Failed to load automation runs.', 'error'); }
    finally { setIsLoadingAutomationRuns(false); }
  }, [adminApiBaseUrl, onToast]);

  const reloadModerationReportsSafely = useCallback(async () => {
    setIsLoadingModerationReports(true);
    try { setModerationReports(await fetchAdminModerationReports(adminApiBaseUrl) as any); }
    catch { onToast('Failed to load moderation reports.', 'error'); }
    finally { setIsLoadingModerationReports(false); }
  }, [adminApiBaseUrl, onToast]);

  const handlePatchFeatureFlag = async (key: string, enabled: boolean) => {
    await patchAdminFeatureFlag(key, { enabled }, adminApiBaseUrl);
    await reloadFeatureFlagsSafely();
  };

  // Admin Unlock handlers
  const reloadAdminUnlockStatusSafely = useCallback(async () => {
    setIsRefreshingAdminUnlockStatus(true);
    try {
      const payload = await fetchAdminSessionUnlockStatus(adminApiBaseUrl);
      setAdminUnlockStatusPayload(payload);
      const expiresMs = Number(payload?.status?.unlockExpiresAtMs || 0);
      if (expiresMs > 0 && expiresMs <= Date.now()) clearAdminUnlockToken();
    } catch { onToast('Failed to load admin unlock status.', 'error'); }
    finally { setIsRefreshingAdminUnlockStatus(false); }
  }, [adminApiBaseUrl, onToast]);

  const handleIssueAdminUnlockKey = async () => {
    setIsIssuingAdminUnlockKey(true);
    try {
      clearAdminUnlockToken();
      const payload = await issueAdminSessionUnlock(adminApiBaseUrl) as any;
      const key = String(payload?.unlockKey || '').toUpperCase();
      setLatestAdminUnlockKey(key);
      setAdminUnlockKeyInput(key);
      if (payload?.status) setAdminUnlockStatusPayload({ ok: Boolean(payload.ok), ...(payload.uid ? { uid: payload.uid } : {}), status: payload.status });
      else await reloadAdminUnlockStatusSafely();
      onToast('Admin unlock key issued.', 'success');
    } catch { onToast('Failed to issue admin unlock key.', 'error'); }
    finally { setIsIssuingAdminUnlockKey(false); }
  };

  const handleVerifyAdminUnlockKey = async () => {
    const key = (adminUnlockKeyInput || '').trim();
    if (!key) { onToast('Enter unlock key first.', 'info'); return; }
    setIsVerifyingAdminUnlockKey(true);
    try {
      const payload = await verifyAdminSessionUnlock(key, adminApiBaseUrl);
      if (payload?.status) setAdminUnlockStatusPayload({ ok: Boolean(payload.ok), ...(payload.uid ? { uid: payload.uid } : {}), status: payload.status });
      else await reloadAdminUnlockStatusSafely();
      setAdminUnlockKeyInput('');
      onToast('Admin session unlocked for 15 minutes.', 'success');
    } catch { onToast('Invalid unlock key.', 'error'); }
    finally { setIsVerifyingAdminUnlockKey(false); }
  };

  const handleClearAdminUnlockToken = () => { clearAdminUnlockToken(); onToast('Admin unlock token cleared.', 'info'); };

  // Support Conversation handlers
  const reloadSupportConversationsSafely = useCallback(async (query?: string) => {
    setIsLoadingSupportConversations(true);
    try {
      const rows = await fetchAdminSupportConversations(adminApiBaseUrl, {
        ...(query?.trim() ? { q: query.trim() } : {}), limit: 200,
      });
      setSupportConversations(rows);
      setSelectedSupportConversation((prev) => {
        if (!prev) return null;
        return rows.find((r) => r.conversationId === prev.conversationId) || null;
      });
      if (selectedSupportConversationId && !rows.some((r) => r.conversationId === selectedSupportConversationId)) {
        setSelectedSupportConversationId('');
        setSelectedSupportMessages([]);
      }
    } catch { onToast('Failed to load support conversations.', 'error'); }
    finally { setIsLoadingSupportConversations(false); }
  }, [adminApiBaseUrl, onToast]);

  const loadSupportConversationDetailSafely = async (conversationId: string) => {
    if (!conversationId.trim()) return;
    setIsLoadingSupportDetail(true);
    try {
      const payload = await fetchAdminSupportConversationById(conversationId.trim(), adminApiBaseUrl);
      setSelectedSupportConversationId(conversationId);
      setSelectedSupportConversation(payload.conversation);
      setSelectedSupportMessages(Array.isArray(payload.messages) ? payload.messages : []);
    } catch { onToast('Failed to load conversation.', 'error'); }
    finally { setIsLoadingSupportDetail(false); }
  };

  const reloadAdminNoticesSafely = useCallback(async (): Promise<boolean> => {
    setIsLoadingAdminNotices(true);
    try {
      setAdminNotices(await fetchAdminBroadcastNotices(adminApiBaseUrl) as any);
      return true;
    } catch { onToast('Failed to load broadcast notices.', 'error', { showForbidden: true } as any); return false; }
    finally { setIsLoadingAdminNotices(false); }
  }, [adminApiBaseUrl, onToast]);

  const handleReplySupportConversation = async () => {
    const id = selectedSupportConversationId.trim();
    const text = supportReplyText.trim();
    if (!id) { onToast('Select a conversation first.', 'info'); return; }
    if (!text) { onToast('Reply text is required.', 'info'); return; }
    await withSaving('support_reply', async () => {
      await replyAdminSupportConversation(adminApiBaseUrl, id, text);
      setSupportReplyText('');
      await reloadSupportConversationsSafely(supportSearch);
      await loadSupportConversationDetailSafely(id);
      onToast('Support reply sent.', 'success');
    });
  };

  const handleResolveSupportConversation = async () => {
    const id = selectedSupportConversationId.trim();
    if (!id) { onToast('Select a conversation first.', 'info'); return; }
    await withSaving('support_resolve', async () => {
      await resolveAdminSupportConversation(adminApiBaseUrl, id);
      await reloadSupportConversationsSafely(supportSearch);
      await loadSupportConversationDetailSafely(id);
      onToast('Support conversation resolved.', 'success');
    });
  };

  const handleSaveSupportAiPolicy = async () => {
    if (!supportAiPolicyDraft || !perms.canSupportAiConfig) return;
    await withSaving('support_ai_policy', async () => {
      const next = await patchAdminSupportAiPolicy(adminApiBaseUrl, {
        enabled: Boolean(supportAiPolicyDraft.enabled),
        confidenceThreshold: Math.max(0, Math.min(1, Number(supportAiPolicyDraft.confidenceThreshold || 0))),
        maxAutoRepliesPerConversation: Math.max(0, Math.floor(Number(supportAiPolicyDraft.maxAutoRepliesPerConversation || 0))),
        allowedActions: Array.isArray(supportAiPolicyDraft.allowedActions) ? supportAiPolicyDraft.allowedActions.map((s: string) => s.trim()).filter(Boolean) : [],
        blockedTopics: Array.isArray(supportAiPolicyDraft.blockedTopics) ? supportAiPolicyDraft.blockedTopics.map((s: string) => s.trim().toLowerCase()).filter(Boolean) : [],
        requireHumanForTags: Array.isArray(supportAiPolicyDraft.requireHumanForTags) ? supportAiPolicyDraft.requireHumanForTags.map((s: string) => s.trim().toLowerCase()).filter(Boolean) : [],
      });
      setSupportAiPolicy(next);
      setSupportAiPolicyDraft(next);
      onToast('Support AI policy updated.', 'success');
    });
  };

  const updateSupportAiPolicyDraft = (patch: Partial<SupportAiPolicy>) => {
    setSupportAiPolicyDraft((prev) => ({
      ...(prev || supportAiPolicy || { enabled: true, confidenceThreshold: 0.78, maxAutoRepliesPerConversation: 2, allowedActions: ['classify_message', 'retrieve_kb_snippets', 'emit_support_reply'], blockedTopics: ['legal_notice', 'fraud', 'chargeback'], requireHumanForTags: ['billing_dispute', 'account_lock', 'security'] }),
      ...patch,
    }));
  };

  const handleCreateAdminNotice = async () => {
    if (!perms.canSupportReply) { onToast('Missing support.reply permission.', 'info'); return; }
    if (adminUnlockRequired && !adminUnlockTokenPresent) { onToast('Unlock required.', 'info'); return; }
    const message = sanitizeUiText(adminNoticeMessage.trim());
    if (!message) { onToast('Message is required.', 'info'); return; }
    const expiresAtInput = adminNoticeExpiresAt.trim();
    if (!expiresAtInput) { onToast('Expiry is required.', 'info'); return; }
    const parsedExpiry = new Date(expiresAtInput);
    if (isNaN(parsedExpiry.getTime()) || parsedExpiry.getTime() <= Date.now()) {
      onToast('Enter a valid future expiry.', 'info'); return;
    }
    await withSaving('admin_notice_create', async () => {
      await createAdminBroadcastNotice({
        ...(adminNoticeTitle.trim() ? { title: sanitizeUiText(adminNoticeTitle.trim()) } : {}),
        message, ...(adminNoticeDetails.trim() ? { details: sanitizeUiText(adminNoticeDetails.trim()) } : {}),
        expiresAt: parsedExpiry.toISOString(),
      }, adminApiBaseUrl);
      setAdminNoticeTitle(''); setAdminNoticeMessage(''); setAdminNoticeDetails(''); setAdminNoticeExpiresAt('');
      await reloadAdminNoticesSafely();
      onToast('Broadcast notice created.', 'success');
    });
  };

  const handleDeleteAdminNotice = async (notice: AdminNotice) => {
    const noticeId = String((notice as any).id || '').trim();
    if (!noticeId || !perms.canSupportReply) return;
    if (adminUnlockRequired && !adminUnlockTokenPresent) { onToast('Unlock required.', 'info'); return; }
    const ok = await confirmAction({
      title: `Delete broadcast notice "${(notice as any).title || noticeId}"?`,
      description: 'This cannot be undone.', confirmLabel: 'Delete notice', variant: 'danger',
    });
    if (!ok) return;
    await withSaving(`admin_notice_delete_${noticeId}`, async () => {
      await deleteAdminBroadcastNotice(noticeId, adminApiBaseUrl);
      await reloadAdminNoticesSafely();
      onToast('Broadcast notice deleted.', 'success');
    });
  };

  // Computed values for messages
  const filteredSupportConversations = useMemo(() => {
    const needle = supportSearch.trim().toLowerCase();
    if (!needle) return supportConversations;
    return supportConversations.filter((c) =>
      String(c.conversationId || '').toLowerCase().includes(needle) ||
      String(c.uid || '').toLowerCase().includes(needle) ||
      String(c.status || '').toLowerCase().includes(needle)
    );
  }, [supportConversations, supportSearch]);

  const segmentedSupportConversations = useMemo(() => segmentSupportConversations(filteredSupportConversations), [filteredSupportConversations]);
  const criticalSupportConversations = segmentedSupportConversations.critical;
  const userSupportConversations = segmentedSupportConversations.users;

  const activeSupportConversations = adminMessagesTab === 'critical' ? criticalSupportConversations : adminMessagesTab === 'users' ? userSupportConversations : [];

  const sortedAdminNotices = useMemo(() =>
    [...adminNotices].sort((a, b) => {
      const aT = Number(new Date(String((a as any).createdAt || 0)).getTime() || 0);
      const bT = Number(new Date(String((b as any).createdAt || 0)).getTime() || 0);
      return bT - aT;
    }), [adminNotices]);

  // Auto-select conversation effect
  useEffect(() => {
    if (adminMessagesTab === 'broadcast') return;
    if (activeSupportConversations.length === 0) {
      setSelectedSupportConversationId('');
      setSelectedSupportConversation(null);
      setSelectedSupportMessages([]);
      return;
    }
    if (activeSupportConversations.some((c) => c.conversationId === selectedSupportConversationId)) return;
    const next = activeSupportConversations[0];
    if (next) void loadSupportConversationDetailSafely(next.conversationId);
  }, [adminMessagesTab, activeSupportConversations.length, selectedSupportConversationId]);

  // Load data on mount
  useEffect(() => {
    refreshSafety();
    void reloadAdminUnlockStatusSafely();
    void reloadSupportConversationsSafely();
    void reloadAdminNoticesSafely();
  }, []);

  return (
    <div className="space-y-4">
      <AdminSafetyPanel
        adminApiBaseUrl={adminApiBaseUrl}
        onToast={onToast}
        withSaving={withSaving}
        incidents={incidents}
        isLoadingIncidents={isLoadingIncidents}
        featureFlags={featureFlags}
        isLoadingFeatureFlags={isLoadingFeatureFlags}
        automationRuns={automationRuns}
        isLoadingAutomationRuns={isLoadingAutomationRuns}
        moderationReports={moderationReports}
        isLoadingModerationReports={isLoadingModerationReports}
        onRefreshSafety={refreshSafety}
        onPatchFeatureFlag={handlePatchFeatureFlag}
      />

      <AdminUnlockPanel
        adminApiBaseUrl={adminApiBaseUrl}
        onToast={onToast}
        canUseAdminUnlock={perms.canUseAdminUnlock}
        adminUnlockActive={adminUnlockActive}
        adminUnlockTokenPresent={adminUnlockTokenPresent}
        latestAdminUnlockKey={latestAdminUnlockKey}
        adminUnlockStatus={adminUnlockStatus}
        adminUnlockKeyInput={adminUnlockKeyInput}
        isIssuingAdminUnlockKey={isIssuingAdminUnlockKey}
        isVerifyingAdminUnlockKey={isVerifyingAdminUnlockKey}
        isRefreshingAdminUnlockStatus={isRefreshingAdminUnlockStatus}
        onIssueKey={() => { void handleIssueAdminUnlockKey(); }}
        onVerifyKey={() => { void handleVerifyAdminUnlockKey(); }}
        onClearToken={handleClearAdminUnlockToken}
        onRefreshStatus={() => { void reloadAdminUnlockStatusSafely(); }}
        onSetKeyInput={(v: string) => setAdminUnlockKeyInput(v)}
      />

      <AdminMessagesPanel
        adminApiBaseUrl={adminApiBaseUrl}
        onToast={onToast}
        withSaving={withSaving}
        isSaving={isSaving}
        canSupportRead={perms.canSupportRead}
        canSupportReply={perms.canSupportReply}
        canSupportAiReview={perms.canSupportAiReview}
        canSupportAiConfig={perms.canSupportAiConfig}
        canMutateBroadcastNotices={canMutateBroadcastNotices}
        adminUnlockRequired={adminUnlockRequired}
        adminUnlockTokenPresent={adminUnlockTokenPresent}
        adminMessagesTab={adminMessagesTab}
        onSetAdminMessagesTab={setAdminMessagesTab}
        onSetAdminMainTab={() => {}}
        supportConversations={supportConversations}
        filteredSupportConversations={filteredSupportConversations}
        criticalSupportConversations={criticalSupportConversations}
        userSupportConversations={userSupportConversations}
        activeSupportConversations={activeSupportConversations}
        isLoadingSupportConversations={isLoadingSupportConversations}
        selectedSupportConversationId={selectedSupportConversationId}
        selectedSupportConversation={selectedSupportConversation}
        selectedSupportMessages={selectedSupportMessages}
        isLoadingSupportDetail={isLoadingSupportDetail}
        supportSearch={supportSearch}
        supportReplyText={supportReplyText}
        adminNotices={adminNotices}
        sortedAdminNotices={sortedAdminNotices}
        isLoadingAdminNotices={isLoadingAdminNotices}
        adminNoticeTitle={adminNoticeTitle}
        adminNoticeMessage={adminNoticeMessage}
        adminNoticeDetails={adminNoticeDetails}
        adminNoticeExpiresAt={adminNoticeExpiresAt}
        supportAiPolicy={supportAiPolicy}
        supportAiPolicyDraft={supportAiPolicyDraft}
        isLoadingSupportAiPolicy={isLoadingSupportAiPolicy}
        onReloadSupportConversations={(q?: string) => { void reloadSupportConversationsSafely(q); }}
        onLoadConversationDetail={(id: string) => { void loadSupportConversationDetailSafely(id); }}
        onSearchSupport={(q: string) => setSupportSearch(q)}
        onSetSupportReply={(t: string) => setSupportReplyText(t)}
        onReplySupport={() => { void handleReplySupportConversation(); }}
        onResolveSupport={() => { void handleResolveSupportConversation(); }}
        onReloadAdminNotices={() => reloadAdminNoticesSafely()}
        onCreateAdminNotice={() => { void handleCreateAdminNotice(); }}
        onDeleteAdminNotice={(notice: any) => { void handleDeleteAdminNotice(notice); }}
        onSaveSupportAiPolicy={() => { void handleSaveSupportAiPolicy(); }}
        onUpdateSupportAiPolicyDraft={(patch: any) => updateSupportAiPolicyDraft(patch)}
        onSetAdminNoticeTitle={(v: string) => setAdminNoticeTitle(v)}
        onSetAdminNoticeMessage={(v: string) => setAdminNoticeMessage(v)}
        onSetAdminNoticeDetails={(v: string) => setAdminNoticeDetails(v)}
        onSetAdminNoticeExpiresAt={(v: string) => setAdminNoticeExpiresAt(v)}
        adminMessagesTabs={adminMessagesTabs}
      />

      {ConfirmDialog}
    </div>
  );
};
