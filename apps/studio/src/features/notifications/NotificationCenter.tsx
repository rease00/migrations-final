import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { useNavigation } from 'react-router';
import { Bell, CheckCheck, X } from 'lucide-react';
import type { AppNotification } from '../../shared/notifications/types';
import { EmptyState } from '../../ui/EmptyState';

interface NotificationCenterProps {
  notifications: AppNotification[];
  onMarkRead?: (id: string) => void;
  onMarkAllRead?: () => void;
  onDismiss?: (id: string) => void;
  onNavigate?: (notification: AppNotification) => void;
}

export default function NotificationCenter({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onDismiss,
  onNavigate,
}: NotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const navigation = useNavigation();
  const isRouteLoading = navigation.state === 'loading';

  const unreadCount = useMemo(
    () => notifications.filter((n) => n.readAt === null).length,
    [notifications],
  );

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleToggle = useCallback(() => setOpen((v) => !v), []);

  const handleClickNotification = useCallback(
    (n: AppNotification) => {
      if (n.readAt === null) onMarkRead?.(n.id);
      onNavigate?.(n);
    },
    [onMarkRead, onNavigate],
  );

  return (
    <div className="relative">
      {/* Bell icon */}
      <button
        onClick={handleToggle}
        className="relative rounded-lg p-2 text-[color:var(--vf-text-muted)] transition hover:bg-[color:var(--vf-surface-soft)] hover:text-[color:var(--vf-text)]"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-xs font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown panel (desktop) / full overlay (mobile) */}
      {open && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40 bg-black/60 sm:bg-transparent"
            onClick={handleToggle}
          />

          <div className="fixed inset-x-0 top-0 z-50 h-full sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:h-auto sm:w-96 sm:inset-x-auto">
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Notifications"
              className="flex h-full flex-col bg-[color:var(--vf-surface)] sm:max-h-96 sm:rounded-2xl sm:border sm:border-[color:var(--vf-border)]/50 sm:shadow-2xl"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[color:var(--vf-border)]/30 px-4 py-3">
                <h3 className="text-sm font-semibold text-[color:var(--vf-text)]">Notifications</h3>
                <div className="flex items-center gap-1">
                  {unreadCount > 0 && (
                    <button
                      onClick={onMarkAllRead}
                      className="rounded-md px-2 py-1 text-xs text-[color:var(--vf-text-muted)] transition hover:bg-[color:var(--vf-surface-soft)] hover:text-[color:var(--vf-text)]"
                      aria-label="Mark all as read"
                    >
                      <CheckCheck className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    onClick={handleToggle}
                    className="rounded-md p-1 text-[color:var(--vf-text-muted)] transition hover:bg-[color:var(--vf-surface-soft)] hover:text-[color:var(--vf-text)] sm:hidden"
                    aria-label="Close notifications"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* List */}
              <div
                className="flex-1 overflow-y-auto"
                aria-busy={isRouteLoading}
              >
                {notifications.length === 0 ? (
                  <EmptyState
                    icon={<Bell aria-hidden="true" />}
                    title="You're all caught up"
                    description="New notifications will appear here as soon as something needs your attention."
                    className="py-10"
                  />
                ) : (
                  <ul>
                    {notifications.map((n) => (
                      <li
                        key={n.id}
                        className={`flex cursor-pointer items-start gap-3 border-b border-[color:var(--vf-border)]/20 px-4 py-3 transition hover:bg-[color:var(--vf-surface-soft)] ${
                          n.readAt === null ? 'bg-[color:var(--vf-surface-muted)]/30' : ''
                        }`}
                        onClick={() => handleClickNotification(n)}
                      >
                        {/* Unread dot */}
                        <div className="mt-1.5 flex-shrink-0">
                          {n.readAt === null ? (
                            <div className="h-2 w-2 rounded-full bg-indigo-500" />
                          ) : (
                            <div className="h-2 w-2" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[color:var(--vf-text)]">{n.title}</p>
                          <p className="mt-0.5 text-xs text-[color:var(--vf-text-muted)] line-clamp-2">
                            {n.message}
                          </p>
                          <p className="mt-1 text-xs text-[color:var(--vf-text-muted)]">
                            {formatRelativeTime(n.createdAt)}
                          </p>
                        </div>

                        {onDismiss && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDismiss(n.id);
                            }}
                            className="flex-shrink-0 rounded p-0.5 text-[color:var(--vf-text-muted)] transition hover:text-[color:var(--vf-text)]"
                            aria-label="Dismiss"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function formatRelativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}
