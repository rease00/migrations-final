import React, { useState, useCallback } from 'react';
import { useAdminUsers } from '@/features/admin/hooks/useAdminUsers';
import { useAdminPermissions } from '../context/AdminPermissionContext';
import { UserManagementPanel } from '@/components/admin/UserManagementPanel';
import type { AdminUserSummary, AdminUserVcGrantRecord } from '@/services/adminService';

interface AdminUsersPageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  onRefreshEntitlements: () => Promise<void>;
}

type AdminUserPatch = Parameters<ReturnType<typeof useAdminUsers>['patchAdminUser']>[1];
type AdminUserDraft = Partial<Pick<AdminUserPatch, 'plan' | 'disabled' | 'paidVfDelta' | 'vffDelta'>>;

export const AdminUsersPage: React.FC<AdminUsersPageProps> = ({
  adminApiBaseUrl,
  onToast,
  onRefreshEntitlements,
}) => {
  const perms = useAdminPermissions();
  const [search, setSearch] = useState('');
  const [userDrafts, setUserDrafts] = useState<Record<string, AdminUserDraft>>({});
  const [vcGrantInputs, setVcGrantInputs] = useState<Record<string, { amount: string; note: string }>>({});
  const [vcGrantHistoryByUid, setVcGrantHistoryByUid] = useState<Record<string, AdminUserVcGrantRecord[]>>({});
  const [userTimeline, setUserTimeline] = useState<any | null>(null);
  const [selectedTimelineUid, setSelectedTimelineUid] = useState('');
  const [isLoadingUserTimeline, setIsLoadingUserTimeline] = useState(false);

  const {
    sortedUsers,
    isLoadingUsers,
    reloadUsers,
    patchAdminUser,
    fetchAdminUserVcGrants,
    grantAdminUserVc,
    resetAdminUserPassword,
    revokeAdminUserSessions,
    deleteAdminUser,
  } = useAdminUsers({ baseUrl: adminApiBaseUrl });

  const getPendingUserPatch = (row: AdminUserSummary): AdminUserPatch | null => {
    const draft = userDrafts[row.uid];
    if (!draft) return null;
    const patch: AdminUserPatch = {};
    if (draft.plan && draft.plan !== row.plan) patch.plan = draft.plan;
    if (typeof draft.disabled === 'boolean' && draft.disabled !== row.disabled) patch.disabled = draft.disabled;
    const paidDelta = Math.trunc(Number(draft.paidVfDelta || 0));
    const vffDelta = Math.trunc(Number(draft.vffDelta || 0));
    if (paidDelta !== 0) patch.paidVfDelta = paidDelta;
    if (vffDelta !== 0) patch.vffDelta = vffDelta;
    return Object.keys(patch).length > 0 ? patch : null;
  };

  const setUserDraft = (uid: string, updater: (prev: AdminUserDraft) => AdminUserDraft) => {
    setUserDrafts((prev) => {
      const nextDraft = updater(prev[uid] || {});
      const normalized: AdminUserDraft = {};
      if (nextDraft.plan) normalized.plan = nextDraft.plan;
      if (typeof nextDraft.disabled === 'boolean') normalized.disabled = nextDraft.disabled;
      const paidDelta = Math.trunc(Number(nextDraft.paidVfDelta || 0));
      const vffDelta = Math.trunc(Number(nextDraft.vffDelta || 0));
      if (paidDelta !== 0) normalized.paidVfDelta = paidDelta;
      if (vffDelta !== 0) normalized.vffDelta = vffDelta;
      if (Object.keys(normalized).length === 0) {
        if (!prev[uid]) return prev;
        const next = { ...prev };
        delete next[uid];
        return next;
      }
      return { ...prev, [uid]: normalized };
    });
  };

  const removeUserDrafts = (uids: string[]) => {
    setUserDrafts((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const uid of uids) {
        if (uid in next) { delete next[uid]; changed = true; }
      }
      return changed ? next : prev;
    });
  };

  const reloadUsersSafely = useCallback(async (query = search) => {
    try {
      await reloadUsers(query, 120);
    } catch {
      onToast('Failed to load admin users.', 'error');
    }
  }, [reloadUsers, search, onToast]);

  const dirtyUserUpdates = sortedUsers.reduce<Array<{ uid: string; patch: AdminUserPatch }>>((acc, row) => {
    const patch = getPendingUserPatch(row);
    if (patch) acc.push({ uid: row.uid, patch });
    return acc;
  }, []);

  const handleSaveUser = async (row: AdminUserSummary) => {
    const patch = getPendingUserPatch(row);
    if (!patch) { onToast('No changes to save for this user.', 'info'); return; }
    try {
      await patchAdminUser(row.uid, patch);
      removeUserDrafts([row.uid]);
      await reloadUsersSafely(search);
      await onRefreshEntitlements();
      onToast(`Saved ${row.email || row.uid}.`, 'success');
    } catch {
      onToast('Failed to save user.', 'error');
    }
  };

  const handleSaveAllUsers = async () => {
    if (dirtyUserUpdates.length === 0) { onToast('No user changes to save.', 'info'); return; }
    try {
      for (const update of dirtyUserUpdates) {
        await patchAdminUser(update.uid, update.patch);
      }
      removeUserDrafts(dirtyUserUpdates.map((u) => u.uid));
      await reloadUsersSafely(search);
      await onRefreshEntitlements();
      onToast(`Saved ${dirtyUserUpdates.length} user${dirtyUserUpdates.length === 1 ? '' : 's'}.`, 'success');
    } catch {
      onToast('Failed to save all users.', 'error');
    }
  };

  const loadUserVcGrantHistory = async (uid: string) => {
    try {
      const items = await fetchAdminUserVcGrants(uid, { limit: 8 });
      setVcGrantHistoryByUid((prev) => ({ ...prev, [uid]: items }));
    } catch {
      onToast('Failed to load VC grant history.', 'error');
    }
  };

  const handleGrantUserVc = async (row: AdminUserSummary) => {
    const draft = vcGrantInputs[row.uid] || { amount: '', note: '' };
    const amount = Number(draft.amount || 0);
    if (!Number.isFinite(amount) || amount <= 0) { onToast('Enter a VC amount greater than 0.', 'info'); return; }
    try {
      const requestId = `admin_vc_grant_${row.uid}_${Date.now()}`;
      const payload = await grantAdminUserVc(row.uid, { amount, requestId, ...(draft.note.trim() ? { note: draft.note.trim() } : {}) });
      setVcGrantInputs((prev) => ({ ...prev, [row.uid]: { amount: '', note: '' } }));
      setVcGrantHistoryByUid((prev) => ({ ...prev, [row.uid]: payload.items }));
      await reloadUsersSafely(search);
      await onRefreshEntitlements();
      onToast(`Granted ${amount.toLocaleString()} VC to ${row.email || row.uid}.`, 'success');
    } catch {
      onToast('Failed to grant VC.', 'error');
    }
  };

  const loadUserTimelineSafely = async (uid: string) => {
    const safeUid = uid.trim();
    if (!safeUid) return;
    setIsLoadingUserTimeline(true);
    try {
      const { fetchAdminUserTimeline } = await import('@/services/adminService');
      const timeline = await fetchAdminUserTimeline(safeUid, adminApiBaseUrl);
      setSelectedTimelineUid(safeUid);
      setUserTimeline(timeline);
    } catch {
      onToast('Failed to load user timeline.', 'error');
    } finally {
      setIsLoadingUserTimeline(false);
    }
  };

  return (
    <UserManagementPanel
      canUsersRead={perms.canUsersRead}
      canUsersWrite={perms.canUsersWrite}
      search={search}
      setSearch={setSearch}
      reloadUsersSafely={reloadUsersSafely}
      dirtyUserUpdates={dirtyUserUpdates}
      isSaving={perms.isSaving}
      isLoadingUserTimeline={isLoadingUserTimeline}
      userTimeline={userTimeline}
      isLoadingUsers={isLoadingUsers}
      sortedUsers={sortedUsers}
      userDrafts={userDrafts}
      vcGrantInputs={vcGrantInputs}
      vcGrantHistoryByUid={vcGrantHistoryByUid}
      getPendingUserPatch={getPendingUserPatch}
      setUserDraft={setUserDraft}
      setVcGrantInputs={setVcGrantInputs}
      canBillingRead={perms.canBillingRead}
      canBillingWrite={perms.canBillingWrite}
      loadUserVcGrantHistory={loadUserVcGrantHistory}
      handleGrantUserVc={handleGrantUserVc}
      loadUserTimelineSafely={loadUserTimelineSafely}
      onToast={onToast}
      resetAdminUserPassword={resetAdminUserPassword}
      revokeAdminUserSessions={revokeAdminUserSessions}
      deleteAdminUser={deleteAdminUser}
      removeUserDrafts={removeUserDrafts}
      withSaving={perms.withSaving}
      handleSaveUser={handleSaveUser}
      handleSaveAllUsers={handleSaveAllUsers}
    />
  );
};
