/**
 * adminStore.ts
 *
 * Enhanced Zustand store for admin panel state — covers billing, GST,
 * support tickets, audit log, system health, and feature flags.
 */

import { create } from 'zustand';

export type AdminTab = 'overview' | 'users' | 'jobs' | 'flags' | 'audit' | 'billing' | 'gst' | 'support' | 'system-health';

export interface AdminMetrics {
  mau: number | null;
  queueDepth: number | null;
  p95Ms: number | null;
  mrrCents: number | null;
}

export interface AdminUserRow {
  uid: string;
  email: string;
  displayName: string | null;
  isPremium: boolean;
  tokensRemaining: number | null;
  createdAt: string;
}

export type LoadingStatus = 'idle' | 'loading' | 'loaded' | 'error';

/* ── Billing state ─────────────────────────────────── */

export interface SubscriptionRecord {
  id: string;
  uid: string;
  planKey: string;
  status: string;
  currentPeriodStart: number | null;
  currentPeriodEnd: number | null;
  totalCount: number;
  paidCount: number;
  failedCount: number;
  cancelAtPeriodEnd: number;
  createdAt: number;
}

export interface InvoiceRecord {
  id: string;
  uid: string;
  subscriptionId: string | null;
  orderId: string | null;
  paymentId: string | null;
  amount: number;
  currency: string;
  status: string;
  billingKind: string;
  planKey: string | null;
  receiptUrl: string | null;
  paidAt: number | null;
  createdAt: number;
}

export interface PaymentRecord {
  transactionId: string;
  uid: string;
  type: string;
  amount: number;
  currency: string;
  description: string | null;
  status: string;
  createdAt: number | null;
}

/* ── GST state ─────────────────────────────────────── */

export interface GstRecord {
  id: string;
  uid: string;
  invoiceNumber: string;
  amount: number;
  taxAmount: number;
  totalAmount: number;
  hsnSacCode: string;
  description: string;
  status: string;
  periodKey: string;
  createdAt: number | null;
}

export interface GstFilingSummary {
  periodKey: string;
  totalInvoices: number;
  totalTaxableValue: number;
  totalTaxAmount: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  filed: boolean;
  filedAt: string | null;
}

/* ── Support ticket state ──────────────────────────── */

export interface SupportTicketRecord {
  id: string;
  uid: string;
  subject: string;
  status: string;
  priority: string;
  lastMessageAt: string | null;
  createdAt: string | null;
}

/* ── System health state ───────────────────────────── */

export interface SystemHealthRecord {
  component: string;
  status: 'ok' | 'warn' | 'error' | 'unknown';
  latencyMs: number | null;
  lastChecked: string | null;
  message: string | null;
}

/* ── Full Admin State ──────────────────────────────── */

export interface AdminState {
  tab: AdminTab;
  metrics: AdminMetrics;
  metricsStatus: LoadingStatus;
  metricsError: string | null;
  users: AdminUserRow[];
  usersStatus: LoadingStatus;
  usersError: string | null;

  // Billing
  subscriptions: SubscriptionRecord[];
  subscriptionsStatus: LoadingStatus;
  subscriptionsError: string | null;
  invoices: InvoiceRecord[];
  invoicesStatus: LoadingStatus;
  invoicesError: string | null;
  payments: PaymentRecord[];
  paymentsStatus: LoadingStatus;
  paymentsError: string | null;

  // GST
  gstRecords: GstRecord[];
  gstRecordsStatus: LoadingStatus;
  gstRecordsError: string | null;
  gstFilingSummary: GstFilingSummary[];
  gstFilingStatus: LoadingStatus;
  gstFilingError: string | null;

  // Support
  supportTickets: SupportTicketRecord[];
  supportTicketsStatus: LoadingStatus;
  supportTicketsError: string | null;

  // System health
  systemHealth: SystemHealthRecord[];
  systemHealthStatus: LoadingStatus;
  systemHealthError: string | null;

  // Feature flags
  featureFlags: Array<{ key: string; enabled: boolean; description: string }>;
  featureFlagsStatus: LoadingStatus;
  featureFlagsError: string | null;
}

export interface AdminActions {
  setTab: (tab: AdminTab) => void;
  setMetrics: (patch: Partial<AdminMetrics>) => void;
  setMetricsStatus: (status: LoadingStatus, error?: string | null) => void;
  setUsers: (users: AdminUserRow[]) => void;
  setUsersStatus: (status: LoadingStatus, error?: string | null) => void;

  // Billing actions
  setSubscriptions: (items: SubscriptionRecord[]) => void;
  setSubscriptionsStatus: (status: LoadingStatus, error?: string | null) => void;
  setInvoices: (items: InvoiceRecord[]) => void;
  setInvoicesStatus: (status: LoadingStatus, error?: string | null) => void;
  setPayments: (items: PaymentRecord[]) => void;
  setPaymentsStatus: (status: LoadingStatus, error?: string | null) => void;

  // GST actions
  setGstRecords: (items: GstRecord[]) => void;
  setGstRecordsStatus: (status: LoadingStatus, error?: string | null) => void;
  setGstFilingSummary: (items: GstFilingSummary[]) => void;
  setGstFilingStatus: (status: LoadingStatus, error?: string | null) => void;

  // Support actions
  setSupportTickets: (items: SupportTicketRecord[]) => void;
  setSupportTicketsStatus: (status: LoadingStatus, error?: string | null) => void;

  // System health actions
  setSystemHealth: (items: SystemHealthRecord[]) => void;
  setSystemHealthStatus: (status: LoadingStatus, error?: string | null) => void;

  // Feature flags actions
  setFeatureFlags: (items: Array<{ key: string; enabled: boolean; description: string }>) => void;
  setFeatureFlagsStatus: (status: LoadingStatus, error?: string | null) => void;

  reset: () => void;
}

export type AdminStore = AdminState & AdminActions;

const INITIAL_STATE: AdminState = {
  tab: 'overview',
  metrics: { mau: null, queueDepth: null, p95Ms: null, mrrCents: null },
  metricsStatus: 'idle',
  metricsError: null,
  users: [],
  usersStatus: 'idle',
  usersError: null,

  subscriptions: [],
  subscriptionsStatus: 'idle',
  subscriptionsError: null,
  invoices: [],
  invoicesStatus: 'idle',
  invoicesError: null,
  payments: [],
  paymentsStatus: 'idle',
  paymentsError: null,

  gstRecords: [],
  gstRecordsStatus: 'idle',
  gstRecordsError: null,
  gstFilingSummary: [],
  gstFilingStatus: 'idle',
  gstFilingError: null,

  supportTickets: [],
  supportTicketsStatus: 'idle',
  supportTicketsError: null,

  systemHealth: [],
  systemHealthStatus: 'idle',
  systemHealthError: null,

  featureFlags: [],
  featureFlagsStatus: 'idle',
  featureFlagsError: null,
};

export const useAdminStore = create<AdminStore>((set) => ({
  ...INITIAL_STATE,

  setTab: (tab) => set({ tab }),

  setMetrics: (patch) =>
    set((state) => ({ metrics: { ...state.metrics, ...patch } })),

  setMetricsStatus: (status, error = null) =>
    set({ metricsStatus: status, metricsError: error }),

  setUsers: (users) => set({ users }),

  setUsersStatus: (status, error = null) =>
    set({ usersStatus: status, usersError: error }),

  // Billing
  setSubscriptions: (items) => set({ subscriptions: items }),
  setSubscriptionsStatus: (status, error = null) =>
    set({ subscriptionsStatus: status, subscriptionsError: error }),
  setInvoices: (items) => set({ invoices: items }),
  setInvoicesStatus: (status, error = null) =>
    set({ invoicesStatus: status, invoicesError: error }),
  setPayments: (items) => set({ payments: items }),
  setPaymentsStatus: (status, error = null) =>
    set({ paymentsStatus: status, paymentsError: error }),

  // GST
  setGstRecords: (items) => set({ gstRecords: items }),
  setGstRecordsStatus: (status, error = null) =>
    set({ gstRecordsStatus: status, gstRecordsError: error }),
  setGstFilingSummary: (items) => set({ gstFilingSummary: items }),
  setGstFilingStatus: (status, error = null) =>
    set({ gstFilingStatus: status, gstFilingError: error }),

  // Support
  setSupportTickets: (items) => set({ supportTickets: items }),
  setSupportTicketsStatus: (status, error = null) =>
    set({ supportTicketsStatus: status, supportTicketsError: error }),

  // System health
  setSystemHealth: (items) => set({ systemHealth: items }),
  setSystemHealthStatus: (status, error = null) =>
    set({ systemHealthStatus: status, systemHealthError: error }),

  // Feature flags
  setFeatureFlags: (items) => set({ featureFlags: items }),
  setFeatureFlagsStatus: (status, error = null) =>
    set({ featureFlagsStatus: status, featureFlagsError: error }),

  reset: () => set(INITIAL_STATE),
}));

/* ── Selectors ──────────────────────────────────────── */

export const selectMetricsReady = (state: AdminState): boolean =>
  state.metricsStatus === 'loaded';

export const selectUsersReady = (state: AdminState): boolean =>
  state.usersStatus === 'loaded';

export const selectSubscriptionsReady = (state: AdminState): boolean =>
  state.subscriptionsStatus === 'loaded';

export const selectInvoicesReady = (state: AdminState): boolean =>
  state.invoicesStatus === 'loaded';

export const selectPaymentsReady = (state: AdminState): boolean =>
  state.paymentsStatus === 'loaded';

export const selectGstReady = (state: AdminState): boolean =>
  state.gstRecordsStatus === 'loaded';

export const selectSupportTicketsReady = (state: AdminState): boolean =>
  state.supportTicketsStatus === 'loaded';

export const selectSystemHealthReady = (state: AdminState): boolean =>
  state.systemHealthStatus === 'loaded';

export const selectFeatureFlagsReady = (state: AdminState): boolean =>
  state.featureFlagsStatus === 'loaded';
