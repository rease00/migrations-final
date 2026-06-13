import { RefreshCw } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

export interface WorkspaceRouteBadge {
  label: string;
  value: string;
}

export const DEFAULT_LOADING_BADGES: WorkspaceRouteBadge[] = [
  { label: 'Session', value: 'Checking' },
  { label: 'Workspace', value: 'Preparing' },
  { label: 'Access', value: 'Waiting' },
];

// ── Shared shell ─────────────────────────────────────────────────────────────

export function PremiumShell({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="min-h-[100dvh] w-full flex items-center justify-center text-slate-100 p-4 relative overflow-hidden"
      style={{ background: 'var(--vf-bg)' }}
    >
      {/* Aurora orb */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute', top: '38%', left: '50%',
          width: '600px', height: '600px', borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(56,232,208,.09) 0%, rgba(79,124,255,.05) 45%, transparent 70%)',
          pointerEvents: 'none',
          animation: 'vf-err-orb 14s ease-in-out infinite',
        }}
      />

      <div className="relative z-10 w-full max-w-md">
        {children}
      </div>
    </div>
  );
}

// ── WorkspaceRouteShell ───────────────────────────────────────────────────────

export function WorkspaceLoadingShell({
  title,
  description,
  loading = false,
  badges = DEFAULT_LOADING_BADGES,
  loginHref = '',
  secondaryHref = '',
  actionLabel = 'Open secure sign-in',
  secondaryActionLabel = 'Launch soon',
}: {
  title: string;
  description: string;
  loading?: boolean;
  badges?: WorkspaceRouteBadge[];
  loginHref?: string;
  secondaryHref?: string;
  actionLabel?: string;
  secondaryActionLabel?: string;
}) {
  return (
    <PremiumShell>
      <div
        className="relative w-full rounded-2xl p-6"
        style={{
          background: 'var(--vf-surface-soft)',
          border: '1px solid rgba(56,232,208,.15)',
          animation: 'vf-err-card-glow 3.5s ease-in-out infinite',
        }}
      >
        <div className="mb-5 flex justify-center">
          <BrandLogo size="sm" tone="light" />
        </div>

        {/* Title row */}
        <div className="flex items-center justify-between gap-4 mb-1">
          <div className="flex items-center gap-2 min-w-0">
            <span
              style={{
                width: 7, height: 7, borderRadius: '50%',
                background: 'var(--vf-accent-primary)', flexShrink: 0,
                animation: loading ? 'vf-err-dot 2s ease-in-out infinite' : 'none',
              }}
            />
            <h1 className="text-base font-bold text-white truncate">{title}</h1>
          </div>
          {loading && (
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-500/12 text-cyan-100 flex-shrink-0">
              <RefreshCw size={14} className="animate-spin" />
            </span>
          )}
        </div>

        <p className="text-sm mb-4" style={{ color: 'var(--vf-color-text-muted)' }}>
          {description}
        </p>

        {loading && (
          <div className="space-y-2 mb-2 animate-in fade-in slide-in-from-bottom-2 duration-700">
            {badges?.map((badge, i) => (
              <div 
                key={`${badge.label}-${i}`}
                className="flex items-center justify-between px-3 py-2 rounded-xl border border-white/[0.04] bg-white/[0.02]"
              >
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">{badge.label}</span>
                <span className="text-xs font-semibold text-cyan-400/80">{badge.value}</span>
              </div>
            ))}
            <div className="pt-1 text-xs font-medium text-center text-slate-600 italic">
              Waiting for secure handoff...
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="mt-4 flex gap-2">
          {loading ? null : (
            <>
              <a
                href={loginHref}
                style={{
                  display: 'inline-block', textAlign: 'center', flex: 1,
                  background: 'linear-gradient(100deg,var(--vf-accent-primary) 0%,#38b2ac 50%,var(--vf-accent-secondary) 100%)',
                  backgroundSize: '200% auto',
                  animation: 'vf-err-shimmer 4s linear infinite',
                  border: 'none', borderRadius: 8,
                  padding: '.5rem 1.1rem',
                  fontSize: '.875rem', fontWeight: 600,
                  color: '#0a0e14', cursor: 'pointer', textDecoration: 'none'
                }}
              >
                {actionLabel}
              </a>
              <a
                href={secondaryHref}
                style={{
                  display: 'inline-block', textAlign: 'center', flex: 1,
                  background: 'transparent',
                  border: '1px solid rgba(255,255,255,.12)',
                  borderRadius: 8,
                  padding: '.5rem 1.1rem',
                  fontSize: '.875rem', fontWeight: 500,
                  color: 'var(--vf-color-text-muted)', cursor: 'pointer', textDecoration: 'none',
                  transition: 'border-color .2s, color .2s',
                }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLAnchorElement).style.borderColor = 'rgba(56,232,208,.3)';
                  (e.currentTarget as HTMLAnchorElement).style.color = 'var(--vf-color-text)';
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLAnchorElement).style.borderColor = 'rgba(255,255,255,.12)';
                  (e.currentTarget as HTMLAnchorElement).style.color = 'var(--vf-color-text-muted)';
                }}
              >
                {secondaryActionLabel}
              </a>
            </>
          )}
        </div>
      </div>
    </PremiumShell>
  );
}
