import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { useAdminPermissions } from '../context/AdminPermissionContext';
import { AdminRuntimePanel } from '../components/panels/AdminRuntimePanel';
import { AdminGeminiSlotPanel } from '../components/panels/AdminGeminiSlotPanel';
import {
  fetchAdminRuntimeSummary,
  fetchGeminiSlotStatus,
  fetchGeminiSlotUsage,
  type AdminRuntimeSummary,
  type GeminiSlotStatusPayload,
  type GeminiSlotUsagePayload,
} from '@/services/adminService';

interface AdminRuntimePageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

type GeminiSlotStatusTone = 'ok' | 'warn' | 'bad' | 'neutral';
type GeminiSlotDisplay = {
  slotId: string; label: string; status: string; healthy: boolean;
  healthReason: string; lastUsedAt: string; lastFailureAt: string;
  quarantinedUntil: string; requests: number; tokens: number;
  failures: number; inFlight: number; source: string;
};

const asNumber = (value: unknown): number => {
  const next = Number(value || 0);
  return Number.isFinite(next) ? next : 0;
};

const formatDate = (value?: string | null): string => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleString();
};

const toGeminiSlotDisplay = (slot: Record<string, unknown> | null | undefined, index: number): GeminiSlotDisplay => {
  const health = (slot?.health && typeof slot.health === 'object') ? (slot.health as Record<string, unknown>) : {};
  const usage = (slot?.usage && typeof slot.usage === 'object') ? (slot.usage as Record<string, unknown>) : {};
  const slotId = String(slot?.slotId || slot?.id || slot?.name || `slot-${index + 1}`).trim();
  const label = String(slot?.label || slotId || `Slot ${index + 1}`).trim();
  const status = String(slot?.status || health.status || (Boolean(health.healthy) ? 'healthy' : 'unknown')).trim();
  return {
    slotId: slotId || `slot-${index + 1}`,
    label: label || `Slot ${index + 1}`,
    status: status || 'unknown',
    healthy: Boolean(health.healthy),
    healthReason: String(health.reason || slot?.lastFailureReason || '').trim(),
    lastUsedAt: String(slot?.lastUsedAt || usage.lastUsedAt || '').trim(),
    lastFailureAt: String(slot?.lastFailureAt || usage.lastFailureAt || '').trim(),
    quarantinedUntil: String(slot?.quarantinedUntil || '').trim(),
    requests: asNumber(usage.requests),
    tokens: asNumber(usage.tokens),
    failures: asNumber(usage.failures),
    inFlight: asNumber(slot?.inFlight),
    source: String(slot?.source || slot?.origin || slot?.backend || '').trim(),
  };
};

const extractGeminiSlots = (payload: GeminiSlotStatusPayload | GeminiSlotUsagePayload | null | undefined): GeminiSlotDisplay[] => {
  const rawSlots = [
    ...(Array.isArray(payload?.slots) ? payload.slots : []),
    ...(Array.isArray((payload?.backend as Record<string, unknown> | undefined)?.slots)
      ? ((payload?.backend as Record<string, unknown> | undefined)?.slots as Record<string, unknown>[])
      : []),
    ...(Array.isArray((payload?.runtime as Record<string, unknown> | undefined)?.slots)
      ? ((payload?.runtime as Record<string, unknown> | undefined)?.slots as Record<string, unknown>[])
      : []),
  ];
  const preferred = rawSlots.slice(0, 3).map((slot, index) => toGeminiSlotDisplay(slot, index));
  return preferred.length > 0 ? preferred : [0, 1, 2].map((i) => ({
    slotId: `slot-${i + 1}`, label: `Slot ${i + 1}`, status: 'unknown', healthy: false,
    healthReason: '', lastUsedAt: '', lastFailureAt: '', quarantinedUntil: '',
    requests: 0, tokens: 0, failures: 0, inFlight: 0, source: '',
  }));
};

const geminiSlotTone = (slot: GeminiSlotDisplay): GeminiSlotStatusTone => {
  const status = slot.status.trim().toLowerCase();
  const reason = slot.healthReason.trim().toLowerCase();
  if (!slot.healthy || status === 'auth_issue' || status === 'error' || reason === 'auth_issue') return 'bad';
  if (status === 'rate_limited' || status === 'quarantined' || slot.failures > 0) return 'warn';
  if (status === 'healthy' || status === 'ready' || slot.requests > 0 || slot.tokens > 0) return 'ok';
  return 'neutral';
};

export const AdminRuntimePage: React.FC<AdminRuntimePageProps> = ({
  adminApiBaseUrl,
  onToast,
}) => {
  const perms = useAdminPermissions();
  const [runtimeSummary, setRuntimeSummary] = useState<AdminRuntimeSummary | null>(null);
  const [geminiSlotStatus, setGeminiSlotStatus] = useState<GeminiSlotStatusPayload | null>(null);
  const [geminiSlotUsage, setGeminiSlotUsage] = useState<GeminiSlotUsagePayload | null>(null);
  const [isLoadingRuntimeSummary, setIsLoadingRuntimeSummary] = useState(false);
  const [isLoadingGeminiPool, setIsLoadingGeminiPool] = useState(false);

  const reloadRuntimeSummarySafely = useCallback(async () => {
    setIsLoadingRuntimeSummary(true);
    try {
      const summary = await fetchAdminRuntimeSummary(adminApiBaseUrl);
      setRuntimeSummary(summary);
    } catch {
      onToast('Failed to load runtime summary.', 'error');
    } finally {
      setIsLoadingRuntimeSummary(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const reloadGeminiSlotStatusSafely = useCallback(async () => {
    setIsLoadingGeminiPool(true);
    try {
      const [payload, usagePayload] = await Promise.all([
        fetchGeminiSlotStatus(adminApiBaseUrl),
        fetchGeminiSlotUsage(adminApiBaseUrl),
      ]);
      setGeminiSlotStatus(payload);
      setGeminiSlotUsage(usagePayload);
    } catch {
      onToast('Failed to load service-account slot status.', 'error');
    } finally {
      setIsLoadingGeminiPool(false);
    }
  }, [adminApiBaseUrl, onToast]);

  useEffect(() => {
    void reloadRuntimeSummarySafely();
    void reloadGeminiSlotStatusSafely();
  }, [reloadRuntimeSummarySafely, reloadGeminiSlotStatusSafely]);

  const geminiSlotRows = useMemo(() => {
    const statusSlots = extractGeminiSlots(geminiSlotStatus);
    const usageSlots = extractGeminiSlots(geminiSlotUsage);
    const fallbackSlot: GeminiSlotDisplay = {
      slotId: 'slot-1', label: 'Slot 1', status: 'unknown', healthy: false,
      healthReason: '', lastUsedAt: '', lastFailureAt: '', quarantinedUntil: '',
      requests: 0, tokens: 0, failures: 0, inFlight: 0, source: '',
    };
    return Array.from({ length: 3 }, (_, index) => {
      const statusSlot = statusSlots[index] || statusSlots[0] || fallbackSlot;
      const usageSlot = usageSlots[index] || usageSlots[0] || statusSlot;
      return { ...statusSlot, label: statusSlot.label || `Slot ${index + 1}`, slotId: statusSlot.slotId || `slot-${index + 1}`, status: statusSlot.status || usageSlot.status || 'unknown', healthy: statusSlot.healthy || usageSlot.healthy || false, healthReason: statusSlot.healthReason || usageSlot.healthReason || '', lastUsedAt: usageSlot.lastUsedAt || statusSlot.lastUsedAt || '', lastFailureAt: usageSlot.lastFailureAt || statusSlot.lastFailureAt || '', quarantinedUntil: statusSlot.quarantinedUntil || usageSlot.quarantinedUntil || '', requests: Math.max(statusSlot.requests || 0, usageSlot.requests || 0), tokens: Math.max(statusSlot.tokens || 0, usageSlot.tokens || 0), failures: Math.max(statusSlot.failures || 0, usageSlot.failures || 0), inFlight: Math.max(statusSlot.inFlight || 0, usageSlot.inFlight || 0), source: statusSlot.source || usageSlot.source || '', } as GeminiSlotDisplay;
    });
  }, [geminiSlotStatus, geminiSlotUsage]);

  const geminiWarnings = [...(Array.isArray(geminiSlotStatus?.warnings) ? geminiSlotStatus.warnings : [])];

  const geminiSlotSummary = geminiSlotRows.reduce((summary, slot) => {
    const tone = geminiSlotTone(slot);
    summary.total += 1;
    summary.healthy += slot.healthy ? 1 : 0;
    summary.warnings += tone === 'warn' ? 1 : 0;
    summary.bad += tone === 'bad' ? 1 : 0;
    return summary;
  }, { total: 0, healthy: 0, warnings: 0, bad: 0 });

  return (
    <div className="space-y-0.5">
      <AdminRuntimePanel
        adminApiBaseUrl={adminApiBaseUrl}
        onToast={onToast}
        runtimeSummary={runtimeSummary}
        isLoadingRuntimeSummary={isLoadingRuntimeSummary}
        onReloadRuntime={() => { void reloadRuntimeSummarySafely(); }}
      />
      <AdminGeminiSlotPanel
        adminApiBaseUrl={adminApiBaseUrl}
        onToast={onToast}
        geminiSlotRows={geminiSlotRows}
        geminiSlotSummary={geminiSlotSummary}
        geminiWarnings={geminiWarnings}
        geminiSlotStatus={geminiSlotStatus}
        isLoadingGeminiPool={isLoadingGeminiPool}
        canOpsRead={perms.canOpsRead}
      />
    </div>
  );
};
