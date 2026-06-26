import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, BarChart3, Coins, FileText, HeartPulse, Key, Loader2, Megaphone, RefreshCw, Shield, SlidersHorizontal, Ticket, Users } from 'lucide-react';
import { useUser } from '../contexts/UserContext';
import { useConfirmDialog } from '@/ui/useConfirmDialog';
import { clearAdminUnlockToken, fetchAdminBroadcastNotices, type AdminNotice } from '../services/adminService';
import { useManagedTabs } from '@/shared/ui/tabs';
import { AdminPermissionProvider } from '@/features/admin/context/AdminPermissionContext';
import { ADMIN_MAIN_TAB_ORDER, DEFAULT_ADMIN_MAIN_TAB, type AdminMainTab } from '@/features/admin/model/tabs';
import { AdminOpsPage } from '@/features/admin/pages/AdminOpsPage';

const AdminDashboardPage = lazy(() => import('@/features/admin/pages/AdminDashboardPage').then(m => ({ default: m.AdminDashboardPage })));
const AdminUsersPage = lazy(() => import('@/features/admin/pages/AdminUsersPage').then(m => ({ default: m.AdminUsersPage })));
const AdminRuntimePage = lazy(() => import('@/features/admin/pages/AdminRuntimePage').then(m => ({ default: m.AdminRuntimePage })));
const AdminMoneyPage = lazy(() => import('@/features/admin/pages/AdminMoneyPage').then(m => ({ default: m.AdminMoneyPage })));
const AdminCouponsPage = lazy(() => import('@/features/admin/pages/AdminCouponsPage').then(m => ({ default: m.AdminCouponsPage })));
const AdminSafetyPage = lazy(() => import('@/features/admin/pages/AdminSafetyPage').then(m => ({ default: m.AdminSafetyPage })));
const AdminBillingPage = lazy(() => import('@/features/admin/pages/AdminBillingPage').then(m => ({ default: m.AdminBillingPage })));
const AdminGstPage = lazy(() => import('@/features/admin/pages/AdminGstPage').then(m => ({ default: m.AdminGstPage })));
const AdminSupportPage = lazy(() => import('@/features/admin/pages/AdminSupportPage').then(m => ({ default: m.AdminSupportPage })));
const AdminAuditPage = lazy(() => import('@/features/admin/pages/AdminAuditPage').then(m => ({ default: m.AdminAuditPage })));
const AdminSystemHealthPage = lazy(() => import('@/features/admin/pages/AdminSystemHealthPage').then(m => ({ default: m.AdminSystemHealthPage })));
const AdminFeatureFlagsPage = lazy(() => import('@/features/admin/pages/AdminFeatureFlagsPage').then(m => ({ default: m.AdminFeatureFlagsPage })));

type ToastKind = 'success' | 'error' | 'info';

interface AdminPanelProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: ToastKind) => void;
  onRefreshEntitlements: () => Promise<void>;
  initialOpsTab?: string;
}

const PageSkeleton: React.FC = () => (
  <div className="flex items-center justify-center py-8">
    <div className="inline-flex items-center gap-2 text-xs text-[color:var(--vf-text-muted)]">
      <RefreshCw size={14} className="animate-spin" />
      Loading...
    </div>
  </div>
);

export const AdminPanel: React.FC<AdminPanelProps> = ({
  adminApiBaseUrl,
  onToast,
  onRefreshEntitlements,
  initialOpsTab,
}) => {
  const { user } = useUser();
  const { confirm: confirmAction, ConfirmDialog } = useConfirmDialog();
  const [adminMainTab, setAdminMainTab] = useState<AdminMainTab>(DEFAULT_ADMIN_MAIN_TAB);
  const [quickNotices, setQuickNotices] = useState<AdminNotice[]>([]);
  const [isLoadingQuickNotices, setIsLoadingQuickNotices] = useState(false);

  useEffect(() => { if (!user?.uid) clearAdminUnlockToken(); }, [user?.uid]);

  useEffect(() => {
    if (!adminApiBaseUrl) return;
    setIsLoadingQuickNotices(true);
    fetchAdminBroadcastNotices(adminApiBaseUrl)
      .then((notices) => setQuickNotices(Array.isArray(notices) ? notices : []))
      .catch(() => {})
      .finally(() => setIsLoadingQuickNotices(false));
  }, [adminApiBaseUrl]);

  const activeNoticeCount = quickNotices.filter((n: any) => {
    const status = String((n as any).status || '').toLowerCase();
    const expiresAt = (n as any).expiresAt;
    if (status === 'deleted') return false;
    if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) return false;
    return true;
  }).length;

  const adminMainTabs = useManagedTabs({
    items: ADMIN_MAIN_TAB_ORDER.map((id) => ({ id })),
    activeId: adminMainTab,
    onChange: setAdminMainTab,
    label: 'Admin sections',
    idBase: 'admin-main-sections',
  });

  const handleOnToast = (message: string, kind: ToastKind = 'info') => { onToast(message, kind); };
  const showOpsSection = adminMainTab === 'runtime' || adminMainTab === 'safety' || adminMainTab === 'money' || adminMainTab === 'system-health';

  const TABS: Array<{ id: AdminMainTab; label: string; icon: React.ReactNode }> = [
    { id: 'today', label: 'Today', icon: <Shield size={11} /> },
    { id: 'users', label: 'Users', icon: <Users size={11} /> },
    { id: 'runtime', label: 'Runtime', icon: <Activity size={11} /> },
    { id: 'money', label: 'Money', icon: <Coins size={11} /> },
    { id: 'billing', label: 'Billing', icon: <BarChart3 size={11} /> },
    { id: 'coupons', label: 'Coupons', icon: <Ticket size={11} /> },
    { id: 'gst', label: 'GST', icon: <FileText size={11} /> },
    { id: 'support', label: 'Support', icon: <HeartPulse size={11} /> },
    { id: 'safety', label: 'Safety', icon: <Key size={11} /> },
    { id: 'audit-log', label: 'Audit', icon: <FileText size={11} /> },
    { id: 'system-health', label: 'Health', icon: <Activity size={11} /> },
    { id: 'feature-flags', label: 'Flags', icon: <SlidersHorizontal size={11} /> },
  ];

  return (
    <AdminPermissionProvider adminApiBaseUrl={adminApiBaseUrl} onToast={handleOnToast} user={user}>
      <div className="flex flex-col gap-0.5 overflow-hidden select-none">
        {/* Super compact header bar */}
        <div className="flex items-center justify-between shrink-0 border-b border-[color:var(--vf-border)]/20 px-0.5 py-0.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[color:var(--vf-text)]">Admin</span>
            <span className="text-[9px] text-[color:var(--vf-text-muted)]">Solo</span>
          </div>
          <div className="flex items-center gap-0.5">
            {activeNoticeCount > 0 && (
              <button onClick={() => setAdminMainTab('safety')} className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-semibold bg-amber-500/20 text-amber-500 border border-amber-500/30 hover:bg-amber-500/30 transition-colors">
                <Megaphone size={9} />
                {activeNoticeCount}
              </button>
            )}
            <button onClick={() => window.location.reload()} className="inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-semibold text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface-soft)] transition-colors">
              <RefreshCw size={9} className={isLoadingQuickNotices ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* Ultra compact tab bar */}
        <div {...adminMainTabs.listProps} className="vf-scrollbar-invisible shrink-0 overflow-x-auto">
          <div className="flex min-w-max gap-px">
            {TABS.map(({ id, label, icon }) => (
              <button
                key={id}
                {...adminMainTabs.getTabProps(id)}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold border-b-2 transition-all focus-visible:outline-none ${
                  adminMainTab === id
                    ? 'border-[color:var(--vf-accent-primary)] text-[color:var(--vf-accent-primary)] bg-[color:var(--vf-accent-primary-soft)]/30'
                    : 'border-transparent text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface-soft)]/50'
                }`}
              >
                {icon}
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Content area */}
        <section {...adminMainTabs.getPanelProps(adminMainTab)} className="flex-1 min-h-0 overflow-y-auto">
          <div className="h-full min-h-0 overflow-y-auto">
            <Suspense fallback={<PageSkeleton />}>
              {adminMainTab === 'today' && (
                <AdminDashboardPage
                  adminApiBaseUrl={adminApiBaseUrl}
                  onToast={handleOnToast}
                  onNavigateSafety={() => setAdminMainTab('safety')}
                  onNavigateRuntime={() => setAdminMainTab('runtime')}
                />
              )}
              {adminMainTab === 'users' && (
                <AdminUsersPage adminApiBaseUrl={adminApiBaseUrl} onToast={handleOnToast} onRefreshEntitlements={onRefreshEntitlements} />
              )}
              {adminMainTab === 'runtime' && (
                <div className="space-y-0.5">
                  <AdminRuntimePage adminApiBaseUrl={adminApiBaseUrl} onToast={handleOnToast} />
                </div>
              )}
              {adminMainTab === 'money' && (
                <AdminMoneyPage adminApiBaseUrl={adminApiBaseUrl} onToast={handleOnToast} onRefreshEntitlements={onRefreshEntitlements} onConfirmAction={confirmAction} />
              )}
              {adminMainTab === 'coupons' && (
                <AdminCouponsPage adminApiBaseUrl={adminApiBaseUrl} onToast={handleOnToast} />
              )}
              {adminMainTab === 'safety' && (
                <AdminSafetyPage
                  adminApiBaseUrl={adminApiBaseUrl}
                  onToast={handleOnToast}
                  withSaving={async (key, action, fallback) => { try { return await action(); } catch { onToast(fallback || 'Action failed.', 'error'); throw new Error(fallback); } }}
                  isSaving=""
                />
              )}
              {adminMainTab === 'billing' && (
                <AdminBillingPage adminApiBaseUrl={adminApiBaseUrl} onToast={handleOnToast} />
              )}
              {adminMainTab === 'gst' && (
                <AdminGstPage adminApiBaseUrl={adminApiBaseUrl} onToast={handleOnToast} />
              )}
              {adminMainTab === 'support' && (
                <AdminSupportPage adminApiBaseUrl={adminApiBaseUrl} onToast={handleOnToast} />
              )}
              {adminMainTab === 'audit-log' && (
                <AdminAuditPage adminApiBaseUrl={adminApiBaseUrl} onToast={handleOnToast} />
              )}
              {adminMainTab === 'system-health' && (
                <AdminSystemHealthPage adminApiBaseUrl={adminApiBaseUrl} onToast={handleOnToast} />
              )}
              {adminMainTab === 'feature-flags' && (
                <AdminFeatureFlagsPage adminApiBaseUrl={adminApiBaseUrl} onToast={handleOnToast} />
              )}
            </Suspense>
            {showOpsSection && (
              <AdminOpsPage adminApiBaseUrl={adminApiBaseUrl} onToast={handleOnToast} initialOpsTab={initialOpsTab} />
            )}
          </div>
        </section>

        {ADMIN_MAIN_TAB_ORDER.filter((tabId) => tabId !== adminMainTab).map((tabId) => (
          <section key={`hidden-${tabId}`} {...adminMainTabs.getPanelProps(tabId)} className="hidden" />
        ))}
      </div>
      {ConfirmDialog}
    </AdminPermissionProvider>
  );
};
