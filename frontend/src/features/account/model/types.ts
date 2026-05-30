import { AccountTabKey } from './tabs';

export interface ReadersWorkspaceSnapshot {
  favoritesCount: number;
  lastPlayedTitle: string;
  selectedProjectId: string;
  selectedChapterId: string;
}

export type ThemeChoice = 'light' | 'dark' | 'system';

export type SupportLoadState = 'idle' | 'loading' | 'ready' | 'forbidden' | 'error';

export interface SupportLoadOptions {
  force?: boolean;
}

export type BillingProfileSaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface AccountTabMeta {
  title: string;
  detail: string;
}

export const ACCOUNT_TAB_META: Record<AccountTabKey, AccountTabMeta> = {
  account: {
    title: 'Account',
    detail: 'Identity plus platform access across Studio and Novels.',
  },
  billing: {
    title: 'Billing',
    detail: 'Plans, payment status, invoices, and renewals.',
  },
  usage: {
    title: 'Usage',
    detail: 'Daily, monthly, and lifetime VF usage split by engine.',
  },
  security: {
    title: 'Security',
    detail: 'Manage your password, MFA, and active sessions.',
  },
  preferences: {
    title: 'Preferences',
    detail: 'Theme plus inbox and email notification controls.',
  },
  support: {
    title: 'Support',
    detail: 'Send requests and track support conversation status.',
  },
  activity: {
    title: 'Activity',
    detail: 'Recent generation history with normalized engine naming.',
  },
};
