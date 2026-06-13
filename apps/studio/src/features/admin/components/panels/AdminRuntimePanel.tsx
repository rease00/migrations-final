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
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
          <Activity size={16} className="text-indigo-600" />
          Runtime Summary
        </div>
        <button
          onClick={() => { void onReloadRuntime(); }}
          className="rounded border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700"
        >
          {isLoadingRuntimeSummary ? 'Refreshing...' : 'Refresh Runtime'}
        </button>
      </div>
      <div className="grid gap-3 md:grid-cols-4 text-xs">
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
          <div className="text-gray-500">Gemini pool</div>
          <div className="mt-1 text-lg font-bold text-gray-900">{String(runtimeSummary?.geminiPool?.status || 'ok')}</div>
        </div>
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
          <div className="text-gray-500">Healthy slots</div>
          <div className="mt-1 text-lg font-bold text-gray-900">{asNumber(runtimeSummary?.geminiPool?.healthySlots).toLocaleString()}</div>
        </div>
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
          <div className="text-gray-500">Queue pressure</div>
          <div className="mt-1 text-lg font-bold text-gray-900">{asNumber(runtimeSummary?.ttsQueue?.pressure).toLocaleString()}</div>
        </div>
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
          <div className="text-gray-500">Voice clone</div>
          <div className="mt-1 text-lg font-bold text-gray-900">{String(runtimeSummary?.voiceCloneProvider?.provider || runtimeSummary?.voiceCloneProvider?.defaultProvider || 'unknown')}</div>
        </div>
      </div>
    </section>
  );
};
