/**
 * BillingTabs — Compact pill-style tab navigation for the billing center.
 *
 * 3 tabs: Plans, VF Top-Ups, Voice Clone.
 * Centered, beautiful pill design with active glow.
 */

import React from 'react';
import { CreditCard, Zap, Mic } from 'lucide-react';
import type { BillingCenterTab } from './BillingCenter.types';
import { BILLING_CENTER_TABS } from './BillingCenter.types';

interface BillingTabsProps {
  activeTab: BillingCenterTab;
  onChange: (tab: BillingCenterTab) => void;
}

const ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
  CreditCard,
  Zap,
  Mic,
};

export function BillingTabs({ activeTab, onChange }: BillingTabsProps) {
  const handleKeyDown = (e: React.KeyboardEvent, currentIndex: number) => {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % BILLING_CENTER_TABS.length;
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + BILLING_CENTER_TABS.length) % BILLING_CENTER_TABS.length;
    if (nextIndex === null) return;
    e.preventDefault();
    const nextTab = BILLING_CENTER_TABS[nextIndex];
    if (nextTab) onChange(nextTab.id);
  };

  return (
    <div className="bc-tabs" role="tablist" aria-label="Billing sections">
      <div className="bc-tabs__inner">
        {BILLING_CENTER_TABS.map((tab, idx) => {
          const isActive = tab.id === activeTab;
          const Icon = ICON_MAP[tab.icon];
          const panelId = `billing-panel-${tab.id}`;

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={panelId}
              id={`billing-tab-${tab.id}`}
              onClick={() => onChange(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`bc-tab ${isActive ? 'bc-tab--active' : ''}`}
            >
              {Icon && <Icon className="bc-tab__icon" />}
              <span className="bc-tab__label">{tab.label}</span>
              <span className="bc-tab__label-short">{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
