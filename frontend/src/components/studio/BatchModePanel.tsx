/**
 * BatchModePanel — UI for managing GCP native batch TTS jobs.
 *
 * Shows batch job status, allows submitting new batch jobs,
 * and displays completed jobs with play/download options.
 * Audio stored in R2 for 7 days.
 */

import React, { useMemo } from 'react';
import { Zap, Play, Download, Trash2, Clock, CheckCircle2, XCircle, Loader2, AlertTriangle } from 'lucide-react';
import type { BatchJob } from '@/features/studio/hooks/useBatchMode';

interface BatchModePanelProps {
  jobs: BatchJob[];
  isSubmitting: boolean;
  maxBatchLimit: number;
  activeBatchCount: number;
  canSubmitBatch: boolean;
  isDarkUi?: boolean;
  isPhone?: boolean;
  isOpen?: boolean;
  onToggleOpen?: () => void;
  onSubmitBatch: (text: string, engine: string) => Promise<string | null>;
  onRemoveJob: (jobId: string) => void;
  onClearCompleted: () => void;
  editorText: string;
  selectedEngine: string;
}

export const BatchModePanel: React.FC<BatchModePanelProps> = ({
  jobs,
  isSubmitting,
  maxBatchLimit,
  activeBatchCount,
  canSubmitBatch,
  isDarkUi = false,
  isPhone = false,
  isOpen = true,
  onToggleOpen,
  onSubmitBatch,
  onRemoveJob,
  onClearCompleted,
  editorText,
  selectedEngine,
}) => {
  const completedJobs = useMemo(() => jobs.filter((j) => j.status === 'completed'), [jobs]);
  const failedJobs = useMemo(() => jobs.filter((j) => j.status === 'failed'), [jobs]);
  const pendingJobs = useMemo(() => jobs.filter((j) => j.status === 'pending' || j.status === 'processing'), [jobs]);

  const panelToneClass = isDarkUi
    ? 'border-purple-500/30 bg-purple-950/20'
    : 'border-purple-200 bg-purple-50/60';
  const headingToneClass = isDarkUi ? 'text-purple-300' : 'text-purple-600';

  const statusIcon = (status: BatchJob['status']) => {
    switch (status) {
      case 'pending':
        return <Clock size={13} className="text-amber-400" />;
      case 'processing':
        return <Loader2 size={13} className="animate-spin text-purple-400" />;
      case 'completed':
        return <CheckCircle2 size={13} className="text-emerald-400" />;
      case 'failed':
        return <XCircle size={13} className="text-rose-400" />;
    }
  };

  if (maxBatchLimit === 0) {
    return (
      <div className={`rounded-2xl border p-4 text-center ${isDarkUi ? 'border-slate-700 bg-slate-900' : 'border-gray-200 bg-gray-50'}`}>
        <AlertTriangle size={20} className="mx-auto mb-2 text-amber-400" />
        <p className="text-xs font-semibold text-slate-400">
          Batch mode requires Pro or Creator Pro plan.
        </p>
      </div>
    );
  }

  return (
    <div className={`${isPhone ? 'p-4 rounded-2xl' : 'p-5 rounded-3xl'} border ${panelToneClass}`}>
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${headingToneClass}`}>
            <Zap size={14} /> Batch Mode
          </h3>
          <p className={`mt-1 text-xs ${isDarkUi ? 'text-purple-200/60' : 'text-purple-600/60'}`}>
            GCP native background generation · Audio stored 7 days
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-md border px-2 py-1 text-xs font-bold ${isDarkUi ? 'border-purple-500/30 bg-slate-950 text-purple-200' : 'border-purple-200 bg-white text-purple-700'}`}>
            {activeBatchCount}/{maxBatchLimit}
          </span>
          {completedJobs.length > 0 && (
            <button
              type="button"
              onClick={onClearCompleted}
              className={`rounded-md border px-2 py-1 text-xs font-bold ${isDarkUi ? 'border-slate-600 bg-slate-900 text-slate-400' : 'border-gray-200 bg-white text-gray-500'}`}
            >
              Clear done
            </button>
          )}
        </div>
      </div>

      {/* Submit button */}
      <button
        type="button"
        onClick={() => onSubmitBatch(editorText, selectedEngine)}
        disabled={isSubmitting || !canSubmitBatch || !editorText.trim()}
        className={`mb-4 flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold uppercase tracking-wide transition-colors ${
          canSubmitBatch && editorText.trim()
            ? (isDarkUi
                ? 'border-purple-400 bg-purple-500/20 text-purple-200 hover:bg-purple-500/30'
                : 'border-purple-300 bg-purple-100 text-purple-700 hover:bg-purple-200')
            : (isDarkUi
                ? 'border-slate-700 bg-slate-900 text-slate-500 cursor-not-allowed'
                : 'border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed')
        } disabled:opacity-60`}
      >
        {isSubmitting ? (
          <><Loader2 size={13} className="animate-spin" /> Submitting...</>
        ) : (
          <><Zap size={13} /> Submit to Batch</>
        )}
      </button>

      {/* Jobs list */}
      {jobs.length === 0 ? (
        <div className={`rounded-2xl border border-dashed px-3 py-6 text-center text-xs ${isDarkUi ? 'border-slate-700 text-slate-500' : 'border-gray-300 text-gray-400'}`}>
          No batch jobs. Submit text from the editor to generate in the background.
        </div>
      ) : (
        <div className="space-y-2">
          {[...pendingJobs, ...completedJobs, ...failedJobs].map((job) => (
            <div
              key={job.id}
              className={`rounded-xl border p-3 ${
                job.status === 'completed'
                  ? (isDarkUi ? 'border-emerald-500/30 bg-emerald-950/20' : 'border-emerald-200 bg-emerald-50/50')
                  : job.status === 'failed'
                    ? (isDarkUi ? 'border-rose-500/30 bg-rose-950/20' : 'border-rose-200 bg-rose-50/50')
                    : (isDarkUi ? 'border-purple-500/20 bg-purple-950/10' : 'border-purple-100 bg-white/90')
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {statusIcon(job.status)}
                    <span className={`text-xs font-bold uppercase ${isDarkUi ? 'text-slate-300' : 'text-gray-700'}`}>
                      {job.status}
                    </span>
                    <span className={`text-xs ${isDarkUi ? 'text-slate-500' : 'text-gray-400'}`}>
                      {job.engine}
                    </span>
                  </div>
                  <p className={`mt-1 line-clamp-2 text-xs ${isDarkUi ? 'text-slate-400' : 'text-gray-500'}`}>
                    {job.text}
                  </p>
                  {job.error && (
                    <p className="mt-1 text-xs text-rose-400">{job.error}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {job.status === 'completed' && job.audioUrl && (
                    <>
                      <a
                        href={job.audioUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`rounded-md border p-1.5 ${isDarkUi ? 'border-emerald-500/30 text-emerald-300' : 'border-emerald-200 text-emerald-600'}`}
                        title="Play"
                      >
                        <Play size={12} />
                      </a>
                      <a
                        href={job.audioUrl}
                        download
                        className={`rounded-md border p-1.5 ${isDarkUi ? 'border-emerald-500/30 text-emerald-300' : 'border-emerald-200 text-emerald-600'}`}
                        title="Download"
                      >
                        <Download size={12} />
                      </a>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemoveJob(job.id)}
                    className={`rounded-md border p-1.5 ${isDarkUi ? 'border-slate-600 text-slate-400' : 'border-gray-200 text-gray-400'}`}
                    title="Remove"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
