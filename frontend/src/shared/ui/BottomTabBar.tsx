'use client';

import React from 'react';
import {
  BookOpen,
  Mic,
  PenTool,
  Wallet,
  MoreHorizontal,
} from 'lucide-react';

export type BottomTab = 'library' | 'studio' | 'writing' | 'wallet' | 'more';

interface BottomTabBarProps {
  activeTab: BottomTab;
  onTabChange: (tab: BottomTab) => void;
  className?: string;
}

const TABS: { key: BottomTab; label: string; icon: React.ReactNode }[] = [
  { key: 'library', label: 'Readers', icon: <BookOpen className="h-5 w-5" /> },
  { key: 'studio', label: 'Studio', icon: <Mic className="h-5 w-5" /> },
  { key: 'writing', label: 'Writing', icon: <PenTool className="h-5 w-5" /> },
  { key: 'wallet', label: 'Wallet', icon: <Wallet className="h-5 w-5" /> },
  { key: 'more', label: 'More', icon: <MoreHorizontal className="h-5 w-5" /> },
];

export default function BottomTabBar({ activeTab, onTabChange, className = '' }: BottomTabBarProps) {
  return (
    <nav
      className={`fixed inset-x-0 bottom-0 z-40 flex h-[68px] items-center border-t border-[color:var(--vf-border)]/40 bg-[color:var(--vf-bg)] shadow-[0_-4px_20px_rgba(0,0,0,0.4)] md:hidden ${className}`}
      role="tablist"
    >
      {TABS.map((tab) => {
        const isActive = tab.key === activeTab;
        return (
          <button
            key={tab.key}
            role="tab"
            aria-selected={isActive}
            onClick={() => onTabChange(tab.key)}
            className="relative flex flex-1 flex-col items-center justify-center gap-1 py-1 transition-colors duration-200"
          >
            <span className={`relative transition-colors duration-200 ${isActive ? 'text-cyan-400' : 'text-slate-500'}`}>
              {tab.icon}
              {isActive && (
                <span className="absolute -top-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.6)]" />
              )}
            </span>
            <span className={`text-[10px] font-medium tracking-wide transition-colors duration-200 ${
              isActive ? 'text-cyan-400' : 'text-slate-500'
            }`}>
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
