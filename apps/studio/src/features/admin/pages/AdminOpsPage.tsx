import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { useManagedTabs } from '@/shared/ui/tabs';
import { useAdminPermissions } from '../context/AdminPermissionContext';
import { getEngineDisplayName } from '@/services/engineDisplay';
import {
  asNumber,
  formatDate,
  toPercentLabel,
  renderBooleanLabel,
  getAudioMetadataProvenanceEntries,
} from '@/components/adminPanelHelpers';
import { sanitizeUiText } from '@/shared/ui/terminology';
import {
  fetchAdminIntegrationsUsage,
  fetchOpsGuardianStatus,
  fetchOpsGuardianApprovals,
  fetchAdminTtsGatewayStatus,
  fetchAdminTtsQueueMetrics,
  fetchAdminVoiceCloneProvider,
  fetchAlertPolicies,
  fetchAlertDestinations,
  fetchAlertEvents,
  createAlertPolicy,
  createAlertDestination,
  patchAlertPolicy,
  patchAlertDestination,
  ackAlertEvent,
  resolveAlertEvent,
  fetchSchedulerTasks,
  fetchSchedulerRuns,
  createSchedulerTask,
  patchSchedulerTask,
  runSchedulerTask,
  fetchAdminAuditEvents,
  verifyAdminAuditChain,
  fetchAdminAudioMetadata,
  fetchAdminAudioMetadataById,
  exportAdminAudioMetadataCsv,
  fetchCouponAnalyticsSummary,
  fetchCouponAnalyticsTimeseries,
  fetchCouponAnalyticsImpact,
  fetchAdminAccountingSummary,
  fetchAdminAccountingTimeseries,
  fetchAdminAccountingRecords,
  fetchAdminAccountingMonitorRuns,
  runAdminAccountingMonitor,
  fetchDailyUsageResetStatus,
  resetDailyUsageAll,
  runOpsGuardianAction,
} from '@/services/adminService';
import type { OpsTab } from '@/features/admin/model/loadPlan';

interface AdminOpsPageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  initialOpsTab?: string;
}

type OpsTabLocal = 'usage' | 'tokens' | 'guardian' | 'alerts' | 'scheduler' | 'audit' | 'analytics' | 'accounting';

const csvEscape = (value: unknown): string => {
  const text = String(value ?? '');
  if (!text.includes(',') && !text.includes('"') && !text.includes('\n')) return text;
  return `"${text.split('"').join('""')}"`;
};

export const AdminOpsPage: React.FC<AdminOpsPageProps> = ({
  adminApiBaseUrl,
  onToast,
  initialOpsTab,
}) => {
  const perms = useAdminPermissions();

  // Ops tab state
  const opsTabIds: OpsTabLocal[] = ['usage', 'tokens', 'guardian', 'alerts', 'scheduler', 'audit', 'analytics', 'accounting'];
  const [opsTab, setOpsTab] = useState<OpsTabLocal>((initialOpsTab as OpsTabLocal) || 'usage');
  const opsTabLabels: Record<OpsTabLocal, string> = {
    usage: 'Usage', tokens: 'Tokens', guardian: 'Guardian', alerts: 'Alerts',
    scheduler: 'Scheduled Tasks', audit: 'Audit Ledger', analytics: 'Coupon Analytics', accounting: 'Accounting',
  };
  const opsTabs = useManagedTabs({
    items: opsTabIds.map((id) => ({ id })),
    activeId: opsTab,
    onChange: setOpsTab,
    label: 'Admin ops sections',
    idBase: 'admin-ops-sections',
  });

  // Usage/tokens state
  const [opsUsage, setOpsUsage] = useState<Record<string, unknown> | null>(null);
  const [opsGuardian, setOpsGuardian] = useState<any | null>(null);
  const [opsApprovals, setOpsApprovals] = useState<any | null>(null);
  const [opsGateway, setOpsGateway] = useState<Record<string, unknown> | null>(null);
  const [opsQueue, setOpsQueue] = useState<Record<string, unknown> | null>(null);
  const [voiceCloneProvider, setVoiceCloneProvider] = useState<any | null>(null);
  const [isLoadingOps, setIsLoadingOps] = useState(false);

  // Daily reset (for usage tab)
  const [lastRun, setLastRun] = useState<any | null>(null);
  const [lastDailyDryRun, setLastDailyDryRun] = useState<any | null>(null);
  const [isDryRunningDailyReset, setIsDryRunningDailyReset] = useState(false);
  const [isExecutingDailyReset, setIsExecutingDailyReset] = useState(false);

  // Alerts state
  const [alertPolicies, setAlertPolicies] = useState<any[]>([]);
  const [alertDestinations, setAlertDestinations] = useState<any[]>([]);
  const [alertEvents, setAlertEvents] = useState<any[]>([]);
  const [isLoadingAlerts, setIsLoadingAlerts] = useState(false);
  const [newAlertName, setNewAlertName] = useState('');
  const [newAlertMetricKey, setNewAlertMetricKey] = useState('queue_depth');
  const [newAlertOperator, setNewAlertOperator] = useState('gte');
  const [newAlertThreshold, setNewAlertThreshold] = useState('100');
  const [newAlertWindowSec, setNewAlertWindowSec] = useState('60');
  const [newAlertCooldownSec, setNewAlertCooldownSec] = useState('300');
  const [newAlertSeverity, setNewAlertSeverity] = useState('warning');
  const [newAlertUseWebhook, setNewAlertUseWebhook] = useState(false);
  const [newDestinationName, setNewDestinationName] = useState('');
  const [newDestinationUrl, setNewDestinationUrl] = useState('');
  const [newDestinationSecretRef, setNewDestinationSecretRef] = useState('');

  // Scheduler state
  const [schedulerTasks, setSchedulerTasks] = useState<any[]>([]);
  const [schedulerRuns, setSchedulerRuns] = useState<any[]>([]);
  const [isLoadingScheduler, setIsLoadingScheduler] = useState(false);
  const [newTaskType, setNewTaskType] = useState('usage_reset_daily');
  const [newTaskCron, setNewTaskCron] = useState('0 2 * * *');
  const [newTaskTimezone, setNewTaskTimezone] = useState('Asia/Kolkata');
  const [newTaskDryRun, setNewTaskDryRun] = useState(true);
  const [newTaskEnabled, setNewTaskEnabled] = useState(true);
  const [newTaskConcurrencyPolicy, setNewTaskConcurrencyPolicy] = useState<'forbid' | 'replace' | 'allow'>('forbid');

  // Audit state
  const [auditEvents, setAuditEvents] = useState<any[]>([]);
  const [auditVerify, setAuditVerify] = useState<any | null>(null);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);
  const [auditActorUid, setAuditActorUid] = useState('');
  const [auditAction, setAuditAction] = useState('');
  const [auditResourceType, setAuditResourceType] = useState('');

  // Audio metadata state
  const [audioMetadataRecords, setAudioMetadataRecords] = useState<any[]>([]);
  const [selectedAudioMetadataRecord, setSelectedAudioMetadataRecord] = useState<any | null>(null);
  const [isLoadingAudioMetadata, setIsLoadingAudioMetadata] = useState(false);
  const [isExportingAudioMetadata, setIsExportingAudioMetadata] = useState(false);
  const [audioMetadataUid, setAudioMetadataUid] = useState('');
  const [audioMetadataUserId, setAudioMetadataUserId] = useState('');
  const [audioMetadataIdentityValue, setAudioMetadataIdentityValue] = useState('');
  const [audioMetadataPaymentRef, setAudioMetadataPaymentRef] = useState('');
  const [audioMetadataStatus, setAudioMetadataStatus] = useState('');
  const [audioMetadataEngine, setAudioMetadataEngine] = useState('');
  const [audioMetadataOutputSha256, setAudioMetadataOutputSha256] = useState('');
  const [audioMetadataWatermarkId, setAudioMetadataWatermarkId] = useState('');
  const [audioMetadataC2paStatus, setAudioMetadataC2paStatus] = useState('');
  const [audioMetadataFrom, setAudioMetadataFrom] = useState('');
  const [audioMetadataTo, setAudioMetadataTo] = useState('');

  // Analytics state
  const now = new Date();
  const [analyticsFrom, setAnalyticsFrom] = useState(`${now.getFullYear()}-${String(now.getMonth()).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`);
  const [analyticsTo, setAnalyticsTo] = useState(analyticsFrom);
  const [analyticsPlan, setAnalyticsPlan] = useState('');
  const [analyticsCouponKind, setAnalyticsCouponKind] = useState('');
  const [analyticsImpactCode, setAnalyticsImpactCode] = useState('');
  const [analyticsSummary, setAnalyticsSummary] = useState<any | null>(null);
  const [analyticsSeries, setAnalyticsSeries] = useState<any[]>([]);
  const [analyticsImpact, setAnalyticsImpact] = useState<any | null>(null);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);

  // Accounting state
  const [accountingFrom, setAccountingFrom] = useState(analyticsFrom);
  const [accountingTo, setAccountingTo] = useState(analyticsTo);
  const [accountingGroupBy, setAccountingGroupBy] = useState<'day' | 'month' | 'year'>('day');
  const [accountingIncludeUnpaidAccrual, setAccountingIncludeUnpaidAccrual] = useState(true);
  const [accountingSummary, setAccountingSummary] = useState<any | null>(null);
  const [accountingSeries, setAccountingSeries] = useState<any[]>([]);
  const [accountingRecords, setAccountingRecords] = useState<any[]>([]);
  const [accountingWarnings, setAccountingWarnings] = useState<string[]>([]);
  const [accountingSourceStatus, setAccountingSourceStatus] = useState<Record<string, unknown>>({});
  const [accountingMonitorRuns, setAccountingMonitorRuns] = useState<any[]>([]);
  const [isLoadingAccounting, setIsLoadingAccounting] = useState(false);
  const [isExportingAccounting, setIsExportingAccounting] = useState(false);
  const [isRunningAccountingMonitor, setIsRunningAccountingMonitor] = useState(false);

  // Compound state
  const [isSaving, setIsSaving] = useState('');

  const withSavingLocal = async <T,>(key: string, action: () => Promise<T>, fallback = 'Admin action failed.'): Promise<T> => {
    setIsSaving(key);
    try { return await action(); }
    catch (error: unknown) { onToast(String(error || fallback), 'error'); throw error; }
    finally { setIsSaving(''); }
  };

  // Helper to set initial date
  useEffect(() => {
    const d = new Date();
    const d29 = new Date(d.getTime() - 29 * 24 * 60 * 60 * 1000);
    const fmt = (date: Date) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
    setAnalyticsFrom(fmt(d29));
    setAnalyticsTo(fmt(d));
    setAccountingFrom(fmt(d29));
    setAccountingTo(fmt(d));
  }, []);

  // Data fetching functions
  const reloadOpsSafely = useCallback(async () => {
    setIsLoadingOps(true);
    try {
      const [usage, guardian, approvals, gateway, queue, provider, resetStatus] = await Promise.allSettled([
        fetchAdminIntegrationsUsage(adminApiBaseUrl),
        fetchOpsGuardianStatus(adminApiBaseUrl),
        fetchOpsGuardianApprovals(adminApiBaseUrl),
        fetchAdminTtsGatewayStatus(adminApiBaseUrl),
        fetchAdminTtsQueueMetrics(adminApiBaseUrl),
        fetchAdminVoiceCloneProvider(adminApiBaseUrl),
        fetchDailyUsageResetStatus(adminApiBaseUrl),
      ]);
      if (usage.status === 'fulfilled') setOpsUsage(usage.value as any);
      if (guardian.status === 'fulfilled') setOpsGuardian(guardian.value);
      if (approvals.status === 'fulfilled') setOpsApprovals(approvals.value);
      if (gateway.status === 'fulfilled') setOpsGateway(gateway.value as any);
      if (queue.status === 'fulfilled') setOpsQueue(queue.value as any);
      if (provider.status === 'fulfilled') setVoiceCloneProvider(provider.value);
      if (resetStatus.status === 'fulfilled') {
        setLastRun(resetStatus.value?.lastRun || null);
      }
    } catch { onToast('Failed to load ops telemetry.', 'error'); }
    finally { setIsLoadingOps(false); }
  }, [adminApiBaseUrl, onToast]);

  const reloadAlertsSafely = useCallback(async () => {
    setIsLoadingAlerts(true);
    try {
      const [policies, destinations, events] = await Promise.all([
        fetchAlertPolicies(adminApiBaseUrl),
        fetchAlertDestinations(adminApiBaseUrl),
        fetchAlertEvents(adminApiBaseUrl),
      ]);
      setAlertPolicies(policies); setAlertDestinations(destinations); setAlertEvents(events);
    } catch { onToast('Failed to load alerts.', 'error'); }
    finally { setIsLoadingAlerts(false); }
  }, [adminApiBaseUrl, onToast]);

  const reloadSchedulerSafely = useCallback(async () => {
    setIsLoadingScheduler(true);
    try {
      const [tasks, runs] = await Promise.all([fetchSchedulerTasks(adminApiBaseUrl), fetchSchedulerRuns(adminApiBaseUrl)]);
      setSchedulerTasks(tasks); setSchedulerRuns(runs);
    } catch { onToast('Failed to load scheduler.', 'error'); }
    finally { setIsLoadingScheduler(false); }
  }, [adminApiBaseUrl, onToast]);

  const reloadAuditSafely = useCallback(async () => {
    setIsLoadingAudit(true);
    try {
      const options: any = { limit: 200 };
      if (auditActorUid.trim()) options.actorUid = auditActorUid.trim();
      if (auditAction.trim()) options.action = auditAction.trim();
      if (auditResourceType.trim()) options.resourceType = auditResourceType.trim();
      const payload = await fetchAdminAuditEvents(adminApiBaseUrl, options);
      setAuditEvents(payload || []);
    } catch { onToast('Failed to load audit events.', 'error'); }
    finally { setIsLoadingAudit(false); }
  }, [adminApiBaseUrl, onToast, auditActorUid, auditAction, auditResourceType]);

  const reloadAudioMetadataSafely = useCallback(async () => {
    setIsLoadingAudioMetadata(true);
    try {
      const options: any = { limit: 200 };
      if (audioMetadataUid.trim()) options.uid = audioMetadataUid.trim();
      if (audioMetadataUserId.trim()) options.userId = audioMetadataUserId.trim();
      if (audioMetadataIdentityValue.trim()) options.identityValue = audioMetadataIdentityValue.trim();
      if (audioMetadataPaymentRef.trim()) options.paymentRef = audioMetadataPaymentRef.trim();
      if (audioMetadataStatus.trim()) options.status = audioMetadataStatus.trim();
      if (audioMetadataEngine.trim()) options.engine = audioMetadataEngine.trim();
      if (audioMetadataOutputSha256.trim()) options.outputSha256 = audioMetadataOutputSha256.trim();
      if (audioMetadataWatermarkId.trim()) options.watermarkId = audioMetadataWatermarkId.trim();
      if (audioMetadataC2paStatus.trim()) options.c2paStatus = audioMetadataC2paStatus.trim();
      if (audioMetadataFrom.trim()) options.from = audioMetadataFrom.trim();
      if (audioMetadataTo.trim()) options.to = audioMetadataTo.trim();
      const payload = await fetchAdminAudioMetadata(adminApiBaseUrl, options);
      setAudioMetadataRecords(payload || []);
    } catch { onToast('Failed to load audio metadata records.', 'error'); }
    finally { setIsLoadingAudioMetadata(false); }
  }, [adminApiBaseUrl, onToast, audioMetadataUid, audioMetadataUserId, audioMetadataIdentityValue, audioMetadataPaymentRef, audioMetadataStatus, audioMetadataEngine, audioMetadataOutputSha256, audioMetadataWatermarkId, audioMetadataC2paStatus, audioMetadataFrom, audioMetadataTo]);

  const handleLoadAudioMetadataRecord = async (auditId: string) => {
    if (!auditId.trim()) return;
    try { setSelectedAudioMetadataRecord(await fetchAdminAudioMetadataById(auditId.trim(), adminApiBaseUrl)); }
    catch { onToast('Failed to load audio metadata detail.', 'error'); }
  };

  const handleExportAudioMetadataCsv = async () => {
    setIsExportingAudioMetadata(true);
    try {
      const blob = await exportAdminAudioMetadataCsv(adminApiBaseUrl, {
        ...(audioMetadataUid.trim() ? { uid: audioMetadataUid.trim() } : {}),
        ...(audioMetadataFrom.trim() ? { from: audioMetadataFrom.trim() } : {}),
        ...(audioMetadataTo.trim() ? { to: audioMetadataTo.trim() } : {}),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `audio-metadata-${Date.now()}.csv`; a.click();
      URL.revokeObjectURL(url);
    } catch { onToast('Failed to export CSV.', 'error'); }
    finally { setIsExportingAudioMetadata(false); }
  };

  const reloadAnalyticsSafely = useCallback(async () => {
    setIsLoadingAnalytics(true);
    try {
      const filters: any = { from: analyticsFrom, to: analyticsTo };
      if (analyticsPlan) filters.plan = analyticsPlan;
      if (analyticsCouponKind) filters.couponKind = analyticsCouponKind;
      const [summary, series] = await Promise.all([
        fetchCouponAnalyticsSummary(adminApiBaseUrl, filters),
        fetchCouponAnalyticsTimeseries(adminApiBaseUrl, { ...filters, groupBy: 'day' }),
      ]);
      setAnalyticsSummary(summary.summary);
      setAnalyticsSeries(series.series || []);
    } catch { onToast('Failed to load coupon analytics.', 'error'); }
    finally { setIsLoadingAnalytics(false); }
  }, [adminApiBaseUrl, analyticsFrom, analyticsTo, analyticsPlan, analyticsCouponKind, onToast]);

  const reloadAccountingSafely = useCallback(async () => {
    setIsLoadingAccounting(true);
    try {
      const opts = { from: accountingFrom, to: accountingTo, includeUnpaidAccrual: accountingIncludeUnpaidAccrual };
      const [s, series, records, monitors] = await Promise.all([
        fetchAdminAccountingSummary(adminApiBaseUrl, opts),
        fetchAdminAccountingTimeseries(adminApiBaseUrl, { ...opts, groupBy: accountingGroupBy }),
        fetchAdminAccountingRecords(adminApiBaseUrl, { ...opts, limit: 250 }),
        fetchAdminAccountingMonitorRuns(adminApiBaseUrl, 25),
      ]);
      setAccountingSummary(s?.summary || null);
      setAccountingSeries(Array.isArray(series?.series) ? series.series : []);
      setAccountingRecords(Array.isArray(records?.items) ? records.items : []);
      setAccountingMonitorRuns(Array.isArray(monitors?.items) ? monitors.items : []);
      const warnings = [
        ...(Array.isArray(s?.warnings) ? s.warnings : []),
        ...(Array.isArray(series?.warnings) ? series.warnings : []),
        ...(Array.isArray(records?.warnings) ? records.warnings : []),
      ].map((w: any) => String(w || '').trim()).filter(Boolean);
      setAccountingWarnings(Array.from(new Set(warnings)));
      setAccountingSourceStatus({ ...(s?.sourceStatus || {}), ...(series?.sourceStatus || {}), ...(records?.sourceStatus || {}) });
    } catch { onToast('Failed to load accounting data.', 'error'); }
    finally { setIsLoadingAccounting(false); }
  }, [adminApiBaseUrl, accountingFrom, accountingTo, accountingGroupBy, accountingIncludeUnpaidAccrual, onToast]);

  const handleDryRunDailyReset = async () => {
    setIsDryRunningDailyReset(true);
    try {
      const summary = await resetDailyUsageAll(adminApiBaseUrl, true);
      setLastDailyDryRun(summary);
      onToast(`Dry run: ${Number((summary as any)?.docsCleared || 0).toLocaleString()} docs.`, 'info');
    } catch { onToast('Daily reset dry run failed.', 'error'); }
    finally { setIsDryRunningDailyReset(false); }
  };

  const handleExecuteDailyReset = async () => {
    setIsExecutingDailyReset(true);
    try {
      const summary = await resetDailyUsageAll(adminApiBaseUrl, false);
      const rs = await fetchDailyUsageResetStatus(adminApiBaseUrl);
      setLastRun(rs?.lastRun || null);
      onToast(`Daily reset complete: ${Number((summary as any)?.docsCleared || 0).toLocaleString()} docs.`, 'success');
    } catch { onToast('Daily usage reset failed.', 'error'); }
    finally { setIsExecutingDailyReset(false); }
  };

  const handleExportAuditCsv = () => {
    if (!auditEvents.length) { onToast('No audit rows to export.', 'info'); return; }
    const headers = ['sequence', 'eventId', 'ts', 'actorUid', 'actorRole', 'action', 'resourceType', 'resourceId'];
    const rows = auditEvents.map((item) => [item.sequence, item.eventId, item.ts, item.actorUid, item.actorRole || '', item.action, item.resourceType, item.resourceId]);
    const lines = [headers.join(','), ...rows.map((row) => row.map(csvEscape).join(','))];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `admin-audit-${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(URL.createObjectURL(blob));
  };

  const handleExportAccountingCsv = async () => {
    if (!perms.canBillingRead) { onToast('Missing billing.read permission.', 'info'); return; }
    setIsExportingAccounting(true);
    try {
      const payload = await fetchAdminAccountingRecords(adminApiBaseUrl, { from: accountingFrom, to: accountingTo, limit: 2000, includeUnpaidAccrual: accountingIncludeUnpaidAccrual });
      const items = Array.isArray(payload?.items) ? payload.items : accountingRecords;
      if (!items.length) { onToast('No accounting rows to export.', 'info'); return; }
      const headerRow = ['timestamp', 'day', 'type', 'status', 'amountInr', 'paidInr', 'unpaidInr', 'taxInr', 'currency', 'amountOriginal', 'source', 'id', 'metadata'];
      const dataRows = items.map((r: any) => [r.timestamp, r.day, r.type, r.status, asNumber(r.amountInr), asNumber(r.paidInr), asNumber(r.unpaidInr), asNumber(r.taxInr), r.currency || '', asNumber(r.amountOriginal), r.source || '', r.id, r.metadata ? JSON.stringify(r.metadata) : '']);
      const lines = [['from', accountingFrom], ['to', accountingTo], ['group_by', accountingGroupBy], ['generated_at_utc', new Date().toISOString()], [], headerRow, ...dataRows].map((row) => row.map(csvEscape).join(','));
      const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `admin-accounting-${accountingFrom}-${accountingTo}-${Date.now()}.csv`; a.click();
    } catch { onToast('Failed to export accounting CSV.', 'error'); }
    finally { setIsExportingAccounting(false); }
  };

  const handleRunAccountingMonitor = async (dryRun: boolean) => {
    if (!perms.canBillingWrite) { onToast('Missing billing.write permission.', 'info'); return; }
    setIsRunningAccountingMonitor(true);
    try {
      const payload = await runAdminAccountingMonitor(adminApiBaseUrl, { dryRun });
      onToast(dryRun ? `Dry-run completed (${Number((payload as any)?.anomalyCount || 0)} anomalies).` : `Monitor queued (${Number((payload as any)?.anomalyCount || 0)} anomalies).`, 'success');
      await reloadAccountingSafely();
    } catch { onToast('Failed to run accounting monitor.', 'error'); }
    finally { setIsRunningAccountingMonitor(false); }
  };

  const voiceCloneProviderActive = String(voiceCloneProvider?.provider || voiceCloneProvider?.activeProvider || 'modal').trim() || 'modal';
  const voiceCloneProviderDefault = String(voiceCloneProvider?.defaultProvider || 'modal').trim() || 'modal';
  const voiceCloneProviderInfo = voiceCloneProvider?.providerStatus || null;
  const voiceCloneProviderReady = Boolean(voiceCloneProvider?.ready ?? voiceCloneProviderInfo?.ready);

  const audioMetadataEngineOptions = useMemo(() => (['VECTOR', 'PRIME', 'PRIME_V2'] as const).map((engine) => ({ value: engine, label: getEngineDisplayName(engine) })), []);

  const selectedAudioMetadataProvenanceEntries = useMemo(() => getAudioMetadataProvenanceEntries(selectedAudioMetadataRecord), [selectedAudioMetadataRecord]);

  const selectedAudioMetadataIntegritySummary = useMemo(() => {
    if (!selectedAudioMetadataRecord) return [];
    return [
      { label: 'Output SHA-256', value: selectedAudioMetadataRecord.outputSha256 || '-' },
      { label: 'Audible label applied', value: renderBooleanLabel(selectedAudioMetadataRecord.audibleLabelApplied) || '-' },
      { label: 'Watermark ID', value: selectedAudioMetadataRecord.watermarkId || '-' },
      { label: 'C2PA status', value: selectedAudioMetadataRecord.c2paStatus || '-' },
      { label: 'Provenance version', value: selectedAudioMetadataRecord.provenanceVersion || '-' },
    ];
  }, [selectedAudioMetadataRecord]);

  return (
    <section className="rounded-lg border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-2 shadow-[var(--vf-shadow-soft)]">
      <div className="mb-1 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 text-xs font-bold text-[color:var(--vf-text)]"><Activity size={11} className="text-[color:var(--vf-accent-primary)]" />Ops</div>
        <button onClick={() => { void reloadOpsSafely(); void reloadAlertsSafely(); void reloadSchedulerSafely(); void reloadAuditSafely(); void reloadAudioMetadataSafely(); void reloadAnalyticsSafely(); void reloadAccountingSafely(); }} className="inline-flex items-center gap-0.5 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[color:var(--vf-text)] transition-all hover:bg-[color:var(--vf-surface-soft)] active:scale-[0.97]"><RefreshCw size={9} />Refresh</button>
      </div>
      <div className="mb-1 flex flex-wrap gap-0.5" {...opsTabs.listProps}>
        {opsTabIds.map((tabId) => (
          <button key={tabId} {...opsTabs.getTabProps(tabId)} className={`rounded px-1.5 py-0.5 text-[10px] font-semibold focus-visible:outline-none ${opsTab === tabId ? 'border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)]' : 'border-transparent text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)]'}`}>{opsTabLabels[tabId]}</button>
        ))}
      </div>

      <div {...opsTabs.getPanelProps(opsTab)}>
        {(opsTab === 'usage' || opsTab === 'tokens') && (!perms.canOpsRead ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">Missing `ops.read` permission.</div> : (
          <div className="space-y-3 text-xs">
            {isLoadingOps ? <div className="text-gray-500">Loading ops telemetry...</div> : (
              <>
                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="font-semibold text-gray-800">Voice cloning runtime</div>
                    <span className={`rounded-full px-2 py-1 text-xs font-semibold ${voiceCloneProviderReady ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{voiceCloneProviderReady ? 'Ready' : 'Not ready'}</span>
                  </div>
                  <div className="grid gap-2 md:grid-cols-5">
                    <div>Provider: <strong>{voiceCloneProviderActive}</strong></div>
                    <div>Default: <strong>{voiceCloneProviderDefault}</strong></div>
                    <div>Device: <strong>{String(voiceCloneProviderInfo?.device || voiceCloneProvider?.device || 'n/a')}</strong></div>
                    <div>GPU concurrency: <strong>{String(voiceCloneProvider?.runtimeGpuConcurrency || 0)} / {String(voiceCloneProvider?.expectedGpuConcurrency || 2)}</strong></div>
                    <div>Detail: <strong>{String(voiceCloneProviderInfo?.detail || voiceCloneProvider?.detail || 'n/a')}</strong></div>
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Requests</div><div className="text-lg font-bold text-gray-900">{asNumber((opsUsage?.windows as any)?.total?.requests).toLocaleString()}</div></div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Queue depth</div><div className="text-lg font-bold text-gray-900">{asNumber((opsQueue as any)?.queue?.depth).toLocaleString()}</div></div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Pending approvals</div><div className="text-lg font-bold text-gray-900">{asNumber(opsApprovals?.count || opsGuardian?.pendingApprovalCount).toLocaleString()}</div></div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="mb-1 font-semibold text-gray-800">Daily reset</div><div>Last run: <strong>{lastRun?.ranAt ? formatDate(lastRun.ranAt) : 'Never'}</strong></div><div>Dry run users: <strong>{asNumber(lastDailyDryRun?.usersAffected).toLocaleString()}</strong></div>{perms.canOpsMutate && <div className="mt-2 flex gap-2"><button onClick={() => { void handleDryRunDailyReset(); }} className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700">{isDryRunningDailyReset ? 'Running...' : 'Dry Run'}</button><button onClick={() => { void handleExecuteDailyReset(); }} className="rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700">{isExecutingDailyReset ? 'Running...' : 'Reset Daily'}</button></div>}</div>
              </>
            )}
          </div>
        ))}
        {opsTab === 'guardian' && (!perms.canGuardianRead ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">Missing `guardian.read` permission.</div> : (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="mb-1 font-semibold text-gray-800">Guardian status</div><div>Pending approvals: <strong>{asNumber(opsGuardian?.pendingApprovalCount)}</strong></div><div>Issues: <strong>{Array.isArray(opsGuardian?.issues) ? opsGuardian.issues.length : 0}</strong></div></div>
            {perms.canGuardianMutate && <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="mb-1 font-semibold text-gray-800">Guarded actions</div><div className="flex flex-wrap gap-2"><button onClick={() => { void withSavingLocal('ops_refresh_pool', async () => { await runOpsGuardianAction(adminApiBaseUrl, 'refresh_gemini_pool', undefined); await reloadOpsSafely(); onToast('Action submitted.', 'success'); }); }} className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700">Refresh Primary AI Pool</button><button onClick={() => { void withSavingLocal('ops_soft_shedding', async () => { await runOpsGuardianAction(adminApiBaseUrl, 'enable_soft_shedding', undefined); await reloadOpsSafely(); onToast('Action submitted.', 'success'); }); }} className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700">Enable Soft Shedding</button></div></div>}
          </div>
        ))}
        {opsTab === 'alerts' && (!perms.canAlertsRead ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">Missing `alerts.read` permission.</div> : (
          <div className="space-y-2 text-xs">
            {perms.canAlertsWrite && <div className="grid gap-2 md:grid-cols-2"><div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="mb-1 font-semibold text-gray-800">Create policy</div><div className="grid gap-2"><input value={newAlertName} onChange={(e) => setNewAlertName(e.target.value)} placeholder="name" className="h-8 rounded border border-gray-200 px-2 text-xs" /><input value={newAlertMetricKey} onChange={(e) => setNewAlertMetricKey(e.target.value)} placeholder="metricKey" className="h-8 rounded border border-gray-200 px-2 text-xs" /><button onClick={() => { void withSavingLocal('alert_create', async () => { await createAlertPolicy({ name: newAlertName || `policy-${Date.now()}`, metricKey: newAlertMetricKey, operator: newAlertOperator, threshold: asNumber(newAlertThreshold), windowSec: Math.max(10, asNumber(newAlertWindowSec)), cooldownSec: Math.max(10, asNumber(newAlertCooldownSec)), severity: newAlertSeverity || 'warning', enabled: true, channels: newAlertUseWebhook ? ['in_app', 'webhook'] : ['in_app'] }, adminApiBaseUrl); await reloadAlertsSafely(); }); }} className="h-8 rounded border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-700">Create</button></div></div><div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="mb-1 font-semibold text-gray-800">Create destination</div><div className="grid gap-2"><input value={newDestinationName} onChange={(e) => setNewDestinationName(e.target.value)} placeholder="name" className="h-8 rounded border border-gray-200 px-2 text-xs" /><input value={newDestinationUrl} onChange={(e) => setNewDestinationUrl(e.target.value)} placeholder="https://webhook" className="h-8 rounded border border-gray-200 px-2 text-xs" /><button onClick={() => { void withSavingLocal('dest_create', async () => { await createAlertDestination({ type: 'webhook', name: newDestinationName || `dest-${Date.now()}`, url: newDestinationUrl, ...(newDestinationSecretRef.trim() ? { secretRef: newDestinationSecretRef.trim() } : {}), enabled: true }, adminApiBaseUrl); await reloadAlertsSafely(); }); }} className="h-8 rounded border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-700">Create</button></div></div></div>}
            <div className="grid gap-2 md:grid-cols-3"><div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="mb-1 font-semibold text-gray-800">Policies</div>{alertPolicies.slice(0, 8).map((policy) => <div key={policy.id} className="mb-1 rounded border border-gray-200 bg-white p-2"><div className="font-semibold">{policy.name}</div>{perms.canAlertsWrite && <button onClick={() => { void withSavingLocal(`policy_toggle_${policy.id}`, async () => { await patchAlertPolicy(policy.id, { enabled: !policy.enabled }, adminApiBaseUrl); await reloadAlertsSafely(); }); }} className="mt-1 rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700">{policy.enabled ? 'Disable' : 'Enable'}</button>}</div>)}</div><div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="mb-1 font-semibold text-gray-800">Destinations</div>{alertDestinations.slice(0, 8).map((dest) => <div key={dest.id} className="mb-1 rounded border border-gray-200 bg-white p-2"><div className="font-semibold">{dest.name}</div><div className="truncate text-xs text-gray-600">{dest.url}</div>{perms.canAlertsWrite && <button onClick={() => { void withSavingLocal(`dest_toggle_${dest.id}`, async () => { await patchAlertDestination(dest.id, { enabled: !dest.enabled }, adminApiBaseUrl); await reloadAlertsSafely(); }); }} className="mt-1 rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700">{dest.enabled ? 'Disable' : 'Enable'}</button>}</div>)}</div><div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="mb-1 font-semibold text-gray-800">Events</div>{alertEvents.slice(0, 8).map((evt) => <div key={evt.id} className="mb-1 rounded border border-gray-200 bg-white p-2"><div className="font-semibold">{evt.policyId}</div><div className="text-xs text-gray-600">{evt.status}</div>{perms.canAlertsWrite && evt.status !== 'resolved' && <div className="mt-1 flex gap-1"><button onClick={() => { void withSavingLocal(`event_ack_${evt.id}`, async () => { await ackAlertEvent(evt.id, '', adminApiBaseUrl); await reloadAlertsSafely(); }); }} className="rounded border border-blue-200 px-2 py-1 text-xs font-semibold text-blue-700">Ack</button><button onClick={() => { void withSavingLocal(`event_resolve_${evt.id}`, async () => { await resolveAlertEvent(evt.id, '', adminApiBaseUrl); await reloadAlertsSafely(); }); }} className="rounded border border-emerald-200 px-2 py-1 text-xs font-semibold text-emerald-700">Resolve</button></div>}</div>)}</div></div>
          </div>
        ))}
        {opsTab === 'scheduler' && (!perms.canSchedulerRead ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">Missing `scheduler.read` permission.</div> : (
          <div className="space-y-2 text-xs">
            {perms.canSchedulerWrite && <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="mb-1 font-semibold text-gray-800">Create task</div><div className="grid gap-2 md:grid-cols-3"><select value={newTaskType} onChange={(e) => setNewTaskType(e.target.value)} className="h-8 rounded border border-gray-200 px-2 text-xs"><option value="usage_reset_daily">usage_reset_daily</option><option value="guardian_scan">guardian_scan</option><option value="usage_export_daily">usage_export_daily</option><option value="coupon_abuse_scan">coupon_abuse_scan</option><option value="audio_generation_audit_retention_cleanup">audio_generation_audit_retention_cleanup</option><option value="accounting_monitor_daily">accounting_monitor_daily</option></select><input value={newTaskCron} onChange={(e) => setNewTaskCron(e.target.value)} placeholder="cronExpr" className="h-8 rounded border border-gray-200 px-2 text-xs" /><input value={newTaskTimezone} onChange={(e) => setNewTaskTimezone(e.target.value)} placeholder="timezone" className="h-8 rounded border border-gray-200 px-2 text-xs" /></div><button onClick={() => { void withSavingLocal('task_create', async () => { await createSchedulerTask({ taskType: newTaskType, cronExpr: newTaskCron, timezone: newTaskTimezone, enabled: newTaskEnabled, dryRun: newTaskDryRun, concurrencyPolicy: newTaskConcurrencyPolicy }, adminApiBaseUrl); await reloadSchedulerSafely(); }); }} className="mt-2 h-8 rounded border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700">Create</button></div>}
            <div className="grid gap-2 md:grid-cols-2"><div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="mb-1 font-semibold text-gray-800">Tasks</div>{schedulerTasks.slice(0, 10).map((task) => <div key={task.id} className="mb-1 rounded border border-gray-200 bg-white p-2"><div className="font-semibold">{task.taskType}</div><div className="text-xs text-gray-600">{task.cronExpr} | {formatDate(task.nextRunAt || '')}</div>{perms.canSchedulerWrite && <div className="mt-1 flex gap-1"><button onClick={() => { void withSavingLocal(`task_toggle_${task.id}`, async () => { await patchSchedulerTask(task.id, { enabled: !task.enabled }, adminApiBaseUrl); await reloadSchedulerSafely(); }); }} className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700">{task.enabled ? 'Disable' : 'Enable'}</button><button onClick={() => { void withSavingLocal(`task_run_${task.id}`, async () => { await runSchedulerTask(task.id, adminApiBaseUrl); await reloadSchedulerSafely(); }); }} className="rounded border border-indigo-200 px-2 py-1 text-xs font-semibold text-indigo-700">Run</button></div>}</div>)}</div><div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="mb-1 font-semibold text-gray-800">Runs</div>{schedulerRuns.slice(0, 12).map((run) => <div key={run.id} className="mb-1 rounded border border-gray-200 bg-white p-2"><div className="font-semibold">{run.taskId}</div><div className="text-xs text-gray-600">{run.status} | {formatDate(run.startedAt || '')}</div></div>)}</div></div>
          </div>
        ))}
        {opsTab === 'audit' && (!perms.canAuditRead ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">Missing `audit.read` permission.</div> : (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
              <div className="mb-2 font-semibold text-gray-800">Audit Ledger</div>
              <div className="grid gap-2 md:grid-cols-4">
                <input value={auditActorUid} onChange={(e) => setAuditActorUid(e.target.value)} placeholder="actorUid" className="h-8 rounded border border-gray-200 px-2 text-xs" />
                <input value={auditAction} onChange={(e) => setAuditAction(e.target.value)} placeholder="action" className="h-8 rounded border border-gray-200 px-2 text-xs" />
                <input value={auditResourceType} onChange={(e) => setAuditResourceType(e.target.value)} placeholder="resourceType" className="h-8 rounded border border-gray-200 px-2 text-xs" />
                <button onClick={() => { void reloadAuditSafely(); }} className="h-8 rounded border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-700">Search</button>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button onClick={() => { void withSavingLocal('audit_verify', async () => { setAuditVerify(await verifyAdminAuditChain(adminApiBaseUrl, { limit: 2000 })); }); }} className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700">Verify</button>
                <button onClick={handleExportAuditCsv} className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700">Export CSV</button>
                {auditVerify && <span className={`rounded px-2 py-1 text-xs font-semibold ${auditVerify.ok ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>{auditVerify.ok ? `healthy (${auditVerify.checked})` : `mismatch ${auditVerify.mismatchAtSequence || '-'}`}</span>}
              </div>
              <div className="mt-2 max-h-48 overflow-auto rounded-xl border border-gray-100 bg-white">
                <table className="min-w-full text-xs">
                  <thead className="sticky top-0 bg-gray-50 text-gray-600"><tr><th className="px-2 py-2 text-left">Seq</th><th className="px-2 py-2 text-left">When</th><th className="px-2 py-2 text-left">Actor</th><th className="px-2 py-2 text-left">Action</th></tr></thead>
                  <tbody>{auditEvents.map((evt) => <tr key={evt.eventId} className="border-t border-gray-100"><td className="px-2 py-2">{asNumber(evt.sequence)}</td><td className="px-2 py-2">{formatDate(evt.ts)}</td><td className="px-2 py-2">{evt.actorUid}</td><td className="px-2 py-2">{evt.action}</td></tr>)}</tbody>
                </table>
              </div>
            </div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
              <div className="mb-2 flex items-center justify-between gap-2"><div className="font-semibold text-gray-800">Audio Metadata</div>{isLoadingAudioMetadata ? <div className="text-xs text-gray-500">Loading...</div> : null}</div>
              <div className="grid gap-2 md:grid-cols-4">
                <input value={audioMetadataUid} onChange={(e) => setAudioMetadataUid(e.target.value)} placeholder="uid" className="h-8 rounded border border-gray-200 px-2 text-xs" />
                <input value={audioMetadataUserId} onChange={(e) => setAudioMetadataUserId(e.target.value)} placeholder="userId" className="h-8 rounded border border-gray-200 px-2 text-xs" />
                <input value={audioMetadataIdentityValue} onChange={(e) => setAudioMetadataIdentityValue(e.target.value)} placeholder="identity" className="h-8 rounded border border-gray-200 px-2 text-xs" />
                <input value={audioMetadataPaymentRef} onChange={(e) => setAudioMetadataPaymentRef(e.target.value)} placeholder="paymentRef" className="h-8 rounded border border-gray-200 px-2 text-xs" />
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button onClick={() => { void reloadAudioMetadataSafely(); }} className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700">Search</button>
                <button onClick={() => { void handleExportAudioMetadataCsv(); }} disabled={isExportingAudioMetadata} className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700 disabled:opacity-60">{isExportingAudioMetadata ? 'Exporting...' : 'Export CSV'}</button>
                {selectedAudioMetadataRecord && <button onClick={() => setSelectedAudioMetadataRecord(null)} className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700">Clear detail</button>}
                <span className="self-center text-xs text-gray-500">{audioMetadataRecords.length} records</span>
              </div>
            </div>
          </div>
        ))}
        {opsTab === 'analytics' && (!perms.canAnalyticsRead ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">Missing `analytics.read` permission.</div> : (
          <div className="space-y-2 text-xs">
            <div className="grid gap-2 md:grid-cols-5"><input type="date" value={analyticsFrom} onChange={(e) => setAnalyticsFrom(e.target.value)} title="Analytics from" className="h-8 rounded border border-gray-200 px-2 text-xs" /><input type="date" value={analyticsTo} onChange={(e) => setAnalyticsTo(e.target.value)} title="Analytics to" className="h-8 rounded border border-gray-200 px-2 text-xs" /><select value={analyticsPlan} onChange={(e) => setAnalyticsPlan(e.target.value)} title="Plan filter" className="h-8 rounded border border-gray-200 px-2 text-xs"><option value="">All plans</option><option value="starter">starter</option><option value="creator">creator</option><option value="pro">pro</option><option value="scale">scale</option></select><select value={analyticsCouponKind} onChange={(e) => setAnalyticsCouponKind(e.target.value)} title="Coupon kind filter" className="h-8 rounded border border-gray-200 px-2 text-xs"><option value="">All kinds</option><option value="wallet_credit">wallet_credit</option><option value="subscription_discount">subscription_discount</option></select><button onClick={() => { void reloadAnalyticsSafely(); }} className="h-8 rounded border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-700">Apply</button></div>
            <div className="grid gap-2 md:grid-cols-4">
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Conversion</div><div className="text-lg font-bold text-gray-900">{toPercentLabel(analyticsSummary?.conversionRate)}</div></div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Completion</div><div className="text-lg font-bold text-gray-900">{toPercentLabel(analyticsSummary?.checkoutCompletionRate)}</div></div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">D30 churn</div><div className="text-lg font-bold text-gray-900">{toPercentLabel(analyticsSummary?.d30ChurnRate)}</div></div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Efficiency</div><div className="text-lg font-bold text-gray-900">{asNumber(analyticsSummary?.discountEfficiency).toFixed(2)}</div></div>
            </div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="mb-1 font-semibold text-gray-800">Impact</div><div className="flex gap-2"><input value={analyticsImpactCode} onChange={(e) => setAnalyticsImpactCode(e.target.value.toUpperCase())} placeholder="Coupon code" className="h-8 rounded border border-gray-200 px-2 text-xs" /><button onClick={() => { const code = analyticsImpactCode.trim().toUpperCase(); if (!code) return; void withSavingLocal('impact_fetch', async () => { setAnalyticsImpact(await fetchCouponAnalyticsImpact(code, adminApiBaseUrl, { from: analyticsFrom, to: analyticsTo })); }); }} className="h-8 rounded border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700">Load</button></div></div>
          </div>
        ))}
        {opsTab === 'accounting' && (!perms.canBillingRead ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">Missing `billing.read` permission.</div> : (
          <div className="space-y-3 text-xs">
            <div className="grid gap-2 md:grid-cols-7">
              <input type="date" value={accountingFrom} onChange={(e) => setAccountingFrom(e.target.value)} title="Accounting from" className="h-8 rounded border border-gray-200 px-2 text-xs" />
              <input type="date" value={accountingTo} onChange={(e) => setAccountingTo(e.target.value)} title="Accounting to" className="h-8 rounded border border-gray-200 px-2 text-xs" />
              <select value={accountingGroupBy} onChange={(e) => setAccountingGroupBy(e.target.value as any)} title="Group by" className="h-8 rounded border border-gray-200 px-2 text-xs"><option value="day">day</option><option value="month">month</option><option value="year">year</option></select>
              <label className="inline-flex h-8 items-center gap-2 rounded border border-gray-200 px-2 text-xs text-gray-700"><input type="checkbox" checked={accountingIncludeUnpaidAccrual} onChange={(e) => setAccountingIncludeUnpaidAccrual(e.target.checked)} />Include unpaid accrual</label>
              <button onClick={() => { void reloadAccountingSafely(); }} className="h-8 rounded border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-700">Apply</button>
              <button onClick={() => { void handleExportAccountingCsv(); }} disabled={isExportingAccounting} className="h-8 rounded border border-gray-200 bg-white text-xs font-semibold text-gray-700 disabled:opacity-60">{isExportingAccounting ? 'Exporting...' : 'Export CSV'}</button>
              {perms.canBillingWrite && <div className="flex gap-2"><button onClick={() => { void handleRunAccountingMonitor(true); }} disabled={isRunningAccountingMonitor} className="h-8 rounded border border-gray-200 px-2 text-xs font-semibold text-gray-700 disabled:opacity-60">{isRunningAccountingMonitor ? 'Running...' : 'Dry monitor'}</button><button onClick={() => { void handleRunAccountingMonitor(false); }} disabled={isRunningAccountingMonitor} className="h-8 rounded border border-indigo-200 bg-indigo-50 px-2 text-xs font-semibold text-indigo-700 disabled:opacity-60">{isRunningAccountingMonitor ? 'Running...' : 'Run monitor'}</button></div>}
            </div>
            <div className="grid gap-2 md:grid-cols-6">
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Revenue accrued</div><div className="text-lg font-bold text-gray-900">INR {asNumber(accountingSummary?.revenue?.accruedInr).toLocaleString()}</div></div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Revenue unpaid</div><div className="text-lg font-bold text-amber-700">INR {asNumber(accountingSummary?.revenue?.unpaidInr).toLocaleString()}</div></div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Expenditure</div><div className="text-lg font-bold text-gray-900">INR {asNumber(accountingSummary?.expenditure?.totalInr).toLocaleString()}</div></div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Cloud Run CPU</div><div className="text-lg font-bold text-gray-900">INR {asNumber(accountingSummary?.cloudRun?.cpuCostInr).toLocaleString()}</div></div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Gemini cost</div><div className="text-lg font-bold text-gray-900">INR {asNumber(accountingSummary?.gemini?.estimatedCostInr).toLocaleString()}</div></div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3"><div className="text-gray-500">Margin</div><div className={`text-lg font-bold ${asNumber(accountingSummary?.marginInr) >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>INR {asNumber(accountingSummary?.marginInr).toLocaleString()}</div></div>
            </div>
            {accountingWarnings.length > 0 && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">{accountingWarnings.map((w, i) => <div key={`w-${i}`}>- {w}</div>)}</div>}
          </div>
        ))}
      </div>
      {opsTabIds.filter((id) => id !== opsTab).map((id) => <div key={`hidden-${id}`} {...opsTabs.getPanelProps(id)} className="hidden" />)}
    </section>
  );
};
