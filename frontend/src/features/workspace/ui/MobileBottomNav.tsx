import React from 'react';
import { motion } from 'motion/react';
import { Mic, Volume2, Lock, User } from 'lucide-react';
import { WorkspaceTab as Tab } from '@/features/workspace/model/tabs';

interface BottomNavTab {
  id: Tab;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  route: string;
}

interface MobileBottomNavProps {
  isPhone: boolean;
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
  hasAdminConsoleAccess: boolean;
  router: {
    push: (url: string) => void;
    replace: (url: string) => void;
  };
}

const TAB_CONFIGS: BottomNavTab[] = [
  { id: Tab.STUDIO, icon: Mic, label: 'Studio', route: '/app/studio' },
  { id: Tab.VOICE_CLONING, icon: Volume2, label: 'Voices', route: '/app/voices' },
  { id: Tab.ADMIN, icon: Lock, label: 'Admin', route: '/app/admin' },
  { id: Tab.PROFILE, icon: User, label: 'Profile', route: '/app/profile' },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  isPhone,
  activeTab,
  setActiveTab,
  hasAdminConsoleAccess,
  router,
}) => {
  if (!isPhone) return null;

  const visibleTabs = TAB_CONFIGS.filter(
    (item) => item.id !== Tab.ADMIN || hasAdminConsoleAccess
  );

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 md:hidden flex items-center justify-around"
      style={{
        height: `calc(56px + env(safe-area-inset-bottom))`,
        paddingBottom: `env(safe-area-inset-bottom)`,
        backgroundColor: 'var(--vf-surface)',
        borderTop: '1px solid var(--vf-border)',
      }}
    >
      {visibleTabs.map((item) => {
        const isCurrent = activeTab === item.id;
        const Icon = item.icon;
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
            className="relative flex flex-col items-center justify-center flex-1 h-full min-h-[44px] transition-all duration-200 active:scale-95 cursor-pointer"
            style={{
              color: isCurrent ? 'var(--vf-accent-primary)' : 'var(--vf-text-muted)',
            }}
            aria-current={isCurrent ? 'page' : undefined}
            title={item.label}
          >
            <div
              className="relative flex items-center justify-center rounded-xl transition-all duration-200"
              style={{
                width: isCurrent ? 40 : 32,
                height: isCurrent ? 40 : 32,
                backgroundColor: isCurrent ? 'var(--vf-accent-primary-soft)' : 'transparent',
              }}
            >
              <Icon
                className="transition-transform duration-200"
                size={isCurrent ? 20 : 18}
              />
              {isCurrent && (
                <motion.div
                  layoutId="mobileBottomNavActive"
                  className="absolute -top-0.5 w-6 h-0.5 rounded-full"
                  style={{ backgroundColor: 'var(--vf-accent-primary)' }}
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                />
              )}
            </div>
            <span
              className="text-[9px] font-semibold leading-tight mt-0.5 tracking-wide"
              style={{
                color: isCurrent ? 'var(--vf-accent-primary)' : 'var(--vf-text-muted)',
              }}
            >
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
