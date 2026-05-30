'use client';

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
}

export default function FuturisticAuthScreen(props: FuturisticAuthScreenProps) {
  return (
    <main className="relative isolate min-h-screen w-full overflow-hidden" style={{ backgroundColor: '#040b18' }}>
      <CanvasWallpaper />
      <div className="vf-auth-shell" data-testid="auth-shell" data-auth-hydrated="true">
        <div data-testid="auth-card">
          <GlassCard>
            <BrandingPanel />
            <AuthPanel {...props} />
          </GlassCard>
        </div>
      </div>
    </main>
  );
}
