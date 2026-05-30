export type AnyRecord = Record<string, unknown>;

export type AdminPermission =
  | 'users.read' | 'users.write'
  | 'coupons.read' | 'coupons.write'
  | 'billing.read' | 'billing.write'
  | 'ops.read' | 'ops.mutate'
  | 'guardian.read' | 'guardian.mutate'
  | 'analytics.read' | 'audit.read'
  | 'alerts.read' | 'alerts.write'
  | 'scheduler.read' | 'scheduler.write'
  | 'rbac.read' | 'rbac.write'
  | 'teams.read' | 'teams.write'
  | 'support.read' | 'support.reply' | 'support.ai.review' | 'support.ai.config';

export type AdminContext = {
  uid: string;
  userData: AnyRecord | null;
  actor: AnyRecord;
};

export const ALL_PERMISSIONS: AdminPermission[] = [
  'users.read', 'users.write',
  'coupons.read', 'coupons.write',
  'billing.read', 'billing.write',
  'ops.read', 'ops.mutate',
  'guardian.read', 'guardian.mutate',
  'analytics.read', 'audit.read',
  'alerts.read', 'alerts.write',
  'scheduler.read', 'scheduler.write',
  'rbac.read', 'rbac.write',
  'teams.read', 'teams.write',
  'support.read', 'support.reply', 'support.ai.review', 'support.ai.config',
];

export const ROLE_MATRIX: Record<string, AdminPermission[]> = {
  super_admin: [...ALL_PERMISSIONS],
  ops_admin: ['ops.read', 'ops.mutate', 'guardian.read', 'guardian.mutate', 'alerts.read', 'alerts.write', 'scheduler.read', 'scheduler.write', 'audit.read', 'analytics.read'],
  billing_admin: ['users.read', 'users.write', 'billing.read', 'billing.write', 'coupons.read', 'coupons.write', 'analytics.read', 'audit.read'],
  support_admin: ['support.read', 'support.reply', 'support.ai.review', 'support.ai.config', 'audit.read'],
  auditor: ['audit.read', 'analytics.read', 'users.read', 'coupons.read', 'billing.read', 'alerts.read', 'scheduler.read', 'teams.read', 'support.read'],
  viewer: ['users.read', 'coupons.read', 'billing.read', 'alerts.read', 'scheduler.read', 'teams.read', 'support.read', 'analytics.read', 'audit.read', 'ops.read', 'guardian.read'],
};

export const COLLECTIONS = Object.freeze({
  users: 'users',
  userProfiles: 'user_profiles',
  userIdIndex: 'user_id_index',
  entitlements: 'entitlements',
  usageDaily: 'usage_daily',
  walletTransactions: 'wallet_transactions',
  couponRedemptions: 'coupon_redemptions',
  coupons: 'coupons',
  adminSessionUnlock: 'admin_session_unlock',
  adminRbacAssignments: 'admin_rbac_assignments',
  adminAuditEvents: 'admin_audit_events',
  adminUsageResetState: 'admin_usage_reset_state',
  adminVcGrantRecords: 'admin_vc_grant_records',
  adminAlertPolicies: 'admin_alert_policies',
  adminAlertDestinations: 'admin_alert_destinations',
  adminAlertEvents: 'admin_alert_events',
  adminSchedulerTasks: 'admin_scheduler_tasks',
  adminSchedulerRuns: 'admin_scheduler_runs',
  adminAccountingRecords: 'admin_accounting_records',
  adminAccountingMonitorRuns: 'admin_accounting_monitor_runs',
  adminTeams: 'admin_teams',
  adminTeamMembers: 'admin_team_members',
  supportConversations: 'support_conversations',
  supportMessages: 'support_messages',
  adminSupportAiPolicy: 'admin_support_ai_policy',
  adminNotices: 'admin_notices',
  audioMetadataRecords: 'audio_metadata_records',
  opsGuardianApprovals: 'ops_guardian_approvals',
  opsGuardianActions: 'ops_guardian_actions',
  adminGeminiSlots: 'admin_gemini_slots',
  adminIncidents: 'admin_incidents',
  adminFeatureFlags: 'admin_feature_flags',
  adminAutomationRuns: 'admin_automation_runs',
  moderationReports: 'moderation_reports',
  withdrawals: 'withdrawals',
  adminFinanceCashAccounts: 'admin_finance_cash_accounts',
  adminFinanceBudgets: 'admin_finance_budgets',
  adminFinanceProviderSnapshots: 'admin_finance_provider_snapshots',
  adminFinanceProviderSyncRuns: 'admin_finance_provider_sync_runs',
  adminFinanceAdjustments: 'admin_finance_adjustments',
});

export const ADMIN_D1_TABLES = Object.freeze({
  auditEvents: 'admin_audit_events',
  rbacAssignments: 'admin_rbac_assignments',
  config: 'admin_config',
} as const);
