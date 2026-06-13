import React, { useState, useCallback, useEffect } from 'react';
import { useAdminPermissions } from '../context/AdminPermissionContext';
import { AdminMoneyPanel } from '../components/panels/AdminMoneyPanel';
import {
  fetchAdminMoneySummary,
  syncAdminMoneyProviders,
  patchAdminMoneyCash,
  createAdminMoneyBudget,
  patchAdminMoneyBudget,
  patchAdminFeatureFlag,
  runOpsGuardianAction,
  type AdminMoneySummary,
} from '@/services/adminService';
import type { MoneyView } from '@/features/admin/model/loadPlan';

interface AdminMoneyPageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  onRefreshEntitlements: () => Promise<void>;
  onConfirmAction: (opts: { title: string; description?: string; confirmLabel?: string; variant?: "danger" | "primary" | "ghost" }) => Promise<boolean>;
}

type MoneyBudgetDraft = {
  name: string; scopeType: string; scopeKey: string; amountInr: string;
  warningPct: string; criticalPct: string; source: string; enabled: boolean;
};

const asNumber = (value: unknown): number => {
  const next = Number(value || 0);
  return Number.isFinite(next) ? next : 0;
};

export const AdminMoneyPage: React.FC<AdminMoneyPageProps> = ({
  adminApiBaseUrl,
  onToast,
  onConfirmAction: _onConfirmAction,
}) => {
  const perms = useAdminPermissions();
  const [moneySummary, setMoneySummary] = useState<AdminMoneySummary | null>(null);
  const [moneyView, setMoneyView] = useState<MoneyView>('overview');
  const [isLoadingMoneySummary, setIsLoadingMoneySummary] = useState(false);
  const [moneyCashDrafts, setMoneyCashDrafts] = useState<Record<string, { balanceInr: string; notes: string }>>({});
  const [moneyBudgetDrafts, setMoneyBudgetDrafts] = useState<Record<string, MoneyBudgetDraft>>({});
  const [newMoneyBudgetDraft, setNewMoneyBudgetDraft] = useState<MoneyBudgetDraft>({
    name: '', scopeType: 'global', scopeKey: 'all', amountInr: '10000',
    warningPct: '80', criticalPct: '100', source: 'manual', enabled: true,
  });

  // Accounting data (shared with Ops but also shown in Money accounting view)
  const [accountingSummary] = useState<any | null>(null);
  const [analyticsSummary] = useState<any | null>(null);

  const reloadMoneySummarySafely = useCallback(async () => {
    setIsLoadingMoneySummary(true);
    try {
      const data = await fetchAdminMoneySummary(adminApiBaseUrl);
      setMoneySummary(data);
    } catch {
      onToast('Failed to load billing metrics.', 'error');
    } finally {
      setIsLoadingMoneySummary(false);
    }
  }, [adminApiBaseUrl, onToast]);

  useEffect(() => {
    void reloadMoneySummarySafely();
  }, [reloadMoneySummarySafely]);

  // Initialize drafts from moneySummary
  useEffect(() => {
    const accounts = (moneySummary as any)?.cash?.accounts || [];
    if (accounts.length > 0) {
      setMoneyCashDrafts((prev) => {
        const next: Record<string, { balanceInr: string; notes: string }> = {};
        accounts.forEach((account: any) => {
          next[account.accountId] = prev[account.accountId] || {
            balanceInr: String(asNumber(account.balanceInr)),
            notes: String(account.notes || ''),
          };
        });
        return next;
      });
    }
    const budgetItems = (moneySummary as any)?.budgets?.items || [];
    if (budgetItems.length > 0) {
      setMoneyBudgetDrafts((prev) => {
        const next: Record<string, MoneyBudgetDraft> = {};
        budgetItems.forEach((budget: any) => {
          next[budget.budgetId] = prev[budget.budgetId] || {
            name: String(budget.name || ''),
            scopeType: String(budget.scopeType || 'global'),
            scopeKey: String(budget.scopeKey || 'all'),
            amountInr: String(asNumber(budget.amountInr)),
            warningPct: String(asNumber(budget.warningPct || 80)),
            criticalPct: String(asNumber(budget.criticalPct || 100)),
            source: String(budget.source || 'manual'),
            enabled: budget.enabled !== false,
          };
        });
        return next;
      });
    }
  }, [moneySummary]);

  const handleSyncMoneyProviders = async (provider: 'gcp' | 'modal' | 'all' = 'all') => {
    await perms.withSaving(`money_sync_${provider}`, async () => {
      await syncAdminMoneyProviders(adminApiBaseUrl, provider);
      await reloadMoneySummarySafely();
      onToast(`Provider sync finished for ${provider}.`, 'success');
    });
  };

  const handleSaveMoneyCash = async () => {
    const ms = moneySummary as any;
    const editableAccounts = (ms?.cash?.accounts || [])
      .filter((account: any) => account.editable !== false)
      .map((account: any) => ({
        accountId: account.accountId, name: account.name, type: account.type,
        balanceInr: asNumber(moneyCashDrafts[account.accountId]?.balanceInr),
        notes: String(moneyCashDrafts[account.accountId]?.notes || ''),
      }));
    await perms.withSaving('money_cash_save', async () => {
      await Promise.all(editableAccounts.map((a: any) => patchAdminMoneyCash(adminApiBaseUrl, a.accountId, a)));
      await reloadMoneySummarySafely();
      onToast('Cash and runway inputs updated.', 'success');
    });
  };

  const handleCreateMoneyBudget = async () => {
    await perms.withSaving('money_budget_create', async () => {
      await createAdminMoneyBudget(adminApiBaseUrl, {
        name: newMoneyBudgetDraft.name.trim() || 'Operator Budget',
        scopeType: newMoneyBudgetDraft.scopeType,
        scopeKey: newMoneyBudgetDraft.scopeKey.trim() || 'all',
        amountInr: asNumber(newMoneyBudgetDraft.amountInr),
        warningPct: asNumber(newMoneyBudgetDraft.warningPct),
        criticalPct: asNumber(newMoneyBudgetDraft.criticalPct),
        source: newMoneyBudgetDraft.source,
        enabled: newMoneyBudgetDraft.enabled,
      });
      await reloadMoneySummarySafely();
      setNewMoneyBudgetDraft({ name: '', scopeType: 'global', scopeKey: 'all', amountInr: '10000', warningPct: '80', criticalPct: '100', source: 'manual', enabled: true });
      onToast('Budget created.', 'success');
    });
  };

  const handleSaveMoneyBudget = async (budget: any) => {
    const draft = moneyBudgetDrafts[budget.budgetId];
    if (!draft) return;
    await perms.withSaving(`money_budget_${budget.budgetId}`, async () => {
      await patchAdminMoneyBudget(adminApiBaseUrl, budget.budgetId, {
        name: draft.name.trim() || budget.name, scopeType: draft.scopeType,
        scopeKey: draft.scopeKey.trim() || budget.scopeKey, amountInr: asNumber(draft.amountInr),
        warningPct: asNumber(draft.warningPct), criticalPct: asNumber(draft.criticalPct),
        source: draft.source, enabled: draft.enabled,
      });
      await reloadMoneySummarySafely();
      onToast('Budget updated.', 'success');
    });
  };

  const handleMoneyRecommendedAction = async (action: string) => {
    await perms.withSaving(`money_action_${action}`, async () => {
      switch (action) {
        case 'sync_provider_data': await handleSyncMoneyProviders('all'); return;
        case 'enable_tts_soft_shedding': await patchAdminFeatureFlag('tts_soft_shedding', { enabled: true }, adminApiBaseUrl); break;
        case 'disable_voice_clone': await patchAdminFeatureFlag('voice_clone_enabled', { enabled: false }, adminApiBaseUrl); break;
        case 'pause_publishing_generation': await patchAdminFeatureFlag('publishing_enabled', { enabled: false }, adminApiBaseUrl); break;
        case 'enable_runtime_soft_shedding': await runOpsGuardianAction(adminApiBaseUrl, 'enable_soft_shedding', undefined); break;
        default: onToast(`No mapped action for ${action}.`, 'info'); return;
      }
      onToast(`${action.split('_').join(' ')} applied.`, 'success');
    });
  };



  return (
    <div className="space-y-0.5">
      <AdminMoneyPanel
        adminApiBaseUrl={adminApiBaseUrl}
        onToast={onToast}
        withSaving={perms.withSaving}
        isSaving={perms.isSaving}
        canBillingRead={perms.canBillingRead}
        canBillingWrite={perms.canBillingWrite}
        moneySummary={moneySummary as any}
        moneyView={moneyView}
        isLoadingMoneySummary={isLoadingMoneySummary}
        moneyCashDrafts={moneyCashDrafts}
        moneyBudgetDrafts={moneyBudgetDrafts}
        newMoneyBudgetDraft={newMoneyBudgetDraft}
        accountingSummary={accountingSummary}
        analyticsSummary={analyticsSummary}
        onSetMoneyView={(v: string) => setMoneyView(v as MoneyView)}
        onSetMoneyCashDrafts={setMoneyCashDrafts as any}
        onSetMoneyBudgetDrafts={setMoneyBudgetDrafts as any}
        onSetNewMoneyBudgetDraft={setNewMoneyBudgetDraft as any}
        onSyncMoneyProviders={(provider: string) => { void handleSyncMoneyProviders(provider as any); }}
        onReloadMoneySummary={() => { void reloadMoneySummarySafely(); }}
        onSaveMoneyCash={() => { void handleSaveMoneyCash(); }}
        onCreateMoneyBudget={() => { void handleCreateMoneyBudget(); }}
        onSaveMoneyBudget={(budget: any) => { void handleSaveMoneyBudget(budget); }}
        onMoneyRecommendedAction={(action: string) => { void handleMoneyRecommendedAction(action); }}
      />

    </div>
  );
};
