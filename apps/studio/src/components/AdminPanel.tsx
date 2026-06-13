import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, Coins, Key, Loader2, Megaphone, RefreshCw, Search, Shield, Ticket, Users } from 'lucide-react';
import { useUser } from '../contexts/UserContext';
import { useConfirmDialog } from '@/ui/useConfirmDialog';
import {
  clearAdminUnlockToken,
  fetchAdminBroadcastNotices,
  type AdminNotice,
} from '../services/adminService';
import { useManagedTabs } from '@/shared/ui/tabs';
import { AdminPermissionProvider } from '@/features/admin/context/AdminPermissionContext';
import {
  ADMIN_MAIN_TAB_ORDER,
  DEFAULT_ADMIN_MAIN_TAB,
  type AdminMainTab,
} from '@/features/admin/model/tabs';
import { AdminOpsPage } from '@/features/admin/pages/AdminOpsPage';
import { sanitizeUiText } from '@/shared/ui/terminology';

// Lazy-loaded page components — each loads only when its tab is visited
const AdminDashboardPage = lazy(() => import('@/features/admin/pages/AdminDashboardPage').then(m => ({ default: m.AdminDashboardPage })));
const AdminUsersPage = lazy(() => import('@/features/admin/pages/AdminUsersPage').then(m => ({ default: m.AdminUsersPage })));
const AdminRuntimePage = lazy(() => import('@/features/admin/pages/AdminRuntimePage').then(m => ({ default: m.AdminRuntimePage })));
const AdminMoneyPage = lazy(() => import('@/features/admin/pages/AdminMoneyPage').then(m => ({ default: m.AdminMoneyPage })));
const AdminCouponsPage = lazy(() => import('@/features/admin/pages/AdminCouponsPage').then(m => ({ default: m.AdminCouponsPage })));
const AdminSafetyPage = lazy(() => import('@/features/admin/pages/AdminSafetyPage').then(m => ({ default: m.AdminSafetyPage })));

type ToastKind = 'success' | 'error' | 'info';

interface AdminPanelProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: ToastKind) => void;
  onRefreshEntitlements: () => Promise<void>;
  initialOpsTab?: string;
}

const PageSkeleton: React.FC = () => (
  <div className="flex items-center justify-center p-12">
    <div className="inline-flex items-center gap-3 text-sm text-gray-400">
      <RefreshCw size={18} className="animate-spin" />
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

  useEffect(() => {
    if (!user?.uid) {
      clearAdminUnlockToken();
    }
  }, [user?.uid]);

  // Load broadcast notice count for quick-actions badge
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
    label: 'Admin control sections',
    idBase: 'admin-main-sections',
  });

  const handleOnToast = (message: string, kind: ToastKind = 'info') => {
    onToast(message, kind);
  };

  const showOpsSection = adminMainTab === 'runtime' || adminMainTab === 'safety' || adminMainTab === 'money';

  const quickActions = [
    {
      label: 'Broadcast Notice',
      icon: <Megaphone size={13} />,
      onClick: () => setAdminMainTab('safety'),
      badge: activeNoticeCount > 0 ? activeNoticeCount : undefined,
      badgeClass: 'bg-red-100 text-red-700',
    },
    {
      label: 'Refresh',
      icon: <RefreshCw size={13} />,
      onClick: () => window.location.reload(),
    },
  ];

  return (
    <AdminPermissionProvider
      adminApiBaseUrl={adminApiBaseUrl}
      onToast={handleOnToast}
      user={user}
    >
      <div className="flex h-[calc(100dvh-10.25rem)] min-h-[30rem] flex-col gap-3 overflow-hidden">
        <section className="shrink-0 rounded-2xl border border-indigo-100 bg-white p-3 shadow-sm">
          <div className="mb-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
              <Shield size={16} className="text-indigo-600" />
              Admin Control Plane
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-gray-400">Solo-operator console</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {quickActions.map((action) => (
              <button
                key={action.label}
                onClick={action.onClick}
                className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2 py-1 text-[11px] font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-800 transition-colors"
              >
                {action.icon}
                {action.label}
                {action.badge !== undefined && (
                  <span className={`ml-0.5 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none ${action.badgeClass}`}>
                    {action.badge}
                  </span>
                )}
                {action.label === 'Refresh' && isLoadingQuickNotices && (
                  <Loader2 size={11} className="animate-spin" />
                )}
              </button>
            ))}
          </div>
        </section>

        <div
          {...adminMainTabs.listProps}
          className="vf-scrollbar-invisible shrink-0 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1"
        >
          <div className="flex min-w-max gap-2">
            {([
              ['today', 'Today', <Shield size={11} key="today-icon" />],
              ['users', 'Users', <Users size={11} key="users-icon" />],
              ['runtime', 'Runtime', <Activity size={11} key="runtime-icon" />],
              ['money', 'Money', <Coins size={11} key="money-icon" />],
              ['coupons', 'Coupons', <Ticket size={11} key="coupons-icon" />],
              ['safety', 'Safety', <Key size={11} key="safety-icon" />],
            ] as Array<[AdminMainTab, string, React.ReactNode]>).map(([tabId, label, icon]) => (
              <button
                key={tabId}
                {...adminMainTabs.getTabProps(tabId)}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold border-b-2 transition-all focus-visible:outline-none ${
                  adminMainTab === tabId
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
                <AdminUsersPage
                  adminApiBaseUrl={adminApiBaseUrl}
                  onToast={handleOnToast}
                  onRefreshEntitlements={onRefreshEntitlements}
                />
              )}
              {adminMainTab === 'runtime' && (
                <div className="space-y-4">
                  <AdminRuntimePage
                    adminApiBaseUrl={adminApiBaseUrl}
                    onToast={handleOnToast}
                  />
                </div>
              )}
              {adminMainTab === 'money' && (
                <AdminMoneyPage
                  adminApiBaseUrl={adminApiBaseUrl}
                  onToast={handleOnToast}
                  onRefreshEntitlements={onRefreshEntitlements}
                  onConfirmAction={confirmAction}
                />
              )}
              {adminMainTab === 'coupons' && (
                <AdminCouponsPage
                  adminApiBaseUrl={adminApiBaseUrl}
                  onToast={handleOnToast}
                />
              )}
              {adminMainTab === 'safety' && (
                <AdminSafetyPage
                  adminApiBaseUrl={adminApiBaseUrl}
                  onToast={handleOnToast}
                  withSaving={async (key, action, fallback) => {
                    try { return await action(); }
                    catch { onToast(fallback || 'Action failed.', 'error'); throw new Error(fallback); }
                  }}
                  isSaving=""
                />
              )}
            </Suspense>

            {showOpsSection && (
              <AdminOpsPage
                adminApiBaseUrl={adminApiBaseUrl}
                onToast={handleOnToast}
                initialOpsTab={initialOpsTab}
              />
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
