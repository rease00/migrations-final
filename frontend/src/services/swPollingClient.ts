/**
 * Client-side helper for Service Worker-based TTS job polling.
 *
 * Instead of polling from the main thread (which wastes battery/CPU when
 * the tab is backgrounded), this delegates polling to the Service Worker.
 * The SW continues polling even when the tab is hidden and wakes the page
 * only when audio is ready via postMessage.
 *
 * Usage:
 *   const ready = await initSwPolling();
 *   if (ready) {
 *     startPolling(jobId, `/api/v2/tts/jobs/${jobId}`);
 *     const unsub = onTtsJobComplete((id, status, data) => { ... });
 *   }
 */

let swRegistration: ServiceWorkerRegistration | null = null;
let swActive: ServiceWorker | null = null;

/**
 * Initializes the SW polling bridge. Waits for the Service Worker to be
 * ready and caches a reference to the active worker.
 * Returns `true` if SW communication is available, `false` otherwise.
 */
export async function initSwPolling(): Promise<boolean> {
  if (!('serviceWorker' in navigator)) return false;
  try {
    swRegistration = await navigator.serviceWorker.ready;
    swActive = swRegistration.active;
    return swActive !== null;
  } catch {
    return false;
  }
}

/**
 * Starts background TTS job polling in the Service Worker.
 * @param jobId - Unique job identifier
 * @param pollUrl - Full URL to poll for job status
 * @param intervalMs - Polling interval in milliseconds (default 2000)
 */
export function startPolling(jobId: string, pollUrl: string, intervalMs = 2000): void {
  swActive?.postMessage({
    type: 'START_POLLING',
    jobId,
    pollUrl,
    intervalMs,
  });
}

/**
 * Stops polling for a specific TTS job in the Service Worker.
 * @param jobId - Job identifier to stop polling for
 */
export function stopPolling(jobId: string): void {
  swActive?.postMessage({ type: 'STOP_POLLING', jobId });
}

/**
 * Stops all active TTS polling jobs in the Service Worker.
 */
export function stopAllPolling(): void {
  swActive?.postMessage({ type: 'STOP_ALL_POLLING' });
}

/**
 * Listens for TTS_JOB_COMPLETE messages from the Service Worker.
 * Returns an unsubscribe function for cleanup.
 *
 * @param callback - Function called when a TTS job completes
 * @returns Unsubscribe function to remove the event listener
 */
export function onTtsJobComplete(
  callback: (jobId: string, status: string, data: unknown) => void,
): () => void {
  const handler = (event: MessageEvent) => {
    if (event.data?.type === 'TTS_JOB_COMPLETE') {
      callback(event.data.jobId, event.data.status, event.data.data);
    }
  };
  navigator.serviceWorker.addEventListener('message', handler);
  return () => navigator.serviceWorker.removeEventListener('message', handler);
}
