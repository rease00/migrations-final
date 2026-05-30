import React, { useEffect, useMemo, useRef, useState } from 'react';
import { 
  AlertCircle, Bell, CheckCircle2, ChevronDown, ChevronUp, 
  Info, TriangleAlert, X, Sparkles, Megaphone, ShieldAlert, 
  Check, Archive, MailOpen, AlertOctagon 
} from 'lucide-react';
import { toCompactToastCopy } from './format';
import type { AppNotification, NoticeType } from './types';
import { combineNotificationFeeds, useNotifications } from './NotificationProvider';
import { getToastAutoHideMs } from './toastTiming';

// Premium Visual Theme helper for simplified notifications and notice categories
const getNoticeStyles = (item: AppNotification, isDarkUi: boolean) => {
  const isNotice = item.notificationType === 'notice';
  const type = item.noticeType;

  if (isNotice) {
    if (type === 'changelog') {
      return {
        bg: isDarkUi ? 'bg-teal-950/20 hover:bg-teal-950/30' : 'bg-teal-50/50 hover:bg-teal-50',
        border: isDarkUi ? 'border-teal-500/20 hover:border-teal-500/40' : 'border-teal-200',
        text: isDarkUi ? 'text-teal-200' : 'text-teal-900',
        badgeBg: isDarkUi ? 'bg-teal-500/10 text-teal-300 border-teal-500/20' : 'bg-teal-100 text-teal-800 border-teal-200',
        glow: 'shadow-[0_0_15px_rgba(20,184,166,0.05)]',
        accentColor: 'bg-teal-400 shadow-[0_0_10px_#2dd4bf]',
        label: 'Changelog'
      };
    }
    if (type === 'important') {
      return {
        bg: isDarkUi ? 'bg-rose-950/20 hover:bg-rose-950/30' : 'bg-rose-50/50 hover:bg-rose-50',
        border: isDarkUi ? 'border-rose-500/25 hover:border-rose-500/50' : 'border-rose-200',
        text: isDarkUi ? 'text-rose-200' : 'text-rose-900',
        badgeBg: isDarkUi ? 'bg-rose-500/10 text-rose-300 border-rose-500/20' : 'bg-rose-100 text-rose-800 border-rose-200',
        glow: 'shadow-[0_0_15px_rgba(244,63,94,0.07)]',
        accentColor: 'bg-rose-500 shadow-[0_0_10px_#f43f5e]',
        label: 'Important'
      };
    }
    // general admin announcements
    return {
      bg: isDarkUi ? 'bg-indigo-950/25 hover:bg-indigo-950/35' : 'bg-indigo-50/50 hover:bg-indigo-50',
      border: isDarkUi ? 'border-indigo-500/20 hover:border-indigo-500/45' : 'border-indigo-200',
      text: isDarkUi ? 'text-indigo-200' : 'text-indigo-900',
      badgeBg: isDarkUi ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20' : 'bg-indigo-100 text-indigo-800 border-indigo-200',
      glow: 'shadow-[0_0_15px_rgba(99,102,241,0.05)]',
      accentColor: 'bg-indigo-400 shadow-[0_0_10px_#818cf8]',
      label: 'Announcement'
    };
  }

  // Standard alerts
  const isErr = item.severity === 'error' || item.severity === 'critical';
  const isWarn = item.severity === 'warning';
  
  if (isErr) {
    return {
      bg: isDarkUi ? 'bg-rose-950/15 hover:bg-rose-950/25' : 'bg-red-50/50 hover:bg-red-50',
      border: isDarkUi ? 'border-rose-900/40 hover:border-rose-900/60' : 'border-red-150',
      text: isDarkUi ? 'text-rose-200' : 'text-red-900',
      badgeBg: isDarkUi ? 'bg-rose-500/5 text-rose-300 border-rose-500/10' : 'bg-red-100/60 text-red-800 border-red-200',
      glow: 'shadow-none',
      accentColor: 'bg-rose-500 shadow-[0_0_8px_#f43f5e]',
      label: 'System Alert'
    };
  }

  if (isWarn) {
    return {
      bg: isDarkUi ? 'bg-amber-950/10 hover:bg-amber-950/20' : 'bg-amber-50/40 hover:bg-amber-50',
      border: isDarkUi ? 'border-amber-900/30 hover:border-amber-900/50' : 'border-amber-150',
      text: isDarkUi ? 'text-amber-200' : 'text-amber-900',
      badgeBg: isDarkUi ? 'bg-amber-500/5 text-amber-300 border-amber-500/10' : 'bg-amber-100/60 text-amber-800 border-amber-200',
      glow: 'shadow-none',
      accentColor: 'bg-amber-500 shadow-[0_0_8px_#f59e0b]',
      label: 'Warning'
    };
  }

  return {
    bg: isDarkUi ? 'bg-slate-900/40 hover:bg-slate-900/60' : 'bg-slate-50/40 hover:bg-slate-50',
    border: isDarkUi ? 'border-slate-800/60 hover:border-slate-800' : 'border-slate-200',
    text: isDarkUi ? 'text-slate-200' : 'text-slate-900',
    badgeBg: isDarkUi ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-800',
    glow: 'shadow-none',
    accentColor: 'bg-cyan-500 shadow-[0_0_8px_#06b6d4]',
    label: 'Update'
  };
};

const readDarkTheme = (): boolean => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  return (
    document.body.classList.contains('theme-dark') ||
    document.documentElement.classList.contains('theme-dark') ||
    document.documentElement.classList.contains('vf-theme-dark')
  );
};

const readSettingsPanelOpen = (): boolean => {
  if (typeof document === 'undefined') return false;
  return document.documentElement.getAttribute('data-vf-settings-open') === 'true';
};

const resolveToastRightOffset = (): string => {
  if (window.innerWidth < 768) return '0.5rem';
  if (!readSettingsPanelOpen()) return '1rem';
  return 'calc(min(28rem, 96vw) + 1rem)';
};

const resolveToastTopOffset = (): string => {
  if (window.innerWidth < 768) {
    return 'calc(0.75rem + env(safe-area-inset-top))';
  }
  return '1rem';
};

const CustomItemIcon: React.FC<{ item: AppNotification; className?: string }> = ({ item, className }) => {
  const isNotice = item.notificationType === 'notice';
  const type = item.noticeType;

  if (isNotice) {
    if (type === 'changelog') return <Sparkles size={15} className={`text-teal-400 ${className || ''}`} />;
    if (type === 'important') return <ShieldAlert size={15} className={`text-rose-500 ${className || ''}`} />;
    return <Megaphone size={15} className={`text-indigo-400 ${className || ''}`} />;
  }

  if (item.severity === 'error' || item.severity === 'critical') {
    return <AlertOctagon size={15} className={`text-rose-500 ${className || ''}`} />;
  }
  if (item.severity === 'warning') {
    return <TriangleAlert size={15} className={`text-amber-500 ${className || ''}`} />;
  }
  return <Bell size={15} className={`text-slate-400 ${className || ''}`} />;
};

// redesigned Premium Toast notifications
const ToastItem: React.FC<{ item: AppNotification; isDarkUi: boolean }> = ({ item, isDarkUi }) => {
  const { hideToast, markRead, remove, runAction, setCenterOpen } = useNotifications();
  const durationMs = getToastAutoHideMs(item);
  const compactCopy = useMemo(() => toCompactToastCopy(item.title, item.message), [item.message, item.title]);
  const isTruncated = compactCopy.message !== item.message || compactCopy.title !== item.title;

  useEffect(() => {
    if (durationMs <= 0) return;
    const timer = window.setTimeout(() => {
      hideToast(item.id);
      markRead(item.id);
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [durationMs, hideToast, item.id, markRead]);

  const styles = getNoticeStyles(item, isDarkUi);

  return (
    <div
      data-testid="notification-toast"
      className={`pointer-events-auto w-full max-w-[22rem] rounded-2xl border p-3.5 shadow-[0_8px_32px_rgba(0,0,0,0.4)] backdrop-blur-md transition-all duration-300 ${styles.bg} ${styles.border} ${styles.text} ${styles.glow} animate-in slide-in-from-right-10 duration-200`}
      role="status"
      aria-live={item.severity === 'critical' || item.severity === 'error' ? 'assertive' : 'polite'}
    >
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 flex shrink-0 h-7 w-7 items-center justify-center rounded-xl bg-black/20 border border-white/5">
          <CustomItemIcon item={item} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-black uppercase tracking-wider text-white/95">
              {compactCopy.title}
            </span>
            <span className={`rounded px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider border ${styles.badgeBg}`}>
              {styles.label}
            </span>
          </div>
          <p className="mt-1 truncate text-xs leading-relaxed opacity-85">{compactCopy.message}</p>
          <div className="mt-2.5 flex items-center gap-2">
            {(isTruncated || item.details) && (
              <button
                type="button"
                onClick={() => setCenterOpen(true)}
                className={`rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-bold text-white transition-colors bg-white/5 hover:bg-white/10`}
              >
                View details
              </button>
            )}
            {item.action && (
              <button
                type="button"
                onClick={() => {
                  runAction(item.action);
                  markRead(item.id);
                }}
                className={`rounded-lg border border-cyan-500/20 px-2.5 py-1 text-[10px] font-bold text-cyan-400 bg-cyan-500/10 hover:bg-cyan-500/25 transition-colors`}
              >
                {item.action.label}
              </button>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            hideToast(item.id);
            markRead(item.id);
            if (!item.sticky) remove(item.id);
          }}
          className={`rounded-lg p-1 opacity-70 hover:opacity-100 hover:bg-white/10 transition-all`}
          aria-label="Dismiss notification"
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
};

// redesigned Persistent drawer items with high premium visual hierarchy
const CenterItem: React.FC<{ item: AppNotification; isDarkUi: boolean }> = ({ item, isDarkUi }) => {
  const { markRead, remove, runAction } = useNotifications();
  const [expanded, setExpanded] = useState(false);
  const compactCopy = useMemo(() => toCompactToastCopy(item.title, item.message), [item.message, item.title]);
  const timeLabel = useMemo(
    () => new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    [item.createdAt]
  );

  const styles = getNoticeStyles(item, isDarkUi);

  return (
    <div
      className={`relative group rounded-2xl border pl-4 pr-3.5 py-3 transition-all duration-300 ${styles.bg} ${styles.border} ${styles.glow} ${item.readAt ? 'opacity-65 hover:opacity-85' : ''}`}
    >
      {/* glowing vertical indicator */}
      <div
        className={`absolute left-0 top-3 bottom-3 w-[3px] rounded-r-lg transition-all duration-300 ${
          !item.readAt ? 'scale-y-100 opacity-100' : 'scale-y-50 opacity-10'
        } ${styles.accentColor}`}
      />

      <div className="flex items-center gap-2.5">
        <div className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-xl bg-black/35 border border-white/5 shadow-inner">
          <CustomItemIcon item={item} />
        </div>
        
        <button
          type="button"
          onClick={() => {
            setExpanded((prev) => !prev);
            if (!item.readAt) markRead(item.id);
          }}
          className="min-w-0 flex-1 text-left select-text cursor-pointer"
          aria-expanded={expanded}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-black uppercase tracking-wider text-white/95">{compactCopy.title}</span>
            <span className={`rounded-md px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider border ${styles.badgeBg}`}>
              {styles.label}
            </span>
            {item.sticky && (
              <span className="rounded bg-rose-500/10 border border-rose-500/20 px-1 text-[7px] font-black text-rose-400 uppercase tracking-widest">
                Sticky
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed opacity-80 font-sans line-clamp-1">{compactCopy.message}</p>
        </button>

        {!item.readAt && (
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee] animate-pulse" title="Unread" />
        )}
        <span className="shrink-0 text-[10px] font-semibold opacity-50 font-mono tracking-wide">{timeLabel}</span>
        
        <div className="flex items-center gap-1 shrink-0 ml-1.5">
          <button
            type="button"
            onClick={() => remove(item.id)}
            className="rounded-lg p-1.5 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-white/10 text-white/50 hover:text-white transition-all duration-200"
            aria-label="Remove notification"
          >
            <X size={12} />
          </button>
          <button
            type="button"
            onClick={() => {
              setExpanded((prev) => !prev);
              if (!item.readAt) markRead(item.id);
            }}
            className="rounded-lg p-1.5 hover:bg-white/10 text-white/50 hover:text-white transition-all duration-200"
            aria-label={expanded ? 'Collapse' : 'Expand'}
          >
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3.5 space-y-3.5 pl-9.5 border-l border-white/5 ml-3.5 animate-in fade-in slide-in-from-top-1 duration-200">
          <p className="text-[12px] opacity-90 leading-relaxed font-sans text-white/90 select-text whitespace-pre-wrap">{item.message}</p>
          {item.details && (
            <div className={`rounded-xl border p-3 ${isDarkUi ? 'border-white/5 bg-black/20' : 'border-slate-200 bg-slate-100'}`}>
              <span className="text-[9px] font-black uppercase tracking-widest opacity-60">Diagnostic Logs</span>
              <pre className="mt-1.5 overflow-x-auto text-[10px] font-mono opacity-85 leading-normal scrollbar-none whitespace-pre-wrap select-text">{item.details}</pre>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {!item.readAt && (
              <button
                type="button"
                onClick={() => markRead(item.id)}
                className="rounded-lg border border-cyan-500/20 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-cyan-400 bg-cyan-500/10 hover:bg-cyan-500/25 transition-all shadow-[0_0_12px_rgba(6,182,212,0.06)]"
              >
                Mark as read
              </button>
            )}
            {item.action && (
              <button
                type="button"
                onClick={() => {
                  runAction(item.action);
                  markRead(item.id);
                }}
                className="rounded-lg border border-indigo-500/20 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/25 transition-all shadow-[0_0_12px_rgba(99,102,241,0.06)]"
              >
                {item.action.label}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const NotificationUI: React.FC = () => {
  const [isMounted, setIsMounted] = useState(false);
  // Redesigned: simplified tabs to reflect 'unread', 'read' and 'notice' only
  const [activeTab, setActiveTab] = useState<'unread' | 'read' | 'notices'>('unread');
  const [isDarkUi, setIsDarkUi] = useState<boolean>(false);
  const [toastRightOffset, setToastRightOffset] = useState<string>('1rem');
  const [toastTopOffset, setToastTopOffset] = useState<string>('1rem');
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(false);
  const [isClearAllConfirmOpen, setIsClearAllConfirmOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const {
    notifications,
    toastNotifications,
    unreadCount,
    isCenterOpen,
    setCenterOpen,
    clearAll,
  } = useNotifications();

  const notificationFeed = useMemo(
    () => combineNotificationFeeds(notifications, toastNotifications),
    [notifications, toastNotifications]
  );

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    const syncUiState = () => {
      setIsDarkUi(readDarkTheme());
      setIsCompactViewport(window.innerWidth < 768);
      setToastRightOffset(resolveToastRightOffset());
      setToastTopOffset(resolveToastTopOffset());
    };

    syncUiState();
    window.addEventListener('resize', syncUiState);
    return () => window.removeEventListener('resize', syncUiState);
  }, []);

  // curated list forPersistent display
  const curatedFeed = useMemo(() => {
    return notificationFeed.filter((item) => {
      const msg = (item.message || '').toLowerCase();
      const title = (item.title || '').toLowerCase();
      return !(
        msg.includes('auto-saved') ||
        title.includes('auto-saved') ||
        msg.includes('reference audio saved') ||
        msg.includes('initializing a new novel')
      );
    });
  }, [notificationFeed]);

  // Tab Filtering based exactly on read, unread, notices
  const centerItems = useMemo(() => {
    if (activeTab === 'unread') {
      return curatedFeed.filter((item) => !item.readAt);
    }
    if (activeTab === 'read') {
      return curatedFeed.filter((item) => item.readAt !== null);
    }
    // notices (changelog, announcements, important)
    return curatedFeed.filter((item) => item.notificationType === 'notice');
  }, [activeTab, curatedFeed]);

  // count of unread items specifically for badge indicator
  const unreadNoticesCount = useMemo(() => {
    return curatedFeed.filter((item) => item.notificationType === 'notice' && !item.readAt).length;
  }, [curatedFeed]);

  const toastItems = useMemo(
    () =>
      toastNotifications
        .filter((item) => item.status === 'active' && item.channel === 'toast' && item.toastVisible)
        .slice(0, 2),
    [toastNotifications]
  );

  useEffect(() => {
    const syncThemeAndLayout = () => {
      setIsDarkUi(readDarkTheme());
      setToastRightOffset(resolveToastRightOffset());
      setToastTopOffset(resolveToastTopOffset());
    };
    syncThemeAndLayout();

    if (typeof document === 'undefined') return undefined;
    const observer = new MutationObserver(syncThemeAndLayout);
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-vf-settings-open'],
    });
    window.addEventListener('resize', syncThemeAndLayout);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', syncThemeAndLayout);
    };
  }, []);

  useEffect(() => {
    if (!isCenterOpen) return;
    const panel = panelRef.current;
    if (!panel) return;
    const focusables = panel.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    focusables[0]?.focus();
  }, [isCenterOpen]);

  useEffect(() => {
    if (!isCenterOpen || notificationFeed.length === 0) {
      setIsClearAllConfirmOpen(false);
    }
  }, [isCenterOpen, notificationFeed.length]);

  useEffect(() => {
    if (!isCenterOpen) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setCenterOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((node) => !node.hasAttribute('disabled'));
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey && active === first) {
        last.focus();
        event.preventDefault();
      } else if (!event.shiftKey && active === last) {
        first.focus();
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCenterOpen, setCenterOpen]);

  return isMounted ? (
    <>
      {/* Toast Notification Container */}
      <div data-testid="notification-root" className="pointer-events-none fixed inset-0 z-[115]">
        <div
          className="pointer-events-none fixed inset-x-2 flex max-h-[50vh] w-[calc(100vw-1rem)] flex-col items-stretch gap-2.5 overflow-y-auto pr-1 md:inset-x-auto md:top-4 md:w-fit md:items-end"
          style={{
            top: isCompactViewport ? 'auto' : toastTopOffset,
            right: isCompactViewport ? '0.5rem' : toastRightOffset,
            bottom: isCompactViewport ? 'calc(env(safe-area-inset-bottom, 0px) + 0.75rem)' : undefined,
            width: isCompactViewport ? 'calc(100vw - 1rem)' : undefined,
          }}
        >
          {toastItems.map((item) => (
            <ToastItem key={item.id} item={item} isDarkUi={isDarkUi} />
          ))}
        </div>
      </div>

      {/* Persistent Slider overlay */}
      {isCenterOpen && (
        <div className="fixed inset-0 z-[116] flex justify-end bg-black/40 backdrop-blur-[4px] animate-in fade-in duration-300">
          <button
            type="button"
            onClick={() => setCenterOpen(false)}
            className="flex-1 cursor-default outline-none bg-transparent"
            aria-label="Dismiss notifications panel"
          />
          <div
            ref={panelRef}
            data-testid="notification-center"
            className={`h-full w-full max-w-md border-l shadow-[0_0_60px_rgba(0,0,0,0.85)] backdrop-blur-2xl transition-all duration-300 bg-[#030914]/90 border-white/5 text-slate-100 flex flex-col`}
            role="dialog"
            aria-modal="true"
            aria-label="Notification center"
          >
            {/* Header section with glassmorphism */}
            <div className={`flex items-center justify-between border-b px-5 py-4 border-white/5 bg-white/[0.02]`}>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                  <Bell size={16} className={unreadCount > 0 ? 'animate-pulse' : ''} />
                </div>
                <div>
                  <h2 className="text-xs font-black tracking-widest uppercase text-white/95">
                    Notification Center
                  </h2>
                  <p className="text-[10px] opacity-40 uppercase tracking-widest mt-0.5">Streamlined updates</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <span className="rounded-full bg-cyan-400 shadow-[0_0_10px_#22d3ee] px-2.5 py-0.5 text-[9px] font-black text-slate-950">
                    {unreadCount} UNREAD
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setCenterOpen(false)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-white/5 hover:text-white transition-all border border-white/5 hover:border-white/10"
                  aria-label="Close notifications"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Curated simplified tabs based exactly on: read, unread, notices */}
            <div className="flex items-center gap-2 border-b px-4 py-3 border-white/5 bg-white/[0.01]">
              <div className="flex-1 flex items-center gap-1.5 bg-black/35 p-1 rounded-xl border border-white/5">
                {(['unread', 'read', 'notices'] as const).map((tab) => {
                  const isActive = activeTab === tab;
                  const label = tab === 'unread' ? 'Unread' : tab === 'read' ? 'Read' : 'Notices';
                  const count = tab === 'unread' 
                    ? curatedFeed.filter(n => !n.readAt).length 
                    : tab === 'notices' 
                    ? unreadNoticesCount 
                    : 0;

                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-[10px] font-black uppercase tracking-wider transition-all duration-200 ${
                        isActive
                          ? 'bg-white/10 text-white shadow-sm border border-white/5'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.02] border border-transparent'
                      }`}
                    >
                      {tab === 'unread' && <MailOpen size={11} />}
                      {tab === 'read' && <Archive size={11} />}
                      {tab === 'notices' && <Sparkles size={11} />}
                      <span>{label}</span>
                      {count > 0 && (
                        <span className={`h-4 min-w-[16px] px-1 flex items-center justify-center rounded-full text-[8px] font-black bg-cyan-500 text-slate-950 shadow-[0_0_8px_rgba(34,211,238,0.3)]`}>
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (notificationFeed.length === 0) return;
                  setIsClearAllConfirmOpen(true);
                }}
                disabled={notificationFeed.length === 0}
                className="rounded-xl border border-rose-500/20 text-rose-400 bg-rose-500/5 hover:bg-rose-500/10 px-3 py-2 text-[10px] font-black uppercase tracking-wider transition-all disabled:opacity-30"
              >
                Clear
              </button>
            </div>

            {/* Flush Confirm block */}
            {isClearAllConfirmOpen && (
              <div className="mx-4 mt-3 rounded-2xl border p-4 shadow-[0_8px_32px_rgba(0,0,0,0.5)] border-rose-500/20 bg-rose-950/15 text-rose-100 animate-in slide-in-from-top-3 duration-250">
                <p className="text-xs font-black uppercase tracking-widest text-white/90">Flush all logs?</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                  This permanently discards active and archived notifications from your current session logs.
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsClearAllConfirmOpen(false)}
                    className="rounded-lg border border-white/5 hover:border-white/10 text-slate-300 hover:text-white px-3 py-1.5 text-[10px] font-bold uppercase bg-white/5 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearAll();
                      setIsClearAllConfirmOpen(false);
                    }}
                    className="rounded-lg px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-950 bg-rose-400 hover:bg-rose-300 shadow-sm transition-all duration-150"
                  >
                    Clear now
                  </button>
                </div>
              </div>
            )}

            {/* Scrollable list area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 studio-scrollbar bg-black/10">
              {centerItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/5 py-14 px-6 text-center bg-white/[0.01] shadow-inner">
                  <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border mb-4 shadow-md border-cyan-500/20 bg-cyan-950/10 text-cyan-400">
                    <div className="absolute inset-0 rounded-2xl bg-current opacity-10 animate-ping" />
                    <CheckCircle2 size={24} />
                  </div>
                  <h3 className="text-xs font-black tracking-widest uppercase text-white/95">
                    Feed is Empty
                  </h3>
                  <p className="mt-2 max-w-[220px] text-[11px] leading-relaxed text-slate-400">
                    {activeTab === 'unread' 
                      ? "You've caught up with all of your system updates and quota alerts."
                      : activeTab === 'read'
                      ? "No read history available yet."
                      : "No administrative notices or product changelogs broadcasted."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {centerItems.map((item) => (
                    <CenterItem key={item.id} item={item} isDarkUi={isDarkUi} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  ) : null;
};
