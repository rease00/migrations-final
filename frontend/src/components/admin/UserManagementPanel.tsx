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

const planOptions = ['Free', 'Starter', 'Creator', 'Pro', 'Creator Pro', 'Business'] as const;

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
    <section className="rounded-2xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-4 shadow-[var(--vf-shadow-soft)]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[color:var(--vf-text)]">
          <Users size={16} className="text-[color:var(--vf-accent-primary)]" />
          Users
        </div>
        <div className="flex items-center gap-2">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search email or uid"
            className="h-9 w-56 rounded-lg border border-[color:var(--vf-border)]/40 px-2.5 text-xs outline-none focus:border-[color:var(--vf-accent-primary)]/50"
          />
          <button
            onClick={() => {
              void reloadUsersSafely(search);
            }}
            className="h-9 rounded-lg border border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] px-3 text-xs font-semibold text-[color:var(--vf-accent-primary)] hover:bg-[color:var(--vf-accent-primary)]/20"
          >
            Search
          </button>
          <button
            onClick={() => {
              void handleSaveAllUsers();
            }}
            disabled={!canUsersWrite || dirtyUserUpdates.length === 0 || Boolean(isSaving)}
            className="h-9 rounded-lg border border-[color:var(--vf-accent-success)]/30 bg-[color:var(--vf-accent-success)]/10 px-3 text-xs font-semibold text-[color:var(--vf-accent-success)] hover:bg-[color:var(--vf-accent-success)]/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving === 'save_all_users' ? 'Saving...' : `Save all${dirtyUserUpdates.length ? ` (${dirtyUserUpdates.length})` : ''}`}
          </button>
        </div>
      </div>
      <div className="mb-3 grid gap-3 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-3 text-xs">
          <div className="mb-1 font-semibold text-[color:var(--vf-text)]">User timeline</div>
          {isLoadingUserTimeline ? (
            <div className="text-[color:var(--vf-text-muted)]">Loading user timeline...</div>
          ) : userTimeline ? (
            <div className="space-y-2">
              <div className="rounded-lg border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-2">
                <div className="font-semibold text-[color:var(--vf-text)]">{userTimeline.summary.email || userTimeline.summary.uid}</div>
                <div className="text-xs text-[color:var(--vf-text-muted)]">{userTimeline.summary.plan} • {userTimeline.snapshot.accountStatus || 'active'}</div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-2">Open support: <strong>{asNumber(userTimeline.snapshot.openSupport)}</strong></div>
                <div className="rounded-lg border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-2">Audio failures: <strong>{asNumber(userTimeline.snapshot.failedAudioJobs)}</strong></div>
                <div className="rounded-lg border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-2">VC grants: <strong>{asNumber(userTimeline.snapshot.vcGrantCount)}</strong></div>
              </div>
              {userTimeline.riskIndicators.length > 0 && (
                <div className="rounded-lg border border-[color:var(--vf-accent-warning)]/30 bg-[color:var(--vf-accent-warning)]/10 p-2 text-[color:var(--vf-accent-warning)]">
                  {userTimeline.riskIndicators.join(' • ')}
                </div>
              )}
            </div>
          ) : (
            <div className="text-[color:var(--vf-text-muted)]">Pick a user row and open Inspect to load a single diagnostic timeline.</div>
          )}
        </div>
        <div className="rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-3 text-xs">
          <div className="mb-1 font-semibold text-[color:var(--vf-text)]">User quick actions</div>
          <div className="space-y-2 text-[color:var(--vf-text-muted)]">
            <div>Inspect a user before changing plan, wallet, or lock state.</div>
            <div>Use copy diagnostic to share a compact bundle without opening raw logs.</div>
            <div>High-risk mutations still require the safety unlock token.</div>
          </div>
        </div>
      </div>
      {!canUsersRead ? (
        <div className="rounded-xl border border-[color:var(--vf-accent-warning)]/30 bg-[color:var(--vf-accent-warning)]/10 p-3 text-xs text-[color:var(--vf-accent-warning)]">Missing `users.read` permission.</div>
      ) : (
        <div className="max-h-[28rem] overflow-auto rounded-xl border border-[color:var(--vf-border)]/40">
          <table className="min-w-full text-xs">
            <thead className="sticky top-0 bg-[color:var(--vf-surface)] text-[color:var(--vf-text-muted)]">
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
                  <td className="px-2 py-4 text-center text-[color:var(--vf-text-muted)]" colSpan={5}>
                    <span className="inline-flex items-center gap-2">
                      <Loader2 size={14} className="animate-spin" />
                      Loading users
                    </span>
                  </td>
                </tr>
              )}
              {!isLoadingUsers && sortedUsers.length === 0 && (
                <tr>
                  <td className="px-2 py-4 text-center text-[color:var(--vf-text-muted)]" colSpan={5}>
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
                    ? 'border-[color:var(--vf-accent-success)]/30 bg-[color:var(--vf-accent-success)]/10 text-[color:var(--vf-accent-success)]'
                    : 'border-[color:var(--vf-accent-danger)]/30 bg-[color:var(--vf-accent-danger)]/10 text-[color:var(--vf-accent-danger)]';
                  const statusDotTone = isActiveUser ? 'bg-[color:var(--vf-accent-success)]' : 'bg-[color:var(--vf-accent-danger)]';
                  const statusBarTone = isActiveUser ? 'border-[color:var(--vf-accent-success)]/50 bg-[color:var(--vf-accent-success)]/60' : 'border-[color:var(--vf-accent-danger)]/50 bg-[color:var(--vf-accent-danger)]/60';
                  const isRowSaving = isSaving.includes(row.uid) || (isSaving === 'save_all_users' && isRowDirty);
                  const isVcGrantBusy = isSaving === `vc_grant_${row.uid}` || isSaving === `vc_history_${row.uid}`;
                  return (
                    <tr key={row.uid} className="border-t border-[color:var(--vf-border)]/40 align-top">
                      <td className="px-2 py-2">
                        <div className="font-semibold text-[color:var(--vf-text)]">Email: {row.email || '-'}</div>
                        <div className="text-xs text-[color:var(--vf-text-muted)]">UID: {row.uid}</div>
                      </td>
                      <td className="px-2 py-2">
                        <select
                          className="h-8 rounded-md border border-[color:var(--vf-border)]/40 px-2 text-xs"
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
                        <div className="mt-1 text-xs text-[color:var(--vf-text-muted)]">
                          Cap: {Math.max(0, Number(row.limits?.maxCharsPerGeneration || 0)).toLocaleString()} chars
                          {row.features?.earlyAccess ? ' • Early access' : ''}
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        <div className="text-xs text-[color:var(--vf-text)]">Paid VF: {effectivePaidBalance.toLocaleString()}</div>
                        <div className="text-xs text-[color:var(--vf-text)]">Free VFF: {effectiveVffBalance.toLocaleString()}</div>
                        <div className="mt-2 border-t border-[color:var(--vf-border)]/40 pt-2">
                          <div className="text-xs font-semibold text-[color:var(--vf-text)]">VC wallet</div>
                          <div className="text-xs text-[color:var(--vf-text)]">VC free: {vcFreeBalance.toLocaleString()}</div>
                          <div className="text-xs text-[color:var(--vf-text)]">VC granted: {vcGrantedBalance.toLocaleString()}</div>
                          <div className="text-xs text-[color:var(--vf-text)]">VC paid: {vcPaidBalance.toLocaleString()}</div>
                          <div className="text-xs font-semibold text-[color:var(--vf-text)]">VC spendable: {vcSpendableBalance.toLocaleString()}</div>
                        </div>
                        <div className="mt-1 flex items-center gap-1">
                          <button
                            className="rounded border border-[color:var(--vf-accent-success)]/30 px-1.5 py-0.5 text-xs font-semibold text-[color:var(--vf-accent-success)]"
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
                            className="rounded border border-[color:var(--vf-accent-primary)]/30 px-1.5 py-0.5 text-xs font-semibold text-[color:var(--vf-accent-primary)]"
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
                          <div className="mt-1 text-xs text-[color:var(--vf-accent-warning)]">
                            Pending: {paidDelta !== 0 ? `${paidDelta > 0 ? '+' : ''}${paidDelta.toLocaleString()} paid` : ''}
                            {paidDelta !== 0 && vffDelta !== 0 ? ', ' : ''}
                            {vffDelta !== 0 ? `${vffDelta > 0 ? '+' : ''}${vffDelta.toLocaleString()} VFF` : ''}
                          </div>
                        )}
                        <div className="mt-2 rounded-lg border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-2">
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <div className="text-xs font-semibold uppercase tracking-wide text-[color:var(--vf-text)]">VC grant</div>
                            <button
                              onClick={() => {
                                void loadUserVcGrantHistory(row.uid);
                              }}
                              className="rounded border border-[color:var(--vf-border)]/40 px-1.5 py-0.5 text-xs font-semibold text-[color:var(--vf-text)]"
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
                              className="h-8 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 text-xs"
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
                              className="h-8 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 text-xs"
                              disabled={!canBillingWrite}
                            />
                            <button
                              onClick={() => {
                                void handleGrantUserVc(row);
                              }}
                              className="rounded border border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] px-2 py-1 text-xs font-semibold text-[color:var(--vf-accent-primary)] disabled:cursor-not-allowed disabled:opacity-60"
                              disabled={!canBillingWrite || isVcGrantBusy}
                            >
                              {isSaving === `vc_grant_${row.uid}` ? 'Granting...' : 'Grant VC'}
                            </button>
                          </div>
                          {vcGrantHistory.length > 0 && (
                            <div className="mt-2 space-y-1">
                              {vcGrantHistory.slice(0, 3).map((grant) => (
                                <div key={grant.id} className="rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1 text-xs text-[color:var(--vf-text-muted)]">
                                  <div className="font-semibold text-[color:var(--vf-text)]">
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
                        <div className="mt-1 text-xs text-[color:var(--vf-text-muted)]">{row.admin ? 'Admin' : 'User'}</div>
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            onClick={() => {
                              void loadUserTimelineSafely(row.uid);
                            }}
                            className="rounded border border-[color:var(--vf-accent-primary)]/30 px-2 py-1 text-xs font-semibold text-[color:var(--vf-accent-primary)]"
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
                            className="rounded border border-[color:var(--vf-border)]/40 px-2 py-1 text-xs font-semibold text-[color:var(--vf-text)]"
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
                            className="rounded border border-[color:var(--vf-border)]/40 px-2 py-1 text-xs font-semibold text-[color:var(--vf-text)]"
                            disabled={!canUsersWrite}
                          >
                            {effectiveDisabled ? 'Unlock' : 'Lock'}
                          </button>
                          <button
                            onClick={() => {
                              void handleSaveUser(row);
                            }}
                            disabled={!canUsersWrite || !isRowDirty || Boolean(isSaving)}
                            className="rounded border border-[color:var(--vf-accent-success)]/30 px-2 py-1 text-xs font-semibold text-[color:var(--vf-accent-success)] disabled:cursor-not-allowed disabled:opacity-60"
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
                            className="rounded border border-[color:var(--vf-accent-primary)]/30 px-2 py-1 text-xs font-semibold text-[color:var(--vf-accent-primary)]"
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
                            className="rounded border border-[color:var(--vf-accent-warning)]/30 px-2 py-1 text-xs font-semibold text-[color:var(--vf-accent-warning)]"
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
                            className="rounded border border-[color:var(--vf-accent-danger)]/30 px-2 py-1 text-xs font-semibold text-[color:var(--vf-accent-danger)]"
                            disabled={!canUsersWrite}
                          >
                            Delete
                          </button>
                        </div>
                        {isRowSaving && (
                          <div className="mt-1 inline-flex items-center gap-1 text-xs text-[color:var(--vf-accent-primary)]">
                            <Loader2 size={11} className="animate-spin" />
                            Saving
                          </div>
                        )}
                        {!isRowSaving && isRowDirty && (
                          <div className="mt-1 text-xs text-[color:var(--vf-accent-warning)]">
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
