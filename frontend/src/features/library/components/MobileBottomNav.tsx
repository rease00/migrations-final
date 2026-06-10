import React from 'react';
import { Home, Heart, PenTool, User, BookOpen } from 'lucide-react';

type TabState = 'browse' | 'favorites' | 'creator' | 'account';

interface MobileBottomNavProps {
  activeTab: TabState;
  onTabChange: (tab: TabState) => void;
}

const tabs: { key: TabState; label: string; icon: typeof Home }[] = [
  { key: 'browse', label: 'Browse', icon: Home },
  { key: 'favorites', label: 'Favorites', icon: Heart },
  { key: 'creator', label: 'Creator', icon: PenTool },
  { key: 'account', label: 'Account', icon: User },
];

export function MobileBottomNav({ activeTab, onTabChange }: MobileBottomNavProps) {
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 bg-[#020810]/95 backdrop-blur-xl border-t border-white/5 pb-[env(safe-area-inset-bottom,0px)]"
      role="tablist"
      aria-label="Novel navigation"
    >
      <div className="flex items-center justify-around px-2 py-1.5">
        {tabs.map(({ key, label, icon: Icon }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              role="tab"
              aria-selected={isActive}
              aria-label={label}
              onClick={() => onTabChange(key)}
              className="relative flex flex-col items-center justify-center gap-0.5 min-w-0 flex-1 py-1.5 transition-all active:scale-95"
            >
              {/* Active indicator */}
              {isActive && (
                <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-violet-500" />
              )}
              <div
                className={`flex items-center justify-center rounded-xl p-1.5 transition-all ${
                  isActive
                    ? 'text-violet-400'
                    : 'text-slate-500'
                }`}
              >
                <Icon
                  size={22}
                  strokeWidth={isActive ? 2.5 : 1.8}
                  className={isActive ? 'drop-shadow-[0_0_6px_rgba(139,92,246,0.4)]' : ''}
                />
              </div>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider leading-none transition-colors ${
                  isActive
                    ? 'text-violet-400'
                    : 'text-slate-500'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
