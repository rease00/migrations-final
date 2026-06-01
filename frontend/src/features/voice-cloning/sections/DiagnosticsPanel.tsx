import React from 'react';
import { ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import { Button } from '@/components/Button';
import { formatVoiceCloneStatusRetryDelayLabel } from '../voiceCloneStatusRetry';

interface DiagnosticsPanelProps {
  showRuntimeDiagnosticsUi: boolean;
  showRuntimeDiagnostics: boolean;
  isLoadingOpenVoiceStatus: boolean;
  openVoiceProviderStatus: {
    activeProviderLabel: string;
    readyLabel: string;
    device: string;
  };
  isVoiceCloneRuntimeReady: boolean;
  openVoiceStatusRetryDelayMs: number;
  openVoiceStatusError: string;
  onRefreshStatus: () => void;
  onToggleExpanded: () => void;
  layout?: 'main' | 'rail';
}

export const DiagnosticsPanel: React.FC<DiagnosticsPanelProps> = ({
  showRuntimeDiagnosticsUi,
  showRuntimeDiagnostics,
  isLoadingOpenVoiceStatus,
  openVoiceProviderStatus,
  isVoiceCloneRuntimeReady,
  openVoiceStatusRetryDelayMs,
  openVoiceStatusError,
  onRefreshStatus,
  onToggleExpanded,
  layout = 'main',
}) => {
  if (!showRuntimeDiagnosticsUi) return null;

  if (layout === 'rail') {
    return (
      <div className="vf-voice-clone-rail-card">
        <button
          type="button"
          className="vf-voice-clone-rail-toggle"
          onClick={onToggleExpanded}
          aria-expanded={showRuntimeDiagnostics}
        >
          <div>
            <p className="vf-voices-kicker">Diagnostics</p>
            <h3 className="vf-voice-clone-rail-title">
              {isLoadingOpenVoiceStatus ? 'Checking availability...' : openVoiceProviderStatus.readyLabel}
            </h3>
          </div>
          {showRuntimeDiagnostics ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
        {showRuntimeDiagnostics ? (
          <div className="vf-voice-clone-diagnostics">
            <div className="vf-voice-clone-preview-card">
              <div className="vf-voice-clone-preview-label">Provider</div>
              <div className="vf-voice-clone-preview-name">
                {isLoadingOpenVoiceStatus ? 'Loading...' : openVoiceProviderStatus.activeProviderLabel}
              </div>
            </div>
            <div className="vf-voice-clone-preview-card">
              <div className="vf-voice-clone-preview-label">Device</div>
              <div className="vf-voice-clone-preview-name">{openVoiceProviderStatus.device}</div>
            </div>
            <div className="vf-voice-clone-inline-actions">
              <Button
                type="button"
                variant="secondary"
                icon={<RefreshCw size={14} className={isLoadingOpenVoiceStatus ? 'animate-spin' : ''} />}
                disabled={isLoadingOpenVoiceStatus}
                onClick={onRefreshStatus}
              >
                Check Availability
              </Button>
            </div>
            {openVoiceStatusError ? <div className="vf-voice-clone-warning">{openVoiceStatusError}</div> : null}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <section className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[10px] leading-4 text-slate-800 sm:rounded-2xl sm:px-4 sm:py-3 sm:text-xs sm:leading-5">
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 text-left"
          onClick={onToggleExpanded}
          aria-expanded={showRuntimeDiagnostics}
        >
          <div>
            <div className="text-[9px] uppercase tracking-wide text-slate-500 sm:text-[10px]">Runtime diagnostics</div>
            <div className="mt-0.5 text-[12px] font-semibold text-slate-900 sm:text-[13px]">
              {isLoadingOpenVoiceStatus ? 'Checking availability...' : openVoiceProviderStatus.readyLabel}
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 sm:text-[11px]">
            {showRuntimeDiagnostics ? 'Hide details' : 'Show details'}
            {showRuntimeDiagnostics ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </span>
        </button>

        {showRuntimeDiagnostics ? (
          <div className="mt-2.5 space-y-2">
            <div className="grid gap-1.5 text-[10px] text-slate-700 sm:grid-cols-3 sm:text-[11px]">
              <div>
                <div className="text-[10px] uppercase tracking-wide text-slate-500 sm:text-[11px]">Provider</div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {isLoadingOpenVoiceStatus ? 'Loading...' : openVoiceProviderStatus.activeProviderLabel}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wide text-slate-500 sm:text-[11px]">Readiness</div>
                <div className="mt-0.5 font-semibold text-slate-900">{openVoiceProviderStatus.readyLabel}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wide text-slate-500 sm:text-[11px]">Device</div>
                <div className="mt-0.5 font-semibold text-slate-900">{openVoiceProviderStatus.device}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="secondary"
                icon={<RefreshCw size={14} className={isLoadingOpenVoiceStatus ? 'animate-spin' : ''} />}
                disabled={isLoadingOpenVoiceStatus}
                onClick={onRefreshStatus}
              >
                {isLoadingOpenVoiceStatus ? 'Checking Availability...' : 'Check Availability'}
              </Button>
              {!isVoiceCloneRuntimeReady ? (
                <span className="text-[10px] text-slate-500 sm:text-[11px]">
                  Availability checks auto-retry every {formatVoiceCloneStatusRetryDelayLabel(openVoiceStatusRetryDelayMs)} while the provider is not ready.
                </span>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {openVoiceStatusError ? (
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-2 text-[10px] leading-4 text-gray-700 sm:rounded-2xl sm:px-4 sm:py-3 sm:text-sm sm:leading-5">
          {openVoiceStatusError}
        </div>
      ) : null}
    </>
  );
};
