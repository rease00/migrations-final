/**
 * toastBridge — global event bridge for imperative toast notifications.
 *
 * Use this module when you need to show a toast from code that cannot
 * access the React context tree (e.g. UserContext, which sits *above*
 * NotificationProvider in the component hierarchy).
 *
 * NotificationProvider automatically listens for these events and
 * renders the toast via its own notification pipeline.
 *
 * Usage:
 *   import { dispatchGlobalToast } from '@/shared/notifications/toastBridge';
 *   dispatchGlobalToast('Something happened', 'warning');
 */

import type { NotificationSeverity } from './types';

const TOAST_EVENT = 'vf:global-toast';

export interface GlobalToastEventDetail {
  message: string;
  severity: NotificationSeverity;
}

/**
 * Dispatch a toast notification from anywhere, even outside React context.
 * The NotificationProvider picks this up and renders the toast.
 */
export function dispatchGlobalToast(
  message: string,
  severity: GlobalToastEventDetail['severity'] = 'info',
): void {
  if (!message) return;
  try {
    window.dispatchEvent(
      new CustomEvent<GlobalToastEventDetail>(TOAST_EVENT, {
        detail: { message: String(message).trim(), severity },
      }),
    );
  } catch {
    // Silently ignore — event dispatch failures are non-critical
  }
}

/** @internal — event type used by NotificationProvider to listen. */
export function getGlobalToastEventType(): string {
  return TOAST_EVENT;
}
