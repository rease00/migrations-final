/**
 * Session Refresh Service — proactively refreshes the session
 * before it expires, preventing mid-usage session drops.
 * Uses client-side expiry detection to schedule refreshes.
 */
import { validateSessionClient, msUntilSessionExpiry } from '@/shared/auth/sessionValidator';
import { authClient } from '@/services/authClient';

let refreshTimer: number | null = null;
let onSessionExpired: (() => void) | null = null;

/**
 * Silent session refresh — calls better-auth's getSession which
 * internally refreshes the session if it's close to expiry.
 */
export async function refreshSession(): Promise<boolean> {
  try {
    const res = await authClient.getSession();
    return !!(res && res.data);
  } catch {
    return false;
  }
}

/**
 * Start monitoring session expiry.
 * Calls onExpired when the session has expired client-side.
 * Automatically schedules refresh at 80% of remaining time.
 */
export function startSessionMonitor(
  refreshFn?: () => Promise<boolean>,
  expiredFn?: () => void
): () => void {
  // Clear any existing timer before starting a new one to prevent
  // duplicate monitors running in parallel.
  if (refreshTimer !== null) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }

  if (expiredFn) {
    onSessionExpired = expiredFn;
  }

  async function checkAndRefresh() {
    const info = validateSessionClient();

    if (!info.valid) {
      if (info.reason === 'no-cookie' || info.reason === 'no-session') {
        // No session — nothing to do
        return;
      }
      if (info.reason === 'expired') {
        // Try to refresh
        try {
          const doRefresh = refreshFn || refreshSession;
          const refreshed = await doRefresh();
          if (!refreshed) {
            onSessionExpired?.();
          }
        } catch {
          onSessionExpired?.();
        }
        return;
      }
      // parse-error — just return, don't redirect on transient errors
      return;
    }

    // Schedule next check at 80% of remaining time
    const msRemaining = msUntilSessionExpiry();
    if (msRemaining > 0) {
      const checkInMs = Math.max(30000, msRemaining * 0.8); // Check at 80% of expiry, min 30s
      refreshTimer = setTimeout(checkAndRefresh, checkInMs) as unknown as number;
    }
  }

  // Initial check
  checkAndRefresh();

  // Return cleanup
  return () => {
    if (refreshTimer !== null) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
    onSessionExpired = null;
  };
}

/**
 * Stop the session monitor.
 */
export function stopSessionMonitor(): void {
  if (refreshTimer !== null) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
  onSessionExpired = null;
}
