import React from 'react';
import { Ticket, Loader2 } from 'lucide-react';
import type { MoneyView } from '@/features/admin/model/loadPlan';
import {
  asNumber,
  formatDate,
  formatInr,
  moneyRiskTone,
  describeMoneyAction,
} from '@/components/adminPanelHelpers';

export interface AdminMoneyPanelProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  withSaving: <T>(key: string, action: () => Promise<T>, fallback?: string) => Promise<T>;
  isSaving: string;
  canBillingRead: boolean;
  canBillingWrite: boolean;
  moneySummary: any | null;
  moneyView: string;
  isLoadingMoneySummary: boolean;
  moneyCashDrafts: Record<string, { balanceInr: string; notes: string }>;
  moneyBudgetDrafts: Record<string, any>;
  newMoneyBudgetDraft: any;
  accountingSummary: any | null;
  analyticsSummary: any | null;
  onSetMoneyView: (view: string) => void;
  onSetMoneyCashDrafts: React.Dispatch<React.SetStateAction<Record<string, { balanceInr: string; notes: string }>>>;
  onSetMoneyBudgetDrafts: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  onSetNewMoneyBudgetDraft: React.Dispatch<React.SetStateAction<any>>;
  onSyncMoneyProviders: (provider: string) => void;
  onReloadMoneySummary: () => void;
  onSaveMoneyCash: () => void;
  onCreateMoneyBudget: () => void;
  onSaveMoneyBudget: (budget: any) => void;
  onMoneyRecommendedAction: (action: string) => void;
}

export const AdminMoneyPanel: React.FC<AdminMoneyPanelProps> = ({
  moneySummary,
  moneyView,
  isLoadingMoneySummary,
  moneyCashDrafts,
  moneyBudgetDrafts,
  newMoneyBudgetDraft,
  canBillingWrite,
  isSaving,
  accountingSummary,
  analyticsSummary,
  onSetMoneyView,
    onSetMoneyCashDrafts,
  onSetMoneyBudgetDrafts,
  onSetNewMoneyBudgetDraft,
  onSyncMoneyProviders,
  onReloadMoneySummary,
  onSaveMoneyCash,
  onCreateMoneyBudget,
  onSaveMoneyBudget,
  onMoneyRecommendedAction,
}) => {
  const moneyProviders = moneySummary?.providers?.items || [];
  const moneyBudgets = moneySummary?.budgets?.items || [];
  const moneyCashAccounts = moneySummary?.cash?.accounts || [];
  const moneyAnomalies = (moneySummary?.anomalies || []).slice(0, 8);

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
            <Ticket size={16} className="text-indigo-600" />
            Money Control Plane
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Actual provider billing, operator cash, budgets, runway, and accounting drill-down in one solo-dev view.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => { void onSyncMoneyProviders('all'); }}
            className="rounded border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700"
          >
            Sync Providers
          </button>
          <button
            onClick={() => { void onReloadMoneySummary(); }}
            className="rounded border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-700"
          >
            {isLoadingMoneySummary ? 'Refreshing...' : 'Refresh Money'}
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {([
          ['overview', 'Overview'],
          ['providers', 'Cloud Providers'],
          ['cash', 'Cash & Runway'],
          ['budgets', 'Budgets'],
          ['accounting', 'Accounting'],
        ] as Array<[MoneyView, string]>).map(([tabId, label]) => (
          <button
            key={tabId}
            onClick={() => onSetMoneyView(tabId)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${moneyView === tabId ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-gray-200 bg-white text-gray-700'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {moneyView === 'overview' && (
        <div className="space-y-4 text-xs">
          <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Cash available</div><div className="mt-1 text-lg font-bold text-gray-900">{formatInr(moneySummary?.overview?.availableCashInr)}</div></div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Runway</div><div className="mt-1 text-lg font-bold text-gray-900">{asNumber(moneySummary?.overview?.runwayDays).toLocaleString()} days</div></div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Month revenue</div><div className="mt-1 text-lg font-bold text-gray-900">{formatInr(moneySummary?.overview?.monthRevenueInr)}</div></div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Provider spend</div><div className="mt-1 text-lg font-bold text-gray-900">{formatInr(moneySummary?.overview?.monthProviderSpendInr)}</div></div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Net burn</div><div className="mt-1 text-lg font-bold text-gray-900">{formatInr(moneySummary?.overview?.monthBurnInr)}</div></div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Budget risk</div><div className={`mt-2 inline-flex rounded-full border px-2 py-1 text-xs font-semibold ${moneyRiskTone(moneySummary?.overview?.budgetRiskState)}`}>{String(moneySummary?.overview?.budgetRiskState || 'ok').toUpperCase()}</div></div>
          </div>
          <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
              <div className="mb-2 font-semibold text-gray-800">Live anomalies</div>
              <div className="space-y-2">
                {moneyAnomalies.length === 0 && <div className="text-gray-500">No active money anomalies.</div>}
                {moneyAnomalies.map((item: any) => (
                  <div key={item.id} className={`rounded-lg border p-3 ${moneyRiskTone(item.severity)}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold">{item.title}</div>
                      <div className="text-xs uppercase">{item.severity}</div>
                    </div>
                    <div className="mt-1 text-xs">{item.detail}</div>
                    {(item.recommendedActions || []).length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(item.recommendedActions || []).slice(0, 2).map((action: any) => (
                          <button
                            key={`${item.id}_${action}`}
                            onClick={() => { void onMoneyRecommendedAction(action); }}
                            className="rounded border border-current px-2 py-1 text-xs font-semibold"
                          >
                            {describeMoneyAction(action)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
              <div className="mb-2 font-semibold text-gray-800">Provider health</div>
              <div className="space-y-2">
                {moneyProviders.map((provider: any) => (
                  <div key={provider.provider} className="rounded-lg border border-gray-200 bg-white p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-gray-800">{provider.displayName}</div>
                      <span className={`rounded-full border px-2 py-1 text-xs font-semibold ${moneyRiskTone(provider.status)}`}>{provider.status}</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-gray-600">
                      <div>Actual month: <strong>{formatInr(provider.actualWindows?.monthInr)}</strong></div>
                      <div>Estimated month: <strong>{formatInr(provider.estimatedWindows?.monthInr)}</strong></div>
                      <div>Variance: <strong>{formatInr(provider.estimatedVsActualDelta)}</strong></div>
                      <div>Last sync: <strong>{formatDate(provider.lastProviderSyncAt || provider.lastSuccessAt || provider.lastAttemptAt)}</strong></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {moneyView === 'providers' && (
        <div className="space-y-3 text-xs">
          <div className="grid gap-3 md:grid-cols-2">
            {moneyProviders.map((provider: any) => (
              <div key={provider.provider} className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="font-semibold text-gray-800">{provider.displayName}</div>
                  <span className={`rounded-full border px-2 py-1 text-xs font-semibold ${moneyRiskTone(provider.status)}`}>{provider.status}</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-gray-200 bg-white p-2">Today: <strong>{formatInr(provider.actualWindows?.todayInr)}</strong></div>
                  <div className="rounded-lg border border-gray-200 bg-white p-2">Last 7d: <strong>{formatInr(provider.actualWindows?.last7dInr)}</strong></div>
                  <div className="rounded-lg border border-gray-200 bg-white p-2">Month: <strong>{formatInr(provider.actualWindows?.monthInr)}</strong></div>
                  <div className="rounded-lg border border-gray-200 bg-white p-2">Trailing 30d: <strong>{formatInr(provider.actualWindows?.trailing30dInr)}</strong></div>
                </div>
                <div className="mt-2 rounded-lg border border-gray-200 bg-white p-2 text-xs text-gray-600">
                  <div>Estimate: <strong>{formatInr(provider.estimatedWindows?.monthInr)}</strong></div>
                  <div>Variance: <strong>{formatInr(provider.estimatedVsActualDelta)}</strong></div>
                  <div>Coverage: <strong>{Math.round(asNumber(provider.providerCoverage) * 100)}%</strong></div>
                  <div>Source: <strong>{provider.source}</strong></div>
                  <div>Freshness: <strong>{provider.stale ? 'Stale' : 'Fresh'}</strong></div>
                  {provider.detail ? <div className="mt-1 text-gray-500">{provider.detail}</div> : null}
                </div>
                <div className="mt-2 rounded-lg border border-gray-200 bg-white p-2">
                  <div className="mb-1 font-semibold text-gray-800">Top cost drivers</div>
                  <div className="space-y-1 text-xs text-gray-600">
                    {(provider.topDrivers || []).slice(0, 5).map((driver: any) => (
                      <div key={`${provider.provider}_${driver.label}_${driver.detail || ''}`} className="flex items-center justify-between gap-2">
                        <span className="truncate">{driver.label}{driver.detail ? ` \u2022 ${driver.detail}` : ''}</span>
                        <strong>{formatInr(driver.amountInr)}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {moneyView === 'cash' && (
        <div className="space-y-3 text-xs">
          <div className="grid gap-3 md:grid-cols-5">
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Available</div><div className="mt-1 text-lg font-bold text-gray-900">{formatInr(moneySummary?.cash?.availableCashInr)}</div></div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Pending</div><div className="mt-1 text-lg font-bold text-gray-900">{formatInr(moneySummary?.cash?.pendingCashInr)}</div></div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Liability</div><div className="mt-1 text-lg font-bold text-gray-900">{formatInr(moneySummary?.cash?.liabilityInr)}</div></div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Net available</div><div className="mt-1 text-lg font-bold text-gray-900">{formatInr(moneySummary?.cash?.netAvailableCashInr)}</div></div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Runway</div><div className="mt-1 text-lg font-bold text-gray-900">{asNumber(moneySummary?.runway?.runwayDays).toLocaleString()} days</div></div>
          </div>
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="font-semibold text-gray-800">Cash accounts and assumptions</div>
              <button
                onClick={() => { void onSaveMoneyCash(); }}
                disabled={!canBillingWrite || Boolean(isSaving)}
                className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 disabled:opacity-60"
              >
                {isSaving === 'money_cash_save' ? 'Saving...' : 'Save Cash Inputs'}
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {moneyCashAccounts.map((account: any) => (
                <div key={account.accountId} className="rounded-lg border border-gray-200 bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-gray-800">{account.name}</div>
                      <div className="text-xs text-gray-500">{account.type}</div>
                    </div>
                    <span className={`rounded-full border px-2 py-1 text-xs font-semibold ${account.editable !== false ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'border-gray-200 bg-gray-100 text-gray-600'}`}>
                      {account.editable !== false ? 'Editable' : 'Derived'}
                    </span>
                  </div>
                  {account.editable !== false ? (
                    <div className="mt-2 grid gap-2">
                      <input
                        value={moneyCashDrafts[account.accountId]?.balanceInr || ''}
                        onChange={(event) => onSetMoneyCashDrafts((prev) => ({
                          ...prev,
                          [account.accountId]: { balanceInr: event.target.value, notes: prev[account.accountId]?.notes || '' },
                        }))}
                        className="h-9 rounded border border-gray-200 px-2 text-xs"
                        placeholder="Balance in INR"
                      />
                      <input
                        value={moneyCashDrafts[account.accountId]?.notes || ''}
                        onChange={(event) => onSetMoneyCashDrafts((prev) => ({
                          ...prev,
                          [account.accountId]: { balanceInr: prev[account.accountId]?.balanceInr || '0', notes: event.target.value },
                        }))}
                        className="h-9 rounded border border-gray-200 px-2 text-xs"
                        placeholder="Notes"
                      />
                    </div>
                  ) : (
                    <div className="mt-2 text-sm font-semibold text-gray-900">{formatInr(account.balanceInr)}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {moneyView === 'budgets' && (
        <div className="space-y-3 text-xs">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Total budget</div><div className="mt-1 text-lg font-bold text-gray-900">{formatInr(moneySummary?.budgets?.totalBudgetInr)}</div></div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Warnings</div><div className="mt-1 text-lg font-bold text-gray-900">{asNumber(moneySummary?.budgets?.warningCount).toLocaleString()}</div></div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Critical</div><div className="mt-1 text-lg font-bold text-gray-900">{asNumber(moneySummary?.budgets?.criticalCount).toLocaleString()}</div></div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Risk state</div><div className={`mt-2 inline-flex rounded-full border px-2 py-1 text-xs font-semibold ${moneyRiskTone(moneySummary?.budgets?.riskState)}`}>{String(moneySummary?.budgets?.riskState || 'ok').toUpperCase()}</div></div>
          </div>
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="mb-2 font-semibold text-gray-800">Create budget</div>
            <div className="grid gap-2 md:grid-cols-3 xl:grid-cols-7">
              <input value={newMoneyBudgetDraft.name} onChange={(event) => onSetNewMoneyBudgetDraft((prev: any) => ({ ...prev, name: event.target.value }))} placeholder="Budget name" title="Budget name" className="h-9 rounded border border-gray-200 px-2 text-xs" />
              <select value={newMoneyBudgetDraft.scopeType} onChange={(event) => onSetNewMoneyBudgetDraft((prev: any) => ({ ...prev, scopeType: event.target.value }))} title="Scope type" className="h-9 rounded border border-gray-200 px-2 text-xs">
                <option value="global">global</option>
                <option value="provider">provider</option>
                <option value="domain">domain</option>
              </select>
              <input value={newMoneyBudgetDraft.scopeKey} onChange={(event) => onSetNewMoneyBudgetDraft((prev: any) => ({ ...prev, scopeKey: event.target.value }))} placeholder="scope key" title="Scope key" className="h-9 rounded border border-gray-200 px-2 text-xs" />
              <input value={newMoneyBudgetDraft.amountInr} onChange={(event) => onSetNewMoneyBudgetDraft((prev: any) => ({ ...prev, amountInr: event.target.value }))} placeholder="amountInr" title="Amount INR" className="h-9 rounded border border-gray-200 px-2 text-xs" />
              <input value={newMoneyBudgetDraft.warningPct} onChange={(event) => onSetNewMoneyBudgetDraft((prev: any) => ({ ...prev, warningPct: event.target.value }))} placeholder="warning%" title="Warning %" className="h-9 rounded border border-gray-200 px-2 text-xs" />
              <input value={newMoneyBudgetDraft.criticalPct} onChange={(event) => onSetNewMoneyBudgetDraft((prev: any) => ({ ...prev, criticalPct: event.target.value }))} placeholder="critical%" title="Critical %" className="h-9 rounded border border-gray-200 px-2 text-xs" />
              <select value={newMoneyBudgetDraft.source} onChange={(event) => onSetNewMoneyBudgetDraft((prev: any) => ({ ...prev, source: event.target.value }))} title="Source" className="h-9 rounded border border-gray-200 px-2 text-xs">
                <option value="manual">manual</option>
                <option value="gcp_budget_api">gcp_budget_api</option>
                <option value="modal_mirror">modal_mirror</option>
              </select>
            </div>
            <div className="mt-2">
              <button
                onClick={() => { void onCreateMoneyBudget(); }}
                disabled={!canBillingWrite || Boolean(isSaving)}
                className="rounded border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 disabled:opacity-60"
              >
                {isSaving === 'money_budget_create' ? 'Creating...' : 'Create Budget'}
              </button>
            </div>
          </div>
          <div className="space-y-2">
            {moneyBudgets.map((budget: any) => {
              const draft = moneyBudgetDrafts[budget.budgetId] || {
                name: budget.name,
                scopeType: budget.scopeType,
                scopeKey: budget.scopeKey,
                amountInr: String(asNumber(budget.amountInr)),
                warningPct: String(asNumber(budget.warningPct)),
                criticalPct: String(asNumber(budget.criticalPct)),
                source: budget.source,
                enabled: budget.enabled !== false,
              };
              return (
                <div key={budget.budgetId} className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-gray-800">{budget.name}</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full border px-2 py-1 text-xs font-semibold ${moneyRiskTone(budget.riskState)}`}>{String(budget.riskState || 'ok').toUpperCase()}</span>
                      {budget.readOnly ? <span className="rounded-full border border-gray-200 bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-600">Imported</span> : null}
                    </div>
                  </div>
                  <div className="grid gap-2 md:grid-cols-3 xl:grid-cols-7">
                    <input value={draft.name} onChange={(event) => onSetMoneyBudgetDrafts((prev) => ({ ...prev, [budget.budgetId]: { ...draft, name: event.target.value } }))} title="Budget name" className="h-9 rounded border border-gray-200 px-2 text-xs" />
                    <select value={draft.scopeType} onChange={(event) => onSetMoneyBudgetDrafts((prev) => ({ ...prev, [budget.budgetId]: { ...draft, scopeType: event.target.value } }))} title="Scope type" className="h-9 rounded border border-gray-200 px-2 text-xs">
                      <option value="global">global</option>
                      <option value="provider">provider</option>
                      <option value="domain">domain</option>
                    </select>
                    <input value={draft.scopeKey} onChange={(event) => onSetMoneyBudgetDrafts((prev) => ({ ...prev, [budget.budgetId]: { ...draft, scopeKey: event.target.value } }))} title="Scope key" className="h-9 rounded border border-gray-200 px-2 text-xs" />
                    <input value={draft.amountInr} onChange={(event) => onSetMoneyBudgetDrafts((prev) => ({ ...prev, [budget.budgetId]: { ...draft, amountInr: event.target.value } }))} title="Amount INR" className="h-9 rounded border border-gray-200 px-2 text-xs" />
                    <input value={draft.warningPct} onChange={(event) => onSetMoneyBudgetDrafts((prev) => ({ ...prev, [budget.budgetId]: { ...draft, warningPct: event.target.value } }))} title="Warning %" className="h-9 rounded border border-gray-200 px-2 text-xs" />
                    <input value={draft.criticalPct} onChange={(event) => onSetMoneyBudgetDrafts((prev) => ({ ...prev, [budget.budgetId]: { ...draft, criticalPct: event.target.value } }))} title="Critical %" className="h-9 rounded border border-gray-200 px-2 text-xs" />
                    <select value={draft.source} onChange={(event) => onSetMoneyBudgetDrafts((prev) => ({ ...prev, [budget.budgetId]: { ...draft, source: event.target.value } }))} title="Source" className="h-9 rounded border border-gray-200 px-2 text-xs">
                      <option value="manual">manual</option>
                      <option value="gcp_budget_api">gcp_budget_api</option>
                      <option value="modal_mirror">modal_mirror</option>
                    </select>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                    <span>Spend: <strong>{formatInr(budget.currentSpendInr)}</strong></span>
                    <span>Remaining: <strong>{formatInr(budget.remainingInr)}</strong></span>
                    <span>Warning: <strong>{formatInr(budget.warningThresholdInr)}</strong></span>
                    <span>Critical: <strong>{formatInr(budget.criticalThresholdInr)}</strong></span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      onClick={() => { void onSaveMoneyBudget(budget); }}
                      disabled={!canBillingWrite || Boolean(isSaving)}
                      className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 disabled:opacity-60"
                    >
                      {isSaving === `money_budget_${budget.budgetId}` ? 'Saving...' : 'Save Budget'}
                    </button>
                    {(budget.recommendedActions || []).slice(0, 2).map((action: any) => (
                      <button
                        key={`${budget.budgetId}_${action}`}
                        onClick={() => { void onMoneyRecommendedAction(action); }}
                        className="rounded border border-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-700"
                      >
                        {describeMoneyAction(action)}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {moneyBudgets.length === 0 && <div className="rounded-xl border border-dashed border-gray-200 p-4 text-xs text-gray-500">No budgets yet. Create one above to start threshold monitoring.</div>}
          </div>
        </div>
      )}

      {moneyView === 'accounting' && (
        <div className="grid gap-3 md:grid-cols-4 text-xs">
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="text-gray-500">Paid revenue</div>
            <div className="mt-1 text-lg font-bold text-gray-900">{formatInr(accountingSummary?.revenue?.paidInr)}</div>
          </div>
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="text-gray-500">Total spend</div>
            <div className="mt-1 text-lg font-bold text-gray-900">{formatInr(accountingSummary?.expenditure?.totalInr)}</div>
          </div>
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="text-gray-500">Margin</div>
            <div className="mt-1 text-lg font-bold text-gray-900">{formatInr(accountingSummary?.marginInr)}</div>
          </div>
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="text-gray-500">Coupon redemptions</div>
            <div className="mt-1 text-lg font-bold text-gray-900">{asNumber(analyticsSummary?.checkoutsCompleted).toLocaleString()}</div>
          </div>
        </div>
      )}
    </section>
  );
};
