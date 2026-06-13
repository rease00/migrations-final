import React, { useState, useCallback } from 'react';
import { AdminDashboardPanel } from '../components/panels/AdminDashboardPanel';
import { fetchAdminDashboardSummary, fetchAdminSupportQueues } from '@/services/adminService';

interface AdminDashboardPageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  onNavigateSafety: () => void;
  onNavigateRuntime: () => void;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  adminApiBaseUrl,
  onToast,
  onNavigateSafety,
  onNavigateRuntime,
}) => {
  const [dashboardSummary, setDashboardSummary] = useState<any | null>(null);
  const [supportQueues, setSupportQueues] = useState<any[]>([]);
  const [isLoadingDashboardSummary, setIsLoadingDashboardSummary] = useState(false);
  const [isLoadingSupportQueues, setIsLoadingSupportQueues] = useState(false);

  // Stabilize mutable prop references to prevent infinite re-render loops
  const adminApiBaseUrlRef = React.useRef(adminApiBaseUrl);
  adminApiBaseUrlRef.current = adminApiBaseUrl;
  const onToastRef = React.useRef(onToast);
  onToastRef.current = onToast;

  const reloadDashboardSummarySafely = useCallback(async () => {
    setIsLoadingDashboardSummary(true);
    try {
      const data = await fetchAdminDashboardSummary(adminApiBaseUrlRef.current);
      setDashboardSummary(data);
    } catch {
      onToastRef.current('Failed to load dashboard statistics.', 'error');
    } finally {
      setIsLoadingDashboardSummary(false);
    }
  }, []);

  const reloadSupportQueuesSafely = useCallback(async () => {
    setIsLoadingSupportQueues(true);
    try {
      const items = await fetchAdminSupportQueues(adminApiBaseUrlRef.current);
      setSupportQueues(items);
    } catch {
      // Gracefully degrade — support queues API is non-critical
      setSupportQueues([]);
    } finally {
      setIsLoadingSupportQueues(false);
    }
  }, []);

  React.useEffect(() => {
    void reloadDashboardSummarySafely();
    void reloadSupportQueuesSafely();
  }, [reloadDashboardSummarySafely, reloadSupportQueuesSafely]);

  return (
    <AdminDashboardPanel
      adminApiBaseUrl={adminApiBaseUrl}
      onToast={onToast}
      dashboardSummary={dashboardSummary}
      supportQueues={supportQueues}
      isLoadingDashboardSummary={isLoadingDashboardSummary}
      isLoadingSupportQueues={isLoadingSupportQueues}
      onRefreshSupportQueues={() => { void reloadSupportQueuesSafely(); }}
      onOpenSafety={onNavigateSafety}
      onOpenRuntime={onNavigateRuntime}
    />
  );
};
