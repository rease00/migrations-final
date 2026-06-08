import React from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router';
import { LayoutDashboard, BookOpen, Mic, Sparkles } from 'lucide-react';
import { cn } from '@/ui/cn';

export function WebNovelSidebar() {
  const navigate = useNavigate();
  const location = useLocation();

  const navItems = [
    {
      to: '/novel',
      label: 'Home',
      icon: LayoutDashboard,
    },
    {
      to: '/novel/library',
      label: 'Library',
      icon: BookOpen,
    },
  ];

  return (
    <aside className="w-16 border-r border-white/5 bg-[#030712]/95 backdrop-blur-3xl flex flex-col h-full shrink-0 max-md:hidden z-50">
      {/* Brand Header - Compact */}
      <div className="h-16 flex items-center justify-center border-b border-white/5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-violet-500/30 bg-violet-500/10 text-violet-400">
          <Sparkles size={16} />
        </div>
      </div>

      {/* Main Navigation - Icons Only */}
      <nav className="flex-1 py-4 flex flex-col items-center gap-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.to || (item.to === '/novel' && location.pathname === '/novel/');

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/novel'}
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 group relative",
                isActive
                  ? "bg-violet-500/20 text-violet-400 border border-violet-500/30"
                  : "text-slate-500 hover:text-slate-200 hover:bg-white/[0.05]"
              )}
              title={item.label}
              aria-label={item.label}
            >
              <Icon size={20} className="transition-transform group-hover:scale-110" aria-hidden="true" />
              {isActive && (
                <span aria-hidden="true" className="absolute left-0 w-1 h-4 bg-violet-400 rounded-r-full" />
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Subtle Studio Switcher at Bottom */}
      <div className="p-3 border-t border-white/5 flex flex-col items-center gap-4">
        <button
          onClick={() => navigate('/app/studio')}
          className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:text-cyan-400 hover:bg-cyan-500/10 transition-all duration-200"
          title="Switch to Studio"
          aria-label="Switch to Studio"
        >
          <Mic size={18} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
