import React from 'react';
import { CanvasWallpaper } from './CanvasWallpaper';
import { GlassCard } from './GlassCard';
import { BrandingPanel } from './BrandingPanel';
import { AuthPanel } from './AuthPanel';

interface FuturisticAuthScreenProps {
  mode: 'login' | 'signup';
  setMode: (mode: 'login' | 'signup') => void;
  email: string;
  setEmail: (val: string) => void;
  password: string;
  setPassword: (val: string) => void;
  displayName?: string;
  setDisplayName?: (val: string) => void;
  confirmPassword?: string;
  setConfirmPassword?: (val: string) => void;
  isLoading: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onGoogleSignIn?: () => void;
  errorMsg: string | null;
  infoMsg: string | null;
  verificationLink?: string | null;
  onForgotPassword: () => void;
  turnstileSiteKey?: string;
}

export default function FuturisticAuthScreen({
  turnstileSiteKey,
  ...props
}: FuturisticAuthScreenProps) {
  return (
    <main className="relative isolate min-h-[100dvh] w-full overflow-hidden" style={{ backgroundColor: 'var(--vf-bg)' }}>
      <CanvasWallpaper />
      {/* Gradient overlays for depth */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[1]"
        style={{
          background: `
            radial-gradient(ellipse 80% 60% at 50% -10%, rgba(70, 231, 199, 0.08) 0%, transparent 60%),
            radial-gradient(ellipse 60% 50% at 80% 80%, rgba(79, 124, 255, 0.06) 0%, transparent 50%),
            radial-gradient(ellipse 50% 40% at 10% 70%, rgba(124, 106, 255, 0.05) 0%, transparent 50%)
          `
        }}
      />
      <div className="vf-auth-shell" data-testid="auth-shell" data-auth-hydrated="true">
        <div data-testid="auth-card">
          <GlassCard>
            <BrandingPanel />
            <AuthPanel turnstileSiteKey={turnstileSiteKey} {...props} />
          </GlassCard>
        </div>
      </div>
    </main>
  );
}
