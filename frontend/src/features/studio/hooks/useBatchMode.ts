/**
 * useBatchMode — GCP native batch mode for TTS generation.
 *
 * Batch mode submits multiple TTS jobs to GCP's native batch API.
 * Jobs run in the background on GCP infrastructure.
 * Audio results are stored in R2 for 7 days.
 * Users are notified when batch jobs complete.
 */

import { useState, useCallback, useEffect } from 'react';
import { useAudioStore } from '@/features/studio/stores/useAudioStore';
import { useUser } from '@/contexts/UserContext';
import { useNotifications } from '@/shared/notifications/NotificationProvider';
import { sanitizeUiText } from '@/shared/ui/terminology';
import { getPlanConfig, normalizePlanKey } from '@/shared/plans';

export interface BatchJob {
  id: string;
  text: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  engine: string;
  createdAt: number;
  completedAt?: number;
  audioUrl?: string;
  error?: string;
  progress?: number;
}

export interface BatchModeState {
  jobs: BatchJob[];
  isSubmitting: boolean;
  maxBatchLimit: number;
  activeBatchCount: number;
}

const BATCH_STORAGE_KEY = 'vf_studio_batch_jobs';

function loadBatchJobs(): BatchJob[] {
  try {
    const raw = localStorage.getItem(BATCH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveBatchJobs(jobs: BatchJob[]) {
  try {
    localStorage.setItem(BATCH_STORAGE_KEY, JSON.stringify(jobs));
  } catch {
    // Storage full or unavailable
  }
}

export const useBatchMode = () => {
  const [jobs, setJobs] = useState<BatchJob[]>(loadBatchJobs);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { user, stats } = useUser();
  const { emit } = useNotifications();

  const planKey = normalizePlanKey(stats?.planName || 'free');
  const planConfig = getPlanConfig(planKey);
  const maxBatchLimit = planConfig.batchLimit;
  const activeBatchCount = jobs.filter((j) => j.status === 'pending' || j.status === 'processing').length;

  // Persist jobs to localStorage
  useEffect(() => {
    saveBatchJobs(jobs);
  }, [jobs]);

  const showToast = useCallback((msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    emit('custom.message', {
      message: sanitizeUiText(msg),
      severity: type === 'success' ? 'success' : type === 'error' ? 'error' : 'info',
      category: type === 'error' ? 'system' : 'activity',
      channel: 'toast',
    });
  }, [emit]);

  /**
   * Submit a batch job for background processing.
   * The job is sent to the GCP native batch API endpoint.
   */
  const submitBatchJob = useCallback(async (text: string, engine: string) => {
    if (maxBatchLimit === 0) {
      showToast('Batch mode is available on Pro, Creator Pro, and Scale plans.', 'error');
      return null;
    }

    if (activeBatchCount >= maxBatchLimit) {
      showToast(`Batch limit reached (${maxBatchLimit} concurrent jobs). Wait for current jobs to complete.`, 'error');
      return null;
    }

    const jobId = `batch_${crypto.randomUUID().slice(0, 8)}_${Date.now()}`;
    const newJob: BatchJob = {
      id: jobId,
      text,
      status: 'pending',
      engine,
      createdAt: Date.now(),
    };

    setIsSubmitting(true);
    try {
      // Submit to the batch API endpoint
      const response = await fetch('/api/v2/tts/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId,
          text,
          engine,
        }),
      });

      if (!response.ok) {
        throw new Error(`Batch submission failed: ${response.status}`);
      }

      setJobs((prev) => [...prev, newJob]);
      showToast(`Batch job submitted (${text.length} chars). You'll be notified when it's ready.`, 'success');
      return jobId;
    } catch (error) {
      showToast(`Failed to submit batch job: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
      return null;
    } finally {
      setIsSubmitting(false);
    }
  }, [maxBatchLimit, activeBatchCount, showToast]);

  /**
   * Poll for batch job status updates.
   * Called periodically to check if jobs have completed.
   */
  const pollBatchJobs = useCallback(async () => {
    const pendingJobs = jobs.filter((j) => j.status === 'pending' || j.status === 'processing');
    if (pendingJobs.length === 0) return;

    for (const job of pendingJobs) {
      try {
        const response = await fetch(`/api/v2/tts/batch/${job.id}/status`);
        if (response.ok) {
          const data = await response.json() as {
            status?: BatchJob['status'];
            audioUrl?: string;
            error?: string;
            progress?: number;
            completedAt?: number;
          };
          setJobs((prev) => prev.map((j) => {
            if (j.id !== job.id) return j;
            const updated: BatchJob = {
              ...j,
              status: data.status || j.status,
              audioUrl: data.audioUrl || j.audioUrl,
              error: data.error || j.error,
              progress: data.progress ?? j.progress,
              completedAt: data.completedAt || j.completedAt,
            };
            if (updated.status === 'completed' && updated.audioUrl && j.status !== 'completed') {
              showToast(`Batch job ready: ${j.text.slice(0, 50)}...`, 'success');
            }
            return updated;
          }));
        }
      } catch {
        // Polling error — will retry next cycle
      }
    }
  }, [jobs, showToast]);

  // Auto-poll every 10 seconds
  useEffect(() => {
    const interval = setInterval(pollBatchJobs, 10_000);
    return () => clearInterval(interval);
  }, [pollBatchJobs]);

  /**
   * Remove a batch job from the list.
   */
  const removeJob = useCallback((jobId: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
  }, []);

  /**
   * Clear all completed/failed jobs.
   */
  const clearCompletedJobs = useCallback(() => {
    setJobs((prev) => prev.filter((j) => j.status === 'pending' || j.status === 'processing'));
  }, []);

  /**
   * Clear all jobs.
   */
  const clearAllJobs = useCallback(() => {
    setJobs([]);
  }, []);

  return {
    jobs,
    isSubmitting,
    maxBatchLimit,
    activeBatchCount,
    submitBatchJob,
    pollBatchJobs,
    removeJob,
    clearCompletedJobs,
    clearAllJobs,
    canSubmitBatch: maxBatchLimit > 0 && activeBatchCount < maxBatchLimit,
  };
};
