/**
 * Idle scheduler — wraps requestIdleCallback with a setTimeout fallback
 * for environments that don't support it (SSR, older browsers).
 *
 * Use for non-urgent IndexedDB operations, cache processing, and any
 * background tasks that don't need to block the main thread.
 */

type IdleTask = () => void;

/**
 * Schedule a task to run during idle time.
 * Falls back to setTimeout(0) if requestIdleCallback is not available.
 *
 * @param task      The function to execute during idle time.
 * @param timeoutMs Maximum time to wait before the task is forcibly executed.
 * @returns A handle suitable for passing to cancelIdle().
 */
export function scheduleIdle(task: IdleTask, timeoutMs = 1000): number {
  if (typeof requestIdleCallback !== 'undefined') {
    return requestIdleCallback(task, { timeout: timeoutMs });
  }
  return setTimeout(task, 0) as unknown as number;
}

/**
 * Cancel a previously scheduled idle task.
 * Safe to call even if the task has already executed.
 *
 * @param id The handle returned by scheduleIdle().
 */
export function cancelIdle(id: number): void {
  if (typeof cancelIdleCallback !== 'undefined') {
    cancelIdleCallback(id);
  } else {
    clearTimeout(id);
  }
}

/**
 * Process items in batches using requestIdleCallback.
 * Each batch processes up to `batchSize` items, then schedules the next batch
 * to run during the next idle period. This prevents long-running IndexedDB
 * cursor iterations from blocking the main thread.
 *
 * @param items        Array of items to process.
 * @param processor    Function called for each item (synchronous).
 * @param batchSize    Number of items to process per idle callback.
 * @param idleTimeoutMs Max time to wait before forcibly processing next batch.
 * @returns A promise that resolves when all items have been processed.
 */
export async function processInIdleBatches<T>(
  items: T[],
  processor: (item: T, index: number) => void,
  batchSize = 10,
  idleTimeoutMs = 3000,
): Promise<void> {
  let index = 0;

  return new Promise<void>((resolve) => {
    function processBatch(): void {
      const end = Math.min(index + batchSize, items.length);
      for (; index < end; index++) {
        const item = items[index];
        if (item !== undefined) processor(item, index);
      }
      if (index < items.length) {
        scheduleIdle(processBatch, idleTimeoutMs);
      } else {
        resolve();
      }
    }

    scheduleIdle(processBatch, idleTimeoutMs);
  });
}
