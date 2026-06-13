import React from 'react';
import { motion } from 'motion/react';
import { Mic, Coins, Mic2, Lock, BookOpen, ArrowLeftRight, Settings, User } from 'lucide-react';
import { WorkspaceTab as Tab } from '@/features/workspace/model/tabs';

interface SidebarRailProps {
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
  hasAdminConsoleAccess: boolean;
  router: {
    push: (url: string) => void;
    replace: (url: string) => void;
  };
  setShowSettings: (show: boolean) => void;
}

export const SidebarRail: React.FC<SidebarRailProps> = ({
  activeTab,
  setActiveTab,
  hasAdminConsoleAccess,
  router,
  setShowSettings,
}) => {
  return (
    <aside className="hidden md:flex w-16 shrink-0 h-full bg-gradient-to-b from-[color:var(--vf-bg)] to-[color:var(--vf-surface-2)] border-r border-[color:var(--vf-border)]/60 flex-col items-center pt-4 pb-3 z-20 shadow-[2px_0_12px_rgba(0,0,0,0.15)] backdrop-blur-sm">
      <div className="flex flex-col items-center gap-3 flex-1">
        {([
          { id: Tab.STUDIO, icon: Mic, label: "Studio", route: "/app/studio" },
          { id: Tab.BILLING, icon: Coins, label: "Billing", route: "/app/billing" },
          { id: Tab.VOICE_CLONING, icon: Mic2, label: "Voices", route: "/app/voices" },
        ] as const).map((item) => {
          const isCurrent = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (!isCurrent) {
                  setActiveTab(item.id);
                  void router.push(item.route);
                }
              }}
              className={`relative flex flex-col items-center justify-center h-12 w-12 rounded-xl transition-all duration-300 cursor-pointer ${
                isCurrent
                  ? "bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] shadow-[0_0_12px_var(--vf-accent-primary-glow)]"
                  : "text-[color:var(--vf-text-muted)] hover:bg-white/[0.06] hover:text-[color:var(--vf-text)] active:scale-95"
              }`}
              aria-current={isCurrent ? 'page' : undefined}
              title={item.label}
            >
              <item.icon className={`h-5 w-5 transition-transform duration-300 ${isCurrent ? 'scale-110 drop-shadow-[0_0_6px_var(--vf-accent-primary-glow)]' : ''}`} />
              <span className="text-[9px] font-semibold leading-tight mt-0.5 tracking-wide opacity-70 group-hover:opacity-100 transition-opacity">{item.label}</span>
              {isCurrent && (
                <motion.div
                  layoutId="v1WsRailActive"
                  className="absolute left-0 w-1.5 h-6 bg-[color:var(--vf-accent-primary)] rounded-r-lg shadow-[0_0_10px_var(--vf-accent-primary-glow)]"
                  transition={{ type: "spring", stiffness: 320, damping: 25 }}
                />
              )}
            </button>
          );
        })}

        {/* Admin console button if allowed */}
        {hasAdminConsoleAccess && (
          <button
            type="button"
            onClick={() => {
              if (activeTab !== Tab.ADMIN) {
                setActiveTab(Tab.ADMIN);
                void router.push('/app/admin');
              }
            }}
            className={`relative flex flex-col items-center justify-center h-12 w-12 rounded-xl transition-all cursor-pointer ${
              activeTab === Tab.ADMIN
                ? "bg-gradient-to-b from-purple-500/20 to-indigo-500/10 text-purple-400 border border-purple-500/25 shadow-[0_0_12px_rgba(168,85,247,0.15)]"
                : "text-[color:var(--vf-text-muted)] hover:bg-white/[0.06] hover:text-[color:var(--vf-text)]"
            }`}
            title="Admin"
          >
            <Lock className="h-5 w-5" />
            <span className="text-[9px] font-semibold leading-tight mt-0.5 tracking-wide opacity-70 group-hover:opacity-100 transition-opacity">Admin</span>
            {activeTab === Tab.ADMIN && (
              <motion.div
                layoutId="v1WsRailActive"
                className="absolute left-0 w-0.5 h-6 bg-purple-400 rounded-r"
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
              />
            )}
          </button>
        )}
      </div>

      {/* Novel App — external link to separate deployment */}
      <div className="w-full flex flex-col items-center gap-2.5 my-4 py-3 border-t border-b border-[color:var(--vf-border)]/40">
        <span className="text-[8px] font-bold tracking-wider text-[color:var(--vf-text-muted)] uppercase">Switch App</span>
        <div className="flex flex-col gap-2">
          <a
            href={import.meta.env.VITE_NOVEL_APP_URL || 'https://novel.v-flow-ai.com'}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative flex flex-col items-center justify-center h-12 w-12 rounded-xl transition-all duration-300 bg-gradient-to-b from-violet-600/20 to-indigo-600/10 text-violet-300 border border-violet-500/20 hover:border-violet-400/40 hover:scale-105 active:scale-95 shadow-[0_0_15px_rgba(139,92,246,0.15)] cursor-pointer"
            title="Switch to Novels Platform (opens in new tab)"
          >
            <BookOpen size={16} className="transition-transform duration-300 group-hover:scale-110 group-hover:translate-y-[-2px]" />
            <ArrowLeftRight size={10} className="absolute bottom-1 text-violet-400 animate-pulse group-hover:rotate-180 transition-transform duration-500" />
            <span className="text-[8px] mt-0.5 font-black uppercase tracking-wider text-violet-300/80">Novels</span>
          </a>
        </div>
      </div>

      {/* Bottom actions (Settings + Profile) */}
      <div className="flex flex-col items-center gap-2 mt-auto">
        <button
          type="button"
          onClick={() => {
            setShowSettings(true);
          }}
          className="flex flex-col items-center justify-center h-10 w-10 rounded-xl text-[color:var(--vf-text-muted)] hover:bg-white/[0.06] hover:text-[color:var(--vf-text)] transition-all cursor-pointer"
          title="Workspace Settings"
        >
          <Settings className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => {
            void router.push("/app/profile");
          }}
          className="flex flex-col items-center justify-center h-10 w-10 rounded-xl text-[color:var(--vf-text-muted)] hover:bg-white/[0.06] hover:text-[color:var(--vf-text)] transition-all cursor-pointer"
          title="Account Profile"
        >
          <User className="h-5 w-5" />
        </button>
      </div>
    </aside>
  );
};
