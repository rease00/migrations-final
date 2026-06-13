import React from 'react';
import { Activity } from 'lucide-react';
import { asNumber } from '@/components/adminPanelHelpers';

export interface AdminRuntimePanelProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  runtimeSummary: any | null;
  isLoadingRuntimeSummary: boolean;
  onReloadRuntime: () => void;
}

export const AdminRuntimePanel: React.FC<AdminRuntimePanelProps> = ({
  runtimeSummary,
  isLoadingRuntimeSummary,
  onReloadRuntime,
}) => {
  return (
    <section className="rounded-2xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-4 shadow-[var(--vf-shadow-soft)]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[color:var(--vf-text)]">
          <Activity size={16} className="text-[color:var(--vf-accent-primary)]" />
          Runtime Summary
        </div>
        <button
          onClick={() => { void onReloadRuntime(); }}
          className="rounded border-[color:var(--vf-border)]/40 px-2 py-1 text-xs font-semibold text-[color:var(--vf-text)]"
        >
          {isLoadingRuntimeSummary ? 'Refreshing...' : 'Refresh Runtime'}
        </button>
      </div>
      <div className="grid gap-3 md:grid-cols-4 text-xs">
        <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
          <div className="text-[color:var(--vf-text-muted)]">Gemini pool</div>
          <div className="mt-1 text-lg font-bold text-[color:var(--vf-text)]">{String(runtimeSummary?.geminiPool?.status || 'ok')}</div>
        </div>
        <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
          <div className="text-[color:var(--vf-text-muted)]">Healthy slots</div>
          <div className="mt-1 text-lg font-bold text-[color:var(--vf-text)]">{asNumber(runtimeSummary?.geminiPool?.healthySlots).toLocaleString()}</div>
        </div>
        <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
          <div className="text-[color:var(--vf-text-muted)]">Queue pressure</div>
          <div className="mt-1 text-lg font-bold text-[color:var(--vf-text)]">{asNumber(runtimeSummary?.ttsQueue?.pressure).toLocaleString()}</div>
        </div>
        <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
          <div className="text-[color:var(--vf-text-muted)]">Voice clone</div>
          <div className="mt-1 text-lg font-bold text-[color:var(--vf-text)]">{String(runtimeSummary?.voiceCloneProvider?.provider || runtimeSummary?.voiceCloneProvider?.defaultProvider || 'unknown')}</div>
        </div>
      </div>
    </section>
  );
};
