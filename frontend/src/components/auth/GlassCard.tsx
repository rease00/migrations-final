'use client';

import React from 'react';

interface GlassCardProps {
  children: React.ReactNode;
}

export function GlassCard({ children }: GlassCardProps) {
  return (
    <div className="vf-auth-split-card">
      <div className="vf-auth-top-bar" />
      {children}
    </div>
  );
}
