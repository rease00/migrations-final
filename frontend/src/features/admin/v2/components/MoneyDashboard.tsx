import React from 'react';
import { Ticket, RefreshCw, Loader2 } from 'lucide-react';
import { asNumber, formatInr, formatDate, moneyRiskTone, describeMoneyAction, toPercentLabel } from '@/components/adminPanelHelpers';

interface MoneyDashboardProps {
  moneySummary: any;
  isLoadingMoneySummary: boolean;
  moneyView: string;
  setMoneyView: (v: any) => void;
  moneyCashDrafts: Record<string, { balanceInr: string; notes: string }>;
  setMoneyCashDrafts: React.Dispatch<React.SetStateAction<Record<string, { balanceInr: string; notes: string }>>>;
  moneyBudgetDrafts: Record<string, any>;
  setMoneyBudgetDrafts: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  newMoneyBudgetDraft: any;
  setNewMoneyBudgetDraft: React.Dispatch<React.SetStateAction<any>>;
  onSyncProviders: (provider?: 'gcp' | 'modal' | 'all') => void;
  onReloadSummary: () => void;
  onSaveCash: () => void;
  onCreateBudget: () => void;
  onSaveBudget: (budget: any) => void;
  onRecommendedAction: (action: string) => void;
  canBillingRead: boolean;
  canBillingWrite: boolean;
  accountingSummary: any;
  analyticsSummary: any;
  isSaving: string;
  moneyBudgets: any[];
  moneyProviders: any[];
  moneyCashAccounts: any[];
  moneyAnomalies: any[];
}

export const MoneyDashboard: React.FC<MoneyDashboardProps> = ({
  moneySummary,
  isLoadingMoneySummary,
  moneyView,
  setMoneyView,
  moneyCashDrafts,
  setMoneyCashDrafts,
  moneyBudgetDrafts,
  setMoneyBudgetDrafts,
  newMoneyBudgetDraft,
  setNewMoneyBudgetDraft,
  onSyncProviders,
  onReloadSummary,
  onSaveCash,
  onCreateBudget,
  onSaveBudget,
  onRecommendedAction,
  canBillingRead,
  canBillingWrite,
  accountingSummary,
  analyticsSummary,
  isSaving,
  moneyBudgets,
  moneyProviders,
  moneyCashAccounts,
  moneyAnomalies,
}) => {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
            <Ticket size={16} className="text-indigo-600" />
            Money Control Plane
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Actual provider billing, operator cash, budgets, runway, and accounting drill-down in one view.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onSyncProviders('all')}
            className="rounded border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            Sync Providers
          </button>
          <button
            onClick={onReloadSummary}
            className="rounded border border-gray-200 px-2.5 py-1.5 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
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
        ] as const).map(([tabId, label]) => (
          <button
            key={tabId}
            onClick={() => setMoneyView(tabId)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${moneyView === tabId ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}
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
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Budget risk</div><div className={`mt-2 inline-flex rounded-full border px-2 py-1 text-[10px] font-semibold ${moneyRiskTone(moneySummary?.overview?.budgetRiskState)}`}>{String(moneySummary?.overview?.budgetRiskState || 'ok').toUpperCase()}</div></div>
          </div>
          <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
              <div className="mb-2 font-semibold text-gray-800">Live anomalies</div>
              <div className="space-y-2">
                {moneyAnomalies.length === 0 && <div className="text-gray-500">No active money anomalies.</div>}
                {moneyAnomalies.map((item) => (
                  <div key={item.id} className={`rounded-lg border p-3 ${moneyRiskTone(item.severity)}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold">{item.title}</div>
                      <div className="text-[10px] uppercase">{item.severity}</div>
                    </div>
                    <div className="mt-1 text-[11px]">{item.detail}</div>
                    {Array.isArray(item.recommendedActions) && item.recommendedActions.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {item.recommendedActions.slice(0, 2).map((action: string) => (
                          <button
                            key={`${item.id}_${action}`}
                            onClick={() => onRecommendedAction(action)}
                            className="rounded border border-current px-2 py-1 text-[10px] font-semibold hover:opacity-80"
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
                {moneyProviders.map((provider) => (
                  <div key={provider.provider} className="rounded-lg border border-gray-200 bg-white p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-gray-800">{provider.displayName}</div>
                      <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${moneyRiskTone(provider.status)}`}>{provider.status}</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-gray-600">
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
            {moneyProviders.map((provider) => (
              <div key={provider.provider} className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="font-semibold text-gray-800">{provider.displayName}</div>
                  <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${moneyRiskTone(provider.status)}`}>{provider.status}</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-gray-200 bg-white p-2">Today: <strong>{formatInr(provider.actualWindows?.todayInr)}</strong></div>
                  <div className="rounded-lg border border-gray-200 bg-white p-2">Last 7d: <strong>{formatInr(provider.actualWindows?.last7dInr)}</strong></div>
                  <div className="rounded-lg border border-gray-200 bg-white p-2">Month: <strong>{formatInr(provider.actualWindows?.monthInr)}</strong></div>
                  <div className="rounded-lg border border-gray-200 bg-white p-2">Trailing 30d: <strong>{formatInr(provider.actualWindows?.trailing30dInr)}</strong></div>
                </div>
                <div className="mt-2 rounded-lg border border-gray-200 bg-white p-2 text-[11px] text-gray-600">
                  <div>Estimate: <strong>{formatInr(provider.estimatedWindows?.monthInr)}</strong></div>
                  <div>Variance: <strong>{formatInr(provider.estimatedVsActualDelta)}</strong></div>
                  <div>Coverage: <strong>{Math.round(asNumber(provider.providerCoverage) * 100)}%</strong></div>
                  <div>Source: <strong>{provider.source}</strong></div>
                  <div>Freshness: <strong>{provider.stale ? 'Stale' : 'Fresh'}</strong></div>
                  {provider.detail ? <div className="mt-1 text-gray-500">{provider.detail}</div> : null}
                </div>
                <div className="mt-2 rounded-lg border border-gray-200 bg-white p-2">
                  <div className="mb-1 font-semibold text-gray-800">Top cost drivers</div>
                  <div className="space-y-1 text-[11px] text-gray-600">
                    {(provider.topDrivers || []).slice(0, 5).map((driver: any) => (
                      <div key={`${provider.provider}_${driver.label}_${driver.detail || ''}`} className="flex items-center justify-between gap-2">
                        <span className="truncate">{driver.label}{driver.detail ? ` • ${driver.detail}` : ''}</span>
                        <strong>{formatInr(driver.amountInr)}</strong>
                      </div>
                    ))}
                    {(provider.topDrivers || []).length === 0 && <div className="text-gray-500">No provider-side cost drivers available yet.</div>}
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
                onClick={onSaveCash}
                disabled={!canBillingWrite || Boolean(isSaving)}
                className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 disabled:opacity-60"
              >
                {isSaving === 'money_cash_save' ? 'Saving...' : 'Save Cash Inputs'}
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {moneyCashAccounts.map((account) => (
                <div key={account.accountId} className="rounded-lg border border-gray-200 bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-gray-800">{account.name}</div>
                      <div className="text-[10px] text-gray-500">{account.type}</div>
                    </div>
                    <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${account.editable !== false ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'border-gray-200 bg-gray-100 text-gray-600'}`}>
                      {account.editable !== false ? 'Editable' : 'Derived'}
                    </span>
                  </div>
                  {account.editable !== false ? (
                    <div className="mt-2 grid gap-2">
                      <input
                        value={moneyCashDrafts[account.accountId]?.balanceInr || ''}
                        onChange={(event) => setMoneyCashDrafts((previous) => ({
                          ...previous,
                          [account.accountId]: { balanceInr: event.target.value, notes: previous[account.accountId]?.notes || '' },
                        }))}
                        className="h-9 rounded border border-gray-200 px-2 text-xs"
                        placeholder="Balance in INR"
                      />
                      <input
                        value={moneyCashDrafts[account.accountId]?.notes || ''}
                        onChange={(event) => setMoneyCashDrafts((previous) => ({
                          ...previous,
                          [account.accountId]: { balanceInr: previous[account.accountId]?.balanceInr || '0', notes: event.target.value },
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
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Risk state</div><div className={`mt-2 inline-flex rounded-full border px-2 py-1 text-[10px] font-semibold ${moneyRiskTone(moneySummary?.budgets?.riskState)}`}>{String(moneySummary?.budgets?.riskState || 'ok').toUpperCase()}</div></div>
          </div>
          <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="mb-2 font-semibold text-gray-800">Create budget</div>
            <div className="grid gap-2 md:grid-cols-3 xl:grid-cols-7">
              <input value={newMoneyBudgetDraft.name} onChange={(event) => setNewMoneyBudgetDraft((previous: any) => ({ ...previous, name: event.target.value }))} placeholder="Budget name" className="h-9 rounded border border-gray-200 px-2 text-xs" />
              <select value={newMoneyBudgetDraft.scopeType} onChange={(event) => setNewMoneyBudgetDraft((previous: any) => ({ ...previous, scopeType: event.target.value }))} className="h-9 rounded border border-gray-200 px-2 text-xs">
                <option value="global">global</option>
                <option value="provider">provider</option>
                <option value="domain">domain</option>
              </select>
              <input value={newMoneyBudgetDraft.scopeKey} onChange={(event) => setNewMoneyBudgetDraft((previous: any) => ({ ...previous, scopeKey: event.target.value }))} placeholder="scope key" className="h-9 rounded border border-gray-200 px-2 text-xs" />
              <input value={newMoneyBudgetDraft.amountInr} onChange={(event) => setNewMoneyBudgetDraft((previous: any) => ({ ...previous, amountInr: event.target.value }))} placeholder="amountInr" className="h-9 rounded border border-gray-200 px-2 text-xs" />
              <input value={newMoneyBudgetDraft.warningPct} onChange={(event) => setNewMoneyBudgetDraft((previous: any) => ({ ...previous, warningPct: event.target.value }))} placeholder="warning%" className="h-9 rounded border border-gray-200 px-2 text-xs" />
              <input value={newMoneyBudgetDraft.criticalPct} onChange={(event) => setNewMoneyBudgetDraft((previous: any) => ({ ...previous, criticalPct: event.target.value }))} placeholder="critical%" className="h-9 rounded border border-gray-200 px-2 text-xs" />
              <select value={newMoneyBudgetDraft.source} onChange={(event) => setNewMoneyBudgetDraft((previous: any) => ({ ...previous, source: event.target.value }))} className="h-9 rounded border border-gray-200 px-2 text-xs">
                <option value="manual">manual</option>
                <option value="gcp_budget_api">gcp_budget_api</option>
                <option value="modal_mirror">modal_mirror</option>
              </select>
            </div>
            <div className="mt-2">
              <button
                onClick={onCreateBudget}
                disabled={!canBillingWrite || Boolean(isSaving)}
                className="rounded border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 disabled:opacity-60 hover:bg-indigo-100"
              >
                {isSaving === 'money_budget_create' ? 'Creating...' : 'Create Budget'}
              </button>
            </div>
          </div>
          <div className="space-y-2">
            {moneyBudgets.map((budget) => {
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
                      <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${moneyRiskTone(budget.riskState)}`}>{String(budget.riskState || 'ok').toUpperCase()}</span>
                      {budget.readOnly ? <span className="rounded-full border border-gray-200 bg-gray-100 px-2 py-1 text-[10px] font-semibold text-gray-600">Imported</span> : null}
                    </div>
                  </div>
                  <div className="grid gap-2 md:grid-cols-3 xl:grid-cols-7">
                    <input value={draft.name} onChange={(event) => setMoneyBudgetDrafts((previous) => ({ ...previous, [budget.budgetId]: { ...draft, name: event.target.value } }))} className="h-9 rounded border border-gray-200 px-2 text-xs" />
                    <select value={draft.scopeType} onChange={(event) => setMoneyBudgetDrafts((previous) => ({ ...previous, [budget.budgetId]: { ...draft, scopeType: event.target.value } }))} className="h-9 rounded border border-gray-200 px-2 text-xs">
                      <option value="global">global</option>
                      <option value="provider">provider</option>
                      <option value="domain">domain</option>
                    </select>
                    <input value={draft.scopeKey} onChange={(event) => setMoneyBudgetDrafts((previous) => ({ ...previous, [budget.budgetId]: { ...draft, scopeKey: event.target.value } }))} className="h-9 rounded border border-gray-200 px-2 text-xs" />
                    <input value={draft.amountInr} onChange={(event) => setMoneyBudgetDrafts((previous) => ({ ...previous, [budget.budgetId]: { ...draft, amountInr: event.target.value } }))} className="h-9 rounded border border-gray-200 px-2 text-xs" />
                    <input value={draft.warningPct} onChange={(event) => setMoneyBudgetDrafts((previous) => ({ ...previous, [budget.budgetId]: { ...draft, warningPct: event.target.value } }))} className="h-9 rounded border border-gray-200 px-2 text-xs" />
                    <input value={draft.criticalPct} onChange={(event) => setMoneyBudgetDrafts((previous) => ({ ...previous, [budget.budgetId]: { ...draft, criticalPct: event.target.value } }))} className="h-9 rounded border border-gray-200 px-2 text-xs" />
                    <select value={draft.source} onChange={(event) => setMoneyBudgetDrafts((previous) => ({ ...previous, [budget.budgetId]: { ...draft, source: event.target.value } }))} className="h-9 rounded border border-gray-200 px-2 text-xs">
                      <option value="manual">manual</option>
                      <option value="gcp_budget_api">gcp_budget_api</option>
                      <option value="modal_mirror">modal_mirror</option>
                    </select>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-gray-600">
                    <span>Spend: <strong>{formatInr(budget.currentSpendInr)}</strong></span>
                    <span>Remaining: <strong>{formatInr(budget.remainingInr)}</strong></span>
                    <span>Warning: <strong>{formatInr(budget.warningThresholdInr)}</strong></span>
                    <span>Critical: <strong>{formatInr(budget.criticalThresholdInr)}</strong></span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      onClick={() => onSaveBudget(budget)}
                      disabled={!canBillingWrite || Boolean(isSaving)}
                      className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 disabled:opacity-60 hover:bg-emerald-100"
                    >
                      {isSaving === `money_budget_${budget.budgetId}` ? 'Saving...' : 'Save Budget'}
                    </button>
                    {(budget.recommendedActions || []).slice(0, 2).map((action: string) => (
                      <button
                        key={`${budget.budgetId}_${action}`}
                        onClick={() => onRecommendedAction(action)}
                        className="rounded border border-gray-200 px-2.5 py-1 text-[10px] font-semibold text-gray-700 hover:bg-white"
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
        <div className="space-y-4">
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
          <div className="rounded-xl border border-indigo-50 bg-indigo-50/30 p-4 text-xs">
             <p className="text-indigo-700 font-medium">Accounting Drill-down available in Ops panel.</p>
          </div>
        </div>
      )}
    </section>
  );
};
