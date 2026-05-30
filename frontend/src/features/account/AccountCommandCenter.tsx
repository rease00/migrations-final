'use client';
import React, { useMemo } from 'react';
import { useAccountData } from './hooks/useAccountData';
import { AccountTabKey } from './model/tabs';
import { AccountShell } from './components/AccountShell';
import { AccountSection } from './components/sections/AccountSection';
import { BillingSection } from './components/sections/BillingSection';
import { UsageSection } from './components/sections/UsageSection';
import { SecurityHub } from './components/sections/SecuritySection';
import { PreferencesSection } from './components/sections/PreferencesSection';
import { SupportSection } from './components/sections/SupportSection';
import { ActivitySection } from './components/sections/ActivitySection';
import { AppScreen } from '@/types';
import { APP_ROUTE_PATHS } from '../../app/navigation';
import { 
  BILLING_PROFILE_FIELDS 
} from './hooks/accountUtils';
import {
  formatVfRatePerCharacter,
  formatCharsPerVf
} from './components/AccountShared';
import { UI_BRAND_THEME_CONFIGS } from '../../shared/theme/brandThemes';
import { ACCOUNT_DELETE_CONFIRM_PHRASE } from '@services/accountService';


export const RedesignedAccountView: React.FC<{
  setScreen: (s: AppScreen) => void;
  embeddedMode?: boolean;
  initialTab?: AccountTabKey;
}> = ({ setScreen, embeddedMode = false, initialTab }) => {
  const data = useAccountData(initialTab);
  const { activeTab, isDarkUi, user, summary, planName, brandThemeChoice } = data;

  const activeBrandThemeLabel = useMemo(() => {
     return UI_BRAND_THEME_CONFIGS[brandThemeChoice]?.label || 'Default';
  }, [brandThemeChoice]);

  const renderActiveSection = () => {
    switch (activeTab) {
      case 'account':
        return (
          <AccountSection 
            {...data} 
            APP_ROUTE_PATHS={APP_ROUTE_PATHS}
            userDisplayName={user.name || 'User'}
            userEmail={user.email || ''}
            accountStatus="Active"
            providerSummary={data.providerSummary}
            memberSinceLabel={data.memberSinceLabel}
            accountOverviewItems={data.accountOverviewItems}
            allowedEngineSummary={data.allowedEngineSummary}
            renewalHeadline=""
            recentActivity={data.activityRows}
            paymentMethodLabel={data.paymentMethodLabel}
            canManageBilling={data.canManageBilling}
            readersFavoritesSummary={data.readersFavoritesSummary}
            readersProgressSummary={data.readersProgressSummary}
            writerWorkspaceSummary={data.writerWorkspaceSummary}
            openWorkspacePath={(p) => window.location.assign(p)}
            setTab={data.setActiveTab}
            hasUnlimitedAccess={data.hasUnlimitedAccess}
          />
        );
      case 'billing':
        return (
          <BillingSection 
            {...data}
            isPaidPlan={data.isPaidPlan}
            renewalHeadline=""
            renewalDetail=""
            allowedEngineSummary={data.allowedEngineSummary}
            paymentMethodLabel={data.paymentMethodLabel}
            canManageBilling={data.canManageBilling}
            billingActionVisibility={data.billingActionVisibility}
            billingProfileStatusMessage="Autosave active"
            billingProfileStatusTone="neutral"
            canEditBillingProfile={!data.isAdmin}
            BILLING_PROFILE_FIELDS={BILLING_PROFILE_FIELDS}
            visibleInvoices={summary.invoices.slice(0, data.showAllInvoices ? summary.invoices.length : 4)}
            invoices={summary.invoices}
            recurringBenefit={0}
          />
        );
      case 'usage':
        return (
          <UsageSection 
            {...data}
            hasUnlimitedAccess={data.hasUnlimitedAccess}
            monthlyUsed={data.monthlyUsed}
            monthlyLimit={data.monthlyLimit}
            availableBalance={data.availableBalance}
            allowedEngines={summary.plan.allowedEngines}
            engineRateRows={[
              { engine: 'VECTOR', rate: 1.0, isAllowed: true, usageLabel: 'High fidelity' },
              { engine: 'PRIME', rate: 0.5, isAllowed: true, usageLabel: 'Fast performance' }
            ]}
            formatVfRatePerCharacter={formatVfRatePerCharacter}
            formatCharsPerVf={formatCharsPerVf}
            usageTone="success"
            projectedUsage={data.projectedUsage}
            isProjectedUsageVisible={data.isProjectedUsageVisible}
          />
        );
      case 'security':
        return (
          <SecurityHub 
            {...data}
            userEmail={user.email || ''}
            providerSummary={data.providerSummary}
            memberSinceLabel={data.memberSinceLabel}
            ACCOUNT_DELETE_CONFIRM_PHRASE="DELETE MY ACCOUNT"
            handleDeleteAccount={data.handleDeleteAccount}
            deleteAccountError={data.deleteAccountError}
          />
        );

      case 'preferences':
        return (
          <PreferencesSection
            isDarkUi={isDarkUi}
            themeChoice={data.themeChoice}
            setThemeChoice={data.setThemeChoice}
            brandThemeChoice={data.brandThemeChoice}
            setBrandThemeChoice={data.setBrandThemeChoice}
          />
        );
      case 'support':
        return (
          <SupportSection 
            {...data}
            supportText={data.supportText}
            setSupportText={data.setSupportText}
            handleSendSupport={data.handleSendSupport}
            isSendingSupport={data.isSendingSupport}
            isLoadingSupport={data.isLoadingSupport}
            supportLoadState={data.supportLoadState}
            supportLoadError={data.supportLoadError}
            loadSupportData={data.loadSupportData}
            supportConversationCards={data.supportConversationCards}
            highlightedConversationId={data.highlightedConversationId}
            setHighlightedConversationId={data.setHighlightedConversationId}
            handleMarkUnresolved={data.handleMarkUnresolved}
            conversationRefs={data.conversationRefs}
          />
        );
      case 'activity':
        return <ActivitySection {...data} activityRows={data.activityRows} />;
      default:
        return null;
    }
  };

  return (
    <AccountShell
      isDarkUi={isDarkUi}
      activeTab={activeTab}
      setTab={data.setActiveTab}
      userDisplayName={user.name || 'User'}
      userEmail={user.email || ''}
      planName={planName}
      embeddedMode={embeddedMode}
    >
      {renderActiveSection()}
    </AccountShell>
  );
};
