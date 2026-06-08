import React from 'react';
import { Key } from 'lucide-react';
import { asNumber, formatDate } from '@/components/adminPanelHelpers';

export interface AdminUnlockPanelProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  canUseAdminUnlock: boolean;
  adminUnlockActive: boolean;
  adminUnlockTokenPresent: boolean;
  latestAdminUnlockKey: string;
  adminUnlockStatus: any;
  adminUnlockKeyInput: string;
  isIssuingAdminUnlockKey: boolean;
  isVerifyingAdminUnlockKey: boolean;
  isRefreshingAdminUnlockStatus: boolean;
  onIssueKey: () => void;
  onVerifyKey: () => void;
  onClearToken: () => void;
  onRefreshStatus: () => void;
  onSetKeyInput: (value: string) => void;
}

export const AdminUnlockPanel: React.FC<AdminUnlockPanelProps> = ({
  canUseAdminUnlock,
  adminUnlockActive,
  adminUnlockTokenPresent,
  latestAdminUnlockKey,
  adminUnlockStatus,
  adminUnlockKeyInput,
  isIssuingAdminUnlockKey,
  isVerifyingAdminUnlockKey,
  isRefreshingAdminUnlockStatus,
  onIssueKey,
  onVerifyKey,
  onClearToken,
  onRefreshStatus,
  onSetKeyInput,
}) => {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
          <Key size={16} className="text-indigo-600" />
          Admin Mutation Unlock
        </div>
        <div className={`rounded px-2 py-1 text-xs font-semibold ${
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
              <div className="mt-1 text-xs text-gray-500">Token stays in memory only and clears on refresh.</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => { void onIssueKey(); }}
              disabled={isIssuingAdminUnlockKey}
              className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700 disabled:opacity-60"
            >
              {isIssuingAdminUnlockKey ? 'Issuing...' : 'Issue Key'}
            </button>
            <input
              value={adminUnlockKeyInput}
              onChange={(event) => onSetKeyInput(event.target.value.toUpperCase())}
              placeholder="Enter unlock key"
              className="h-8 min-w-[14rem] rounded border border-gray-200 px-2 font-mono text-xs"
            />
            <button
              onClick={() => { void onVerifyKey(); }}
              disabled={isVerifyingAdminUnlockKey}
              className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 disabled:opacity-60"
            >
              {isVerifyingAdminUnlockKey ? 'Verifying...' : 'Verify & Unlock'}
            </button>
            <button
              onClick={onClearToken}
              className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700"
            >
              Clear Local Token
            </button>
            <button
              onClick={() => { void onRefreshStatus(); }}
              disabled={isRefreshingAdminUnlockStatus}
              className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700 disabled:opacity-60"
            >
              {isRefreshingAdminUnlockStatus ? 'Refreshing...' : 'Refresh Status'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
