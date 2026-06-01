import React, { useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Sparkles, X, Mic, Mic2, Lock, BookOpen, ArrowLeftRight, Settings, User } from 'lucide-react';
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
            className="fixed inset-0 bg-black/60 z-50 pointer-events-auto cursor-pointer"
          />
          <motion.aside
            initial={prefersReducedMotion ? { opacity: 0 } : { x: "-100%" }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { x: "-100%" }}
            transition={prefersReducedMotion ? { duration: 0.1 } : { type: "spring", bounce: 0, duration: 0.35 }}
            className="fixed top-0 left-0 h-full w-64 bg-[color:var(--vf-surface)] border-r border-[color:var(--vf-border)]/40 z-50 flex flex-col p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-2">
                <img src="/brand-logo.svg" alt="VFlow Studio Logo" className="h-5 w-5 object-contain" />
                <span className="font-bold text-sm tracking-wider bg-gradient-to-r from-cyan-400 to-indigo-300 bg-clip-text text-transparent">VFlow Studio</span>
              </div>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1 rounded-lg hover:bg-white/5 text-slate-400 hover:text-white transition"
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
                    className={`flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                      isCurrent
                        ? "bg-gradient-to-r from-cyan-500/20 to-indigo-500/10 text-cyan-400 border border-cyan-500/25 shadow-md"
                        : "text-slate-300 hover:bg-white/5 hover:text-white"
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
                  className={`flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                    activeTab === Tab.ADMIN
                      ? "bg-gradient-to-r from-purple-500/20 to-indigo-500/10 text-purple-400 border border-purple-500/25"
                      : "text-slate-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <Lock className="h-5 w-5" />
                  <span>Admin Console</span>
                </button>
              )}
            </nav>

            <div className="border-t border-white/5 pt-4 flex flex-col gap-2.5 mt-auto">
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  void router.push("/app/library");
                }}
                className="flex items-center justify-between px-4 py-3 rounded-xl text-sm font-bold bg-gradient-to-r from-violet-600/20 via-indigo-600/15 to-transparent text-violet-300 border border-violet-500/20 hover:border-violet-400/40 hover:from-violet-600/30 transition-all shadow-[0_0_12px_rgba(139,92,246,0.1)] group cursor-pointer animate-fade-in"
              >
                <div className="flex items-center gap-3">
                  <BookOpen size={16} className="text-violet-400 group-hover:scale-110 transition-transform" />
                  <span>Novels Platform</span>
                </div>
                <ArrowLeftRight size={14} className="text-violet-400 animate-pulse group-hover:rotate-180 transition-transform duration-500" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setShowSettings(true);
                }}
                className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-slate-300 hover:bg-white/5 transition-all cursor-pointer"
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
                className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-slate-300 hover:bg-white/5 transition-all cursor-pointer"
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
