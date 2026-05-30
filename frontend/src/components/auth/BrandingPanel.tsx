'use client';

import React from 'react';
import { BrandLogo } from '../BrandLogo';

const features = [
  { icon: '\uD83C\uDF99\uFE0F', text: 'Advanced Voice Cloning' },
  { icon: '\uD83D\uDDE3\uFE0F', text: 'Multi-Speaker Synthesis' },
  { icon: '\uD83D\uDCDA', text: 'Novel Generation Workflows' },
];

export function BrandingPanel() {
  return (
    <div className="vf-auth-brand-panel">
      <div className="vf-auth-brand-inner">
        <BrandLogo size="md" tone="light" />

        <h2 className="vf-auth-brand-headline">
          V Flow AI<br />Voice Cloning &amp; Multi-Speaker TTS
        </h2>

        <div className="vf-auth-feature-list">
          {features.map((f, i) => (
            <div key={i} className="vf-auth-feature-item">
              <span className="vf-auth-feature-icon">{f.icon}</span>
              <span className="vf-auth-feature-label">{f.text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
