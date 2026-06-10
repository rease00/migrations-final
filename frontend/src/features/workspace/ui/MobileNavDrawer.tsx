import React, { useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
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
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!isPhone || !isMobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsMobileMenuOpen(false); };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', handleKey);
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
            className="fixed inset-0 bg-black z-50 pointer-events-auto cursor-pointer"
          />
          <motion.aside
            initial={prefersReducedMotion ? { opacity: 0 } : { x: "-100%" }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { x: "-100%" }}
            transition={prefersReducedMotion ? { duration: 0.1 } : { type: "spring", bounce: 0, duration: 0.35 }}
            className="vf-mobile-drawer fixed top-0 left-0 h-full w-[min(85vw,20rem)] bg-[color:var(--vf-surface)] border-r border-[color:var(--vf-border)] z-50 flex flex-col p-5 text-[color:var(--vf-text)]"
          >
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-2">
                <img src="/brand-logo.svg" alt="V FLOW AI logo" className="h-5 w-5 object-contain" width={20} height={20} loading="eager" fetchPriority="high" decoding="async" />
                <span className="font-bold text-sm tracking-wider text-[color:var(--vf-accent-primary)]">V FLOW AI</span>
              </div>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1 rounded-lg text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition"
              >
                <X size={18} />
              </button>
            </div>

            <nav className="flex flex-col gap-2 flex-1">
              {([
                { id: Tab.STUDIO, icon: Mic, label: "Studio Dashboard", route: "/app/studio" },
                { id: Tab.VOICE_CLONING, icon: Mic2, label: "Voice Library", route: "/app/voices" },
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
                    className={`flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-semibold transition cursor-pointer ${
                      isCurrent
                        ? "bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border border-[color:var(--vf-accent-primary)]/30"
                        : "text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)]"
                    }`}
                  >
                    <item.icon className="h-5 w-5" />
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
                  className={`flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    activeTab === Tab.ADMIN
                      ? "bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border border-[color:var(--vf-accent-primary)]/30"
                      : "text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)]"
                  }`}
                >
                  <Lock className="h-5 w-5" />
                  <span>Admin Console</span>
                </button>
              )}
            </nav>

            <div className="border-t border-[color:var(--vf-border)]/40 pt-4 flex flex-col gap-2.5 mt-auto">
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  void router.push("/app/novel");
                }}
                className="flex items-center justify-between px-4 py-3 rounded-xl text-sm font-bold bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border border-[color:var(--vf-accent-primary)]/30 group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <BookOpen size={16} className="text-[color:var(--vf-accent-secondary)]" />
                  <span>Novels Platform</span>
                </div>
                <ArrowLeftRight size={14} className="text-[color:var(--vf-accent-secondary)]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setShowSettings(true);
                }}
                className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition cursor-pointer"
              >
                <Settings className="h-5 w-5" />
                <span>Workspace Settings</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  void router.push("/app/profile");
                }}
                className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition cursor-pointer"
              >
                <User className="h-5 w-5" />
                <span>Account Profile</span>
              </button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
