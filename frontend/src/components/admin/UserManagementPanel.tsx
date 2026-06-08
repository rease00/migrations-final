import React from 'react';
import { Users, Loader2 } from 'lucide-react';
import {
  type AdminUserSummary,
  type AdminUserVcGrantRecord,
  type AdminUserTimeline,
} from '../../services/adminService';
import { useConfirmDialog } from '@/ui/useConfirmDialog';

export type ToastKind = 'success' | 'error' | 'info';

export interface AdminUserDraft {
  plan?: string;
  disabled?: boolean;
  paidVfDelta?: number;
  vffDelta?: number;
}

export interface UserManagementPanelProps {
  canUsersRead: boolean;
  canUsersWrite: boolean;
  search: string;
  setSearch: (val: string) => void;
  reloadUsersSafely: (query?: string) => Promise<void>;
  dirtyUserUpdates: Array<{ uid: string; patch: any }>;
  isSaving: string;
  isLoadingUserTimeline: boolean;
  userTimeline: AdminUserTimeline | null;
  isLoadingUsers: boolean;
  sortedUsers: AdminUserSummary[];
  userDrafts: Record<string, AdminUserDraft>;
  vcGrantInputs: Record<string, { amount: string; note: string }>;
  vcGrantHistoryByUid: Record<string, AdminUserVcGrantRecord[]>;
  getPendingUserPatch: (row: AdminUserSummary) => any;
  setUserDraft: (uid: string, updater: (prev: AdminUserDraft) => AdminUserDraft) => void;
  setVcGrantInputs: React.Dispatch<React.SetStateAction<Record<string, { amount: string; note: string }>>>;
  canBillingRead: boolean;
  canBillingWrite: boolean;
  loadUserVcGrantHistory: (uid: string) => Promise<void>;
  handleGrantUserVc: (row: AdminUserSummary) => Promise<void>;
  loadUserTimelineSafely: (uid: string) => Promise<void>;
  onToast: (message: string, kind?: ToastKind) => void;
  resetAdminUserPassword: (uid: string, password: string) => Promise<any>;
  revokeAdminUserSessions: (uid: string) => Promise<any>;
  deleteAdminUser: (uid: string) => Promise<any>;
  removeUserDrafts: (uids: string[]) => void;
  withSaving: <T>(key: string, fn: () => Promise<T>, fallbackMsg?: string) => Promise<T>;
  handleSaveUser: (row: AdminUserSummary) => Promise<void>;
  handleSaveAllUsers: () => Promise<void>;
}

const planOptions = ['Free', 'Launcher', 'Starter', 'Creator', 'Pro', 'Scale'] as const;

const asNumber = (value: unknown): number => {
  const next = Number(value || 0);
  return Number.isFinite(next) ? next : 0;
};

const formatDate = (value?: string | null): string => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleString();
};

export const UserManagementPanel: React.FC<UserManagementPanelProps> = ({
  canUsersRead,
  canUsersWrite,
  search,
  setSearch,
  reloadUsersSafely,
  dirtyUserUpdates,
  isSaving,
  isLoadingUserTimeline,
  userTimeline,
  isLoadingUsers,
  sortedUsers,
  userDrafts,
  vcGrantInputs,
  vcGrantHistoryByUid,
  getPendingUserPatch,
  setUserDraft,
  setVcGrantInputs,
  canBillingRead,
  canBillingWrite,
  loadUserVcGrantHistory,
  handleGrantUserVc,
  loadUserTimelineSafely,
  onToast,
  resetAdminUserPassword,
  revokeAdminUserSessions,
  deleteAdminUser,
  removeUserDrafts,
  withSaving,
  handleSaveUser,
  handleSaveAllUsers,
}) => {
  const { confirm: confirmAction, ConfirmDialog } = useConfirmDialog();
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
          <Users size={16} className="text-indigo-600" />
          Users
        </div>
        <div className="flex items-center gap-2">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search email or uid"
            className="h-9 w-56 rounded-lg border border-gray-200 px-2.5 text-xs outline-none focus:border-indigo-300"
          />
          <button
            onClick={() => {
              void reloadUsersSafely(search);
            }}
            className="h-9 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            Search
          </button>
          <button
            onClick={() => {
              void handleSaveAllUsers();
            }}
            disabled={!canUsersWrite || dirtyUserUpdates.length === 0 || Boolean(isSaving)}
            className="h-9 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving === 'save_all_users' ? 'Saving...' : `Save all${dirtyUserUpdates.length ? ` (${dirtyUserUpdates.length})` : ''}`}
          </button>
        </div>
      </div>
      <div className="mb-3 grid gap-3 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
          <div className="mb-1 font-semibold text-gray-800">User timeline</div>
          {isLoadingUserTimeline ? (
            <div className="text-gray-500">Loading user timeline...</div>
          ) : userTimeline ? (
            <div className="space-y-2">
              <div className="rounded-lg border border-gray-200 bg-white p-2">
                <div className="font-semibold text-gray-800">{userTimeline.summary.email || userTimeline.summary.uid}</div>
                <div className="text-xs text-gray-500">{userTimeline.summary.plan} • {userTimeline.snapshot.accountStatus || 'active'}</div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-gray-200 bg-white p-2">Open support: <strong>{asNumber(userTimeline.snapshot.openSupport)}</strong></div>
                <div className="rounded-lg border border-gray-200 bg-white p-2">Audio failures: <strong>{asNumber(userTimeline.snapshot.failedAudioJobs)}</strong></div>
                <div className="rounded-lg border border-gray-200 bg-white p-2">VC grants: <strong>{asNumber(userTimeline.snapshot.vcGrantCount)}</strong></div>
              </div>
              {userTimeline.riskIndicators.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-800">
                  {userTimeline.riskIndicators.join(' • ')}
                </div>
              )}
            </div>
          ) : (
            <div className="text-gray-500">Pick a user row and open Inspect to load a single diagnostic timeline.</div>
          )}
        </div>
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
          <div className="mb-1 font-semibold text-gray-800">User quick actions</div>
          <div className="space-y-2 text-gray-600">
            <div>Inspect a user before changing plan, wallet, or lock state.</div>
            <div>Use copy diagnostic to share a compact bundle without opening raw logs.</div>
            <div>High-risk mutations still require the safety unlock token.</div>
          </div>
        </div>
      </div>
      {!canUsersRead ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">Missing `users.read` permission.</div>
      ) : (
        <div className="max-h-[28rem] overflow-auto rounded-xl border border-gray-100">
          <table className="min-w-full text-xs">
            <thead className="sticky top-0 bg-gray-50 text-gray-600">
              <tr>
                <th className="px-2 py-2 text-left">User</th>
                <th className="px-2 py-2 text-left">Plan</th>
                <th className="px-2 py-2 text-left">Wallet</th>
                <th className="px-2 py-2 text-left">Status</th>
                <th className="px-2 py-2 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoadingUsers && (
                <tr>
                  <td className="px-2 py-4 text-center text-gray-500" colSpan={5}>
                    <span className="inline-flex items-center gap-2">
                      <Loader2 size={14} className="animate-spin" />
                      Loading users
                    </span>
                  </td>
                </tr>
              )}
              {!isLoadingUsers && sortedUsers.length === 0 && (
                <tr>
                  <td className="px-2 py-4 text-center text-gray-500" colSpan={5}>
                    No users found.
                  </td>
                </tr>
              )}
              {!isLoadingUsers &&
                sortedUsers.map((row) => {
                  const rowDraft = userDrafts[row.uid] || {};
                  const vcGrantDraft = vcGrantInputs[row.uid] || { amount: '', note: '' };
                  const vcGrantHistory = vcGrantHistoryByUid[row.uid] || [];
                  const pendingPatch = getPendingUserPatch(row);
                  const isRowDirty = Boolean(pendingPatch);
                  const effectivePlan = rowDraft.plan || row.plan;
                  const effectiveDisabled = typeof rowDraft.disabled === 'boolean' ? rowDraft.disabled : row.disabled;
                  const paidDelta = Math.trunc(Number(rowDraft.paidVfDelta || 0));
                  const vffDelta = Math.trunc(Number(rowDraft.vffDelta || 0));
                  const effectivePaidBalance = row.wallet.paidVfBalance + paidDelta;
                  const effectiveVffBalance = row.wallet.vffBalance + vffDelta;
                  const vcFreeBalance = Number(row.wallet.vcFreeBalance || 0);
                  const vcGrantedBalance = Number(row.wallet.vcGrantedBalance || 0);
                  const vcPaidBalance = Number(row.wallet.vcPaidBalance || 0);
                  const vcSpendableBalance = Number(
                    row.wallet.vcSpendableBalance ?? (vcFreeBalance + vcGrantedBalance + vcPaidBalance)
                  );
                  const isActiveUser = !effectiveDisabled;
                  const statusBadgeTone = isActiveUser
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-red-200 bg-red-50 text-red-700';
                  const statusDotTone = isActiveUser ? 'bg-emerald-500' : 'bg-red-500';
                  const statusBarTone = isActiveUser ? 'border-emerald-300 bg-emerald-400/80' : 'border-red-300 bg-red-400/80';
                  const isRowSaving = isSaving.includes(row.uid) || (isSaving === 'save_all_users' && isRowDirty);
                  const isVcGrantBusy = isSaving === `vc_grant_${row.uid}` || isSaving === `vc_history_${row.uid}`;
                  return (
                    <tr key={row.uid} className="border-t border-gray-100 align-top">
                      <td className="px-2 py-2">
                        <div className="font-semibold text-gray-800">Email: {row.email || '-'}</div>
                        <div className="text-xs text-gray-500">UID: {row.uid}</div>
                      </td>
                      <td className="px-2 py-2">
                        <select
                          className="h-8 rounded-md border border-gray-200 px-2 text-xs"
                          value={effectivePlan}
                          title="User plan"
                          onChange={(event) => {
                            const nextPlan = event.target.value;
                            setUserDraft(row.uid, (previous) => {
                              const { plan, ...rest } = previous;
                              return nextPlan === row.plan ? rest : { ...rest, plan: nextPlan };
                            });
                          }}
                          disabled={!canUsersWrite}
                        >
                          {planOptions.map((plan) => (
                            <option key={plan} value={plan}>
                              {plan}
                            </option>
                          ))}
                        </select>
                        <div className="mt-1 text-xs text-gray-500">
                          Cap: {Math.max(0, Number(row.limits?.maxCharsPerGeneration || 0)).toLocaleString()} chars
                          {row.features?.earlyAccess ? ' • Early access' : ''}
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        <div className="text-xs text-gray-700">Paid VF: {effectivePaidBalance.toLocaleString()}</div>
                        <div className="text-xs text-gray-700">Free VFF: {effectiveVffBalance.toLocaleString()}</div>
                        <div className="mt-2 border-t border-gray-100 pt-2">
                          <div className="text-xs font-semibold text-gray-800">VC wallet</div>
                          <div className="text-xs text-gray-700">VC free: {vcFreeBalance.toLocaleString()}</div>
                          <div className="text-xs text-gray-700">VC granted: {vcGrantedBalance.toLocaleString()}</div>
                          <div className="text-xs text-gray-700">VC paid: {vcPaidBalance.toLocaleString()}</div>
                          <div className="text-xs font-semibold text-gray-800">VC spendable: {vcSpendableBalance.toLocaleString()}</div>
                        </div>
                        <div className="mt-1 flex items-center gap-1">
                          <button
                            className="rounded border border-emerald-200 px-1.5 py-0.5 text-xs font-semibold text-emerald-700"
                            onClick={() => {
                              setUserDraft(row.uid, (previous) => ({
                                ...previous,
                                paidVfDelta: Number(previous.paidVfDelta || 0) + 1000,
                              }));
                            }}
                            disabled={!canUsersWrite}
                          >
                            +1k paid
                          </button>
                          <button
                            className="rounded border border-indigo-200 px-1.5 py-0.5 text-xs font-semibold text-indigo-700"
                            onClick={() => {
                              setUserDraft(row.uid, (previous) => ({
                                ...previous,
                                vffDelta: Number(previous.vffDelta || 0) + 1000,
                              }));
                            }}
                            disabled={!canUsersWrite}
                          >
                            +1k VFF
                          </button>
                        </div>
                        {(paidDelta !== 0 || vffDelta !== 0) && (
                          <div className="mt-1 text-xs text-amber-700">
                            Pending: {paidDelta !== 0 ? `${paidDelta > 0 ? '+' : ''}${paidDelta.toLocaleString()} paid` : ''}
                            {paidDelta !== 0 && vffDelta !== 0 ? ', ' : ''}
                            {vffDelta !== 0 ? `${vffDelta > 0 ? '+' : ''}${vffDelta.toLocaleString()} VFF` : ''}
                          </div>
                        )}
                        <div className="mt-2 rounded-lg border border-gray-200 bg-gray-50 p-2">
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <div className="text-xs font-semibold uppercase tracking-wide text-gray-700">VC grant</div>
                            <button
                              onClick={() => {
                                void loadUserVcGrantHistory(row.uid);
                              }}
                              className="rounded border border-gray-200 px-1.5 py-0.5 text-xs font-semibold text-gray-700"
                              disabled={!canBillingRead || isVcGrantBusy}
                            >
                              {isSaving === `vc_history_${row.uid}` ? 'Loading...' : 'History'}
                            </button>
                          </div>
                          <div className="grid gap-1">
                            <input
                              value={vcGrantDraft.amount}
                              onChange={(event) => {
                                const nextAmount = event.target.value;
                                setVcGrantInputs((previous) => ({
                                  ...previous,
                                  [row.uid]: {
                                    amount: nextAmount,
                                    note: previous[row.uid]?.note || '',
                                  },
                                }));
                              }}
                              inputMode="decimal"
                              placeholder="VC amount"
                              className="h-8 rounded border border-gray-200 bg-white px-2 text-xs"
                              disabled={!canBillingWrite}
                            />
                            <input
                              value={vcGrantDraft.note}
                              onChange={(event) => {
                                const nextNote = event.target.value;
                                setVcGrantInputs((previous) => ({
                                  ...previous,
                                  [row.uid]: {
                                    amount: previous[row.uid]?.amount || '',
                                    note: nextNote,
                                  },
                                }));
                              }}
                              placeholder="Grant note"
                              className="h-8 rounded border border-gray-200 bg-white px-2 text-xs"
                              disabled={!canBillingWrite}
                            />
                            <button
                              onClick={() => {
                                void handleGrantUserVc(row);
                              }}
                              className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                              disabled={!canBillingWrite || isVcGrantBusy}
                            >
                              {isSaving === `vc_grant_${row.uid}` ? 'Granting...' : 'Grant VC'}
                            </button>
                          </div>
                          {vcGrantHistory.length > 0 && (
                            <div className="mt-2 space-y-1">
                              {vcGrantHistory.slice(0, 3).map((grant) => (
                                <div key={grant.id} className="rounded border border-gray-200 bg-white px-2 py-1 text-xs text-gray-600">
                                  <div className="font-semibold text-gray-700">
                                    +{Number(grant.amount || 0).toLocaleString()} VC
                                  </div>
                                  <div>{grant.note || 'No note'}</div>
                                  <div>{grant.createdAt ? formatDate(grant.createdAt) : 'Just now'}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        <div className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${statusBadgeTone}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${statusDotTone}`} />
                          {isActiveUser ? 'Active' : 'Inactive'}
                        </div>
                        <div className={`mt-1 h-1.5 w-16 rounded-full border ${statusBarTone}`} />
                        <div className="mt-1 text-xs text-gray-500">{row.admin ? 'Admin' : 'User'}</div>
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            onClick={() => {
                              void loadUserTimelineSafely(row.uid);
                            }}
                            className="rounded border border-indigo-200 px-2 py-1 text-xs font-semibold text-indigo-700"
                            disabled={!canUsersRead}
                          >
                            Inspect
                          </button>
                          <button
                            onClick={() => {
                              const payload = JSON.stringify({
                                uid: row.uid,
                                email: row.email,
                                plan: effectivePlan,
                                disabled: effectiveDisabled,
                                wallet: row.wallet,
                                usage: row.usage,
                              }, null, 2);
                              void navigator.clipboard?.writeText(payload);
                              onToast('Copied user diagnostic bundle.', 'success');
                            }}
                            className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700"
                            disabled={!canUsersRead}
                          >
                            Copy diag
                          </button>
                          <button
                            onClick={() => {
                              const nextDisabled = !effectiveDisabled;
                              setUserDraft(row.uid, (previous) => {
                                const { disabled, ...rest } = previous;
                                return nextDisabled === row.disabled ? rest : { ...rest, disabled: nextDisabled };
                              });
                            }}
                            className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700"
                            disabled={!canUsersWrite}
                          >
                            {effectiveDisabled ? 'Unlock' : 'Lock'}
                          </button>
                          <button
                            onClick={() => {
                              void handleSaveUser(row);
                            }}
                            disabled={!canUsersWrite || !isRowDirty || Boolean(isSaving)}
                            className="rounded border border-emerald-200 px-2 py-1 text-xs font-semibold text-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => {
                              const password = window.prompt('Set new password (min 8 chars):');
                              if (!password) return;
                              void withSaving(`password_${row.uid}`, async () => {
                                await resetAdminUserPassword(row.uid, password);
                                onToast('Password reset.', 'success');
                              });
                            }}
                            className="rounded border border-blue-200 px-2 py-1 text-xs font-semibold text-blue-700"
                            disabled={!canUsersWrite}
                          >
                            Reset pass
                          </button>
                          <button
                            onClick={() => {
                              void withSaving(`revoke_${row.uid}`, async () => {
                                await revokeAdminUserSessions(row.uid);
                                onToast('Sessions revoked.', 'success');
                              });
                            }}
                            className="rounded border border-amber-200 px-2 py-1 text-xs font-semibold text-amber-700"
                            disabled={!canUsersWrite}
                          >
                            Revoke
                          </button>
                          <button
                            onClick={async () => {
                              const ok = await confirmAction({
                                title: `Delete ${row.email || row.uid}?`,
                                description: 'This action cannot be undone. The user account and all related data will be permanently removed.',
                                confirmLabel: 'Delete user',
                                variant: 'danger',
                              });
                              if (!ok) return;
                              void withSaving(`delete_${row.uid}`, async () => {
                                await deleteAdminUser(row.uid);
                                onToast('User deleted.', 'success');
                                removeUserDrafts([row.uid]);
                                await reloadUsersSafely(search);
                              });
                            }}
                            className="rounded border border-red-200 px-2 py-1 text-xs font-semibold text-red-700"
                            disabled={!canUsersWrite}
                          >
                            Delete
                          </button>
                        </div>
                        {isRowSaving && (
                          <div className="mt-1 inline-flex items-center gap-1 text-xs text-indigo-600">
                            <Loader2 size={11} className="animate-spin" />
                            Saving
                          </div>
                        )}
                        {!isRowSaving && isRowDirty && (
                          <div className="mt-1 text-xs text-amber-700">
                            Unsaved changes
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
      {ConfirmDialog}
    </section>
  );
};
