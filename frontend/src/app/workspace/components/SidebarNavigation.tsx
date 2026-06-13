import React from 'react';
import { useNavigate } from 'react-router';
import { LogIn, UserPlus, LogOut, Settings } from 'lucide-react';
import { useUiStore } from '@/features/workspace/stores/useUiStore';
import { useShallow } from 'zustand/react/shallow';
import { WorkspaceTab as Tab, WORKSPACE_NAV_SECTION_LABELS } from '@/features/workspace/model/tabs';
import { BrandLogo } from '@/components/BrandLogo';
import { OptimizedAvatar } from '@/components/ui/OptimizedAvatar';

interface SidebarNavigationProps {
  isDesktop: boolean;
  isDarkUi: boolean;
  isGuestSession: boolean;
  user: any; // Type it better if available, or just any for now
  workspaceTabs: any[];
  openAuthScreen: (screen: 'login' | 'signup') => void;
  handleSignOut: () => void;
}

export const SidebarNavigation: React.FC<SidebarNavigationProps> = ({
  isDesktop,
  isDarkUi,
  isGuestSession,
  user,
  workspaceTabs,
  openAuthScreen,
  handleSignOut,
}) => {
  const navigate = useNavigate();
  const {
    sidebarMode,
    isMobileMenuOpen,
    setIsMobileMenuOpen,
    isCreditsSurfaceOpen,
    activeTab,
  } = useUiStore(
    useShallow((s) => ({
      sidebarMode: s.sidebarMode,
      isMobileMenuOpen: s.isMobileMenuOpen,
      setIsMobileMenuOpen: s.setIsMobileMenuOpen,
      isCreditsSurfaceOpen: s.isCreditsSurfaceOpen,
      activeTab: s.activeTab,
    }))
  );

  const isDesktopCompact = isDesktop && sidebarMode === 'compact';
  const primaryWorkspaceTabs = workspaceTabs.filter((item) => item.id !== Tab.ADMIN);
  const createWorkspaceTabs = primaryWorkspaceTabs.filter((item) => item.section === 'create');
  const accountWorkspaceTabs = primaryWorkspaceTabs.filter((item) => item.section === 'account');
  const adminWorkspaceTab = workspaceTabs.find((item) => item.id === Tab.ADMIN);
  
  const getSidebarButtonClassName = (isActive: boolean) => `flex w-full items-center rounded-xl text-sm font-semibold transition-[background-color,border-color,color,box-shadow,transform,opacity,filter] ${
    isDesktopCompact ? 'flex-col justify-center gap-0.5 px-1.5 py-2' : 'gap-3 px-3.5 py-2.5'
  } ${
    isActive
      ? isDarkUi
        ? 'border border-[color:var(--vf-accent-primary)]/35 bg-[color:var(--vf-accent-primary)]/15 text-[color:var(--vf-accent-primary)] shadow-[0_6px_18px_var(--vf-accent-primary-glow)]'
        : 'border border-cyan-100 bg-cyan-50 text-[color:var(--vf-accent-primary)] shadow-sm'
      : isDarkUi
        ? 'text-[color:var(--vf-text-muted)] hover:bg-[color:var(--vf-color-surface)] hover:text-[color:var(--vf-text)]'
        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
  } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70 focus-visible:ring-offset-2`;
  
  const sectionHeaderClassName = `px-3 pb-1 text-xs font-black uppercase tracking-[0.16em] ${
    isDarkUi ? 'text-[color:var(--vf-text-muted)]' : 'text-gray-400'
  }`;

  return (
    <aside
      className={`vf-sidebar-shell fixed inset-y-0 left-0 z-[52] w-72 max-w-[90vw] lg:w-56 ${
        isDesktopCompact ? 'xl:w-[4.5rem]' : 'xl:w-64'
      } transform transition-[background-color,border-color,color,box-shadow,transform,opacity,filter] duration-300 xl:sticky xl:inset-y-auto xl:top-0 xl:z-20 xl:h-[100dvh] xl:translate-x-0 ${
        isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
      } ${
        isDarkUi
          ? 'border-r border-[color:var(--vf-border)] bg-[color:var(--vf-brand-surface-strong-dark)] shadow-[0_24px_56px_rgba(2,6,23,0.72)]'
          : 'border-r border-gray-200 bg-white/95 shadow-2xl md:shadow-xl'
      } flex h-full flex-col overflow-hidden`}
    >
      <div
        className={`vf-sidebar-brand flex items-center border-b ${isDesktopCompact ? 'justify-center px-2 py-4' : 'gap-3 px-5 py-5'} ${isDarkUi ? 'border-[color:var(--vf-border)]' : 'border-gray-100'}`}
      >
        <BrandLogo size={isDesktopCompact ? 'sm' : 'md'} tone={isDarkUi ? 'light' : 'dark'} showWordmark={!isDesktopCompact} />
      </div>

      <nav className={`vf-sidebar-nav space-y-1 border-b ${isDesktopCompact ? 'px-2 py-3' : 'px-3 py-3'} ${isDarkUi ? 'border-[color:var(--vf-border)]' : 'border-gray-100'}`}>
        <div className={isDesktopCompact ? 'space-y-2' : 'space-y-3'}>
          {createWorkspaceTabs.length > 0 ? (
            <div className="space-y-1">
              {!isDesktopCompact && (
                <p className={sectionHeaderClassName}>{WORKSPACE_NAV_SECTION_LABELS.create}</p>
              )}
              {createWorkspaceTabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    navigate(item.route);
                  }}
                  aria-current={!isCreditsSurfaceOpen && activeTab === item.id ? 'page' : undefined}
                  aria-label={item.label}
                  title={item.label}
                  className={getSidebarButtonClassName(!isCreditsSurfaceOpen && activeTab === item.id)}
                >
                  <span className="shrink-0">{item.icon}</span>
                  {!isDesktopCompact && <span className="truncate">{item.label}</span>}
                  {isDesktopCompact && (
                    <span className="max-w-full truncate text-xs font-bold leading-none tracking-wide">
                      {item.label}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ) : null}
          {accountWorkspaceTabs.length > 0 ? (
            <div className="space-y-1">
              {!isDesktopCompact && (
                <p className={sectionHeaderClassName}>{WORKSPACE_NAV_SECTION_LABELS.account}</p>
              )}
              {accountWorkspaceTabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    navigate(item.route);
                  }}
                  aria-current={!isCreditsSurfaceOpen && activeTab === item.id ? 'page' : undefined}
                  aria-label={item.label}
                  title={item.label}
                  className={getSidebarButtonClassName(!isCreditsSurfaceOpen && activeTab === item.id)}
                >
                  <span className="shrink-0">{item.icon}</span>
                  {!isDesktopCompact && <span className="truncate">{item.label}</span>}
                  {isDesktopCompact && (
                    <span className="max-w-full truncate text-xs font-bold leading-none tracking-wide">
                      {item.label}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ) : null}
          {adminWorkspaceTab ? (
            <div className="space-y-1">
              {!isDesktopCompact && (
                <p className={sectionHeaderClassName}>{WORKSPACE_NAV_SECTION_LABELS.admin}</p>
              )}
              <button
                key={adminWorkspaceTab.id}
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  navigate(adminWorkspaceTab.route);
                }}
                aria-current={!isCreditsSurfaceOpen && activeTab === adminWorkspaceTab.id ? 'page' : undefined}
                aria-label={adminWorkspaceTab.label}
                title={adminWorkspaceTab.label}
                className={getSidebarButtonClassName(!isCreditsSurfaceOpen && activeTab === adminWorkspaceTab.id)}
              >
                <span className="shrink-0">{adminWorkspaceTab.icon}</span>
                {!isDesktopCompact && <span className="truncate">{adminWorkspaceTab.label}</span>}
                {isDesktopCompact && (
                  <span className="max-w-full truncate text-xs font-bold leading-none tracking-wide">
                    {adminWorkspaceTab.label}
                  </span>
                )}
              </button>
            </div>
          ) : null}
        </div>
      </nav>

      <div className="vf-sidebar-scroll custom-scrollbar flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="flex min-h-full flex-col">
          <div className={`vf-sidebar-footer sticky bottom-0 z-10 mt-auto shrink-0 border-t p-3 ${isDarkUi ? 'border-[color:var(--vf-border)] bg-[color:var(--vf-brand-surface-strong-dark)]' : 'border-gray-200 bg-white/90'}`}>
            {isDesktopCompact ? (
              <div className="space-y-2">
                {isGuestSession ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => openAuthScreen('login')}
                      className={`inline-flex items-center justify-center rounded-lg border py-2 ${isDarkUi ? 'border-[color:var(--vf-border)] bg-[color:var(--vf-color-surface)] text-[color:var(--vf-text)]' : 'border-gray-200 bg-white text-gray-700'}`}
                      title="Login"
                      aria-label="Login"
                    >
                      <LogIn size={13} />
                    </button>
                    <button
                      onClick={() => { if (typeof window !== 'undefined') window.location.assign('/landing'); }}
                      className={`inline-flex items-center justify-center rounded-lg border py-2 ${isDarkUi ? 'border-[color:var(--vf-accent-primary)]/40 bg-[color:var(--vf-accent-primary)]/15 text-[color:var(--vf-accent-primary)]' : 'border-cyan-300 bg-cyan-50 text-[color:var(--vf-accent-primary)]'}`}
                      title="Launch soon"
                      aria-label="Launch soon"
                    >
                      <UserPlus size={13} />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => { void handleSignOut(); }}
                    className={`mb-1 inline-flex w-full items-center justify-center rounded-lg border py-2 ${isDarkUi ? 'border-rose-400/40 bg-rose-500/10 text-rose-200' : 'border-rose-200 bg-rose-50 text-rose-700'}`}
                    title="Sign out"
                    aria-label="Sign out"
                  >
                    <LogOut size={13} />
                  </button>
                )}
                <button
                  type="button"
                  className={`vf-sidebar-profile flex w-full items-center justify-center rounded-xl border p-2 text-left transition-colors ${
                    isDarkUi
                      ? 'border-[color:var(--vf-border)] bg-[color:var(--vf-color-surface)]/70 hover:bg-[color:var(--vf-color-surface)]'
                      : 'border-gray-200 bg-white hover:bg-gray-50'
                  }`}
                  onClick={() => (isGuestSession ? openAuthScreen('login') : navigate('/app/profile'))}
                  aria-label="Open profile"
                  title={user.name}
                >
                  <div className={`flex h-8 w-8 items-center justify-center rounded-full font-bold shadow-sm ${
                    isDarkUi
                      ? 'border border-slate-600 bg-[color:var(--vf-accent-primary)]/20 text-[color:var(--vf-accent-primary)]'
                      : 'border border-white bg-cyan-100 text-[color:var(--vf-accent-primary)]'
                  }`}>
                    <OptimizedAvatar
                      src={user.avatarUrl}
                      alt={`${user.name} avatar`}
                      width={40}
                      height={40}
                      containerClassName="h-full w-full"
                      className="h-full w-full rounded-full"
                      fallback={user.name?.[0]}
                      quality={85}
                      sizes="(max-width: 640px) 32px, (max-width: 1024px) 40px, 48px"
                    />
                  </div>
                </button>
              </div>
            ) : (
              <>
                {isGuestSession && (
                  <div className="mb-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => openAuthScreen('login')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                        isDarkUi
                          ? 'border-slate-600 bg-[color:var(--vf-color-surface)] text-[color:var(--vf-text)] hover:bg-slate-800'
                          : 'border-cyan-200 bg-white text-[color:var(--vf-accent-primary)] hover:bg-cyan-50'
                      }`}
                    >
                      <LogIn size={12} /> Login
                    </button>
                    <button
                      onClick={() => { if (typeof window !== 'undefined') window.location.assign('/landing'); }}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                        isDarkUi
                          ? 'border-[color:var(--vf-accent-primary)]/40 bg-[color:var(--vf-accent-primary)] text-[color:var(--vf-bg)] hover:bg-[color:var(--vf-accent-primary)]/90'
                          : 'border-cyan-600 bg-cyan-600 text-white hover:bg-cyan-700'
                      }`}
                    >
                      <UserPlus size={12} /> Launch Soon
                    </button>
                  </div>
                )}
                {!isGuestSession && (
                  <button
                    onClick={() => { void handleSignOut(); }}
                    className={`mb-3 flex w-full items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                      isDarkUi
                        ? 'border-rose-400/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
                        : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                    }`}
                  >
                    <LogOut size={12} /> Sign Out
                  </button>
                )}
                <button
                  type="button"
                  className={`vf-sidebar-profile flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-colors ${
                    isDarkUi
                      ? 'border-[color:var(--vf-border)] bg-[color:var(--vf-color-surface)]/70 hover:bg-[color:var(--vf-color-surface)]'
                      : 'border-gray-200 bg-white hover:bg-gray-50'
                  }`}
                  onClick={() => (isGuestSession ? openAuthScreen('login') : navigate('/app/profile'))}
                  aria-label="Open profile"
                >
                  <div className={`flex h-9 w-9 items-center justify-center rounded-full font-bold shadow-sm ${
                    isDarkUi
                      ? 'border border-slate-600 bg-[color:var(--vf-accent-primary)]/20 text-[color:var(--vf-accent-primary)]'
                      : 'border border-white bg-cyan-100 text-[color:var(--vf-accent-primary)]'
                  }`}>
                    <OptimizedAvatar
                      src={user.avatarUrl}
                      alt={`${user.name} avatar`}
                      width={36}
                      height={36}
                      containerClassName="h-full w-full"
                      className="h-full w-full rounded-full"
                      fallback={user.name?.[0]}
                      quality={85}
                      sizes="(max-width: 640px) 32px, (max-width: 1024px) 36px, 44px"
                    />
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <div className={`truncate text-sm font-bold ${isDarkUi ? 'text-[color:var(--vf-text)]' : 'text-gray-900'}`}>{user.name}</div>
                    <div className={`truncate text-xs ${isDarkUi ? 'text-[color:var(--vf-text-muted)]' : 'text-gray-500'}`}>{user.email}</div>
                  </div>
                  <Settings size={16} className={isDarkUi ? 'text-[color:var(--vf-text-muted)]' : 'text-gray-400'} />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};
