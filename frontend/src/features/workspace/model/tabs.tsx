import React from 'react';
import { BookOpen, Coins, History, Mic, ShieldCheck, Volume2 } from 'lucide-react';

export enum WorkspaceTab {
  LIBRARY = 'LIBRARY',
  NOVEL = 'LIBRARY',
  STUDIO = 'STUDIO',
  VOICE_CLONING = 'VOICE_CLONING',
  BILLING = 'BILLING',
  ADMIN = 'ADMIN',
}

export type WorkspaceNavSection = 'create' | 'account' | 'admin';

export const WORKSPACE_NAV_SECTION_LABELS: Record<WorkspaceNavSection, string> = {
  create: 'Create',
  account: 'Account',
  admin: 'Admin',
};

export interface WorkspaceTabConfig {
  id: WorkspaceTab;
  icon: React.ReactNode;
  label: string;
  displayLabel: string;
  section: WorkspaceNavSection;
  route: string;
}

export type WorkspaceTabItem = WorkspaceTabConfig;

export interface WorkspacePreloadTargetOptions {
  allowNextPreloadFromStudio?: boolean;
}

export const getWorkspaceTabs = (isAdmin: boolean): WorkspaceTabConfig[] => {
  const tabs: WorkspaceTabConfig[] = [
    {
      id: WorkspaceTab.STUDIO,
      icon: <Mic size={18} />,
      label: 'Studio',
      displayLabel: 'Studio',
      section: 'create',
      route: '/app/studio',
    },
    {
      id: WorkspaceTab.LIBRARY,
      icon: <BookOpen size={18} />,
      label: 'Novels',
      displayLabel: 'Novels',
      section: 'create',
      route: '/app/library',
    },
    {
      id: WorkspaceTab.VOICE_CLONING,
      icon: <Volume2 size={18} />,
      label: 'Voices',
      displayLabel: 'Voices',
      section: 'create',
      route: '/app/voices',
    },

    {
      id: WorkspaceTab.BILLING,
      icon: <Coins size={18} />,
      label: 'Billing',
      displayLabel: 'Billing',
      section: 'account',
      route: '/app/billing',
    },
  ];

  if (isAdmin) {
    tabs.push({
      id: WorkspaceTab.ADMIN,
      icon: <ShieldCheck size={18} />,
      label: 'Admin',
      displayLabel: 'Ops',
      section: 'admin',
      route: '/app/admin',
    });
  }

  return tabs;
};

export const resolveWorkspaceNextPreloadTab = (
  tabs: WorkspaceTabItem[],
  activeTab: WorkspaceTab,
  options: WorkspacePreloadTargetOptions = {}
): WorkspaceTab | null => {
  const activeIndex = tabs.findIndex((item) => item.id === activeTab);
  if (activeIndex < 0) return null;

  const nextTab = tabs[activeIndex + 1]?.id;
  if (!nextTab) return null;

  if (
    activeTab === WorkspaceTab.STUDIO
    && options.allowNextPreloadFromStudio !== true
  ) {
    return null;
  }
  return nextTab;
};
