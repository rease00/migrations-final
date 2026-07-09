
/**
 * AppToaster — legacy sonner Toaster wrapper.
 *
 * ⚠️ sonner has been fully replaced by the app's built-in notification system
 *    (@/shared/notifications/NotificationProvider). This component is
 *    NO LONGER RENDERED anywhere — it is kept as a no-op stub to prevent
 *    import errors in case any stale import exists.
 *
 * To show a toast notification:
 *   • Inside React context: useNotifications().notifySuccess(msg)
 *   • Outside React context: dispatchGlobalToast(msg, 'success')
 *     (from @/shared/notifications/toastBridge)
 */
export function AppToaster() {
  // sonner has been fully replaced — this component is kept as a no-op stub.
  return null;
}
