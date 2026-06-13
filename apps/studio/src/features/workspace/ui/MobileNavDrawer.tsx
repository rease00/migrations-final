import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Mic, Mic2, Lock, BookOpen, ArrowLeftRight, Settings, User } from 'lucide-react';
import { WorkspaceTab as Tab } from '@/features/workspace/model/tabs';

interface MobileNavDrawerProps {
  isPhone: boolean;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (open: boolean) => void;
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
  hasAdminConsoleAccess: boolean;
  router: {
    push: (url: string) => void;
    replace: (url: string) => void;
  };
  setShowSettings: (show: boolean) => void;
}

export const MobileNavDrawer: React.FC<MobileNavDrawerProps> = ({
  isPhone,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  activeTab,
  setActiveTab,
  hasAdminConsoleAccess,
  router,
  setShowSettings,
}) => {
  useEffect(() => {
    if (!isPhone || !isMobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsMobileMenuOpen(false); };
    const handleFocusTrap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const drawer = document.querySelector('.vf-mobile-drawer');
      if (!drawer) return;
      const focusable = drawer.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('keydown', handleFocusTrap);
    // Focus the close button on open
    const closeBtn = document.querySelector('.vf-mobile-drawer button');
    if (closeBtn instanceof HTMLElement) {
      closeBtn.focus();
    }
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('keydown', handleFocusTrap);
    };
  }, [isPhone, isMobileMenuOpen, setIsMobileMenuOpen]);

  return (
    <AnimatePresence>
      {isPhone && isMobileMenuOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/60 z-50 pointer-events-auto cursor-pointer"
          />
          <motion.aside
            initial={{ x: "-100%" }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "spring", bounce: 0, duration: 0.35 }}
            className="vf-mobile-drawer fixed top-0 left-0 h-full w-[min(80vw,17rem)] bg-gradient-to-b from-[color:var(--vf-surface)] to-[color:var(--vf-surface-soft)] border-r border-[color:var(--vf-border)]/50 z-50 flex flex-col p-2.5 text-[color:var(--vf-text)] shadow-2xl shadow-black/30"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1">
                <img src="/brand-logo.svg" alt="V FLOW AI logo" className="h-3.5 w-3.5 object-contain" width={14} height={14} loading="eager" fetchPriority="high" decoding="async" />
                <span className="font-bold text-[10px] tracking-[0.15em] text-[color:var(--vf-accent-primary)]">V FLOW AI</span>
              </div>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="min-h-[28px] min-w-[28px] p-1 rounded-lg text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface-soft)] transition-all duration-200 flex items-center justify-center active:scale-90"
                aria-label="Close navigation menu"
              >
                <X size={14} />
              </button>
            </div>

            <nav className="flex flex-col gap-0.5 flex-1">
              {([
                { id: Tab.STUDIO, icon: Mic, label: "Studio", route: "/app/studio" },
                { id: Tab.VOICE_CLONING, icon: Mic2, label: "Voices", route: "/app/voices" },
              ] as const).map((item) => {
                const isCurrent = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setIsMobileMenuOpen(false);
                      void router.push(item.route);
                    }}
                    className={`flex items-center gap-2 px-2.5 min-h-[30px] rounded-lg text-xs font-medium transition-all duration-200 cursor-pointer ${
                      isCurrent
                        ? "bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border border-[color:var(--vf-accent-primary)]/20 shadow-[inset_2px_0_0_0] shadow-[color:var(--vf-accent-primary)]"
                        : "text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-white/[0.06] active:bg-white/[0.03]"
                    }`}
                  >
                    <item.icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              {hasAdminConsoleAccess && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab(Tab.ADMIN);
                    setIsMobileMenuOpen(false);
                    void router.push('/app/admin');
                  }}
                  className={`flex items-center gap-2 px-2.5 min-h-[30px] rounded-lg text-xs font-medium transition-all duration-200 cursor-pointer ${
                    activeTab === Tab.ADMIN
                      ? "bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border border-[color:var(--vf-accent-primary)]/20 shadow-[inset_2px_0_0_0] shadow-[color:var(--vf-accent-primary)]"
                      : "text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-white/[0.06] active:bg-white/[0.03]"
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Admin</span>
                </button>
              )}
            </nav>

            <div className="border-t border-[color:var(--vf-border)]/20 pt-2.5 flex flex-col gap-1 mt-auto">
              <a
                href={import.meta.env.VITE_NOVEL_APP_URL || 'https://novel.v-flow-ai.com'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border border-[color:var(--vf-accent-primary)]/20 group cursor-pointer hover:bg-[color:var(--vf-accent-primary-soft)]/80 transition-all duration-200"
              >
                <div className="flex items-center gap-2">
                  <BookOpen size={12} className="text-[color:var(--vf-accent-secondary)]" />
                  <span>Novels</span>
                </div>
                <ArrowLeftRight size={10} className="text-[color:var(--vf-accent-secondary)]" />
              </a>

              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setShowSettings(true);
                }}
                className="flex items-center gap-2 px-2.5 min-h-[30px] rounded-lg text-xs text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-white/[0.06] active:bg-white/[0.03] transition-all duration-200 cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Settings</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  void router.push("/app/profile");
                }}
                className="flex items-center gap-2 px-2.5 min-h-[30px] rounded-lg text-xs text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-white/[0.06] active:bg-white/[0.03] transition-all duration-200 cursor-pointer"
              >
                <User className="h-3.5 w-3.5" />
                <span>Profile</span>
              </button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
