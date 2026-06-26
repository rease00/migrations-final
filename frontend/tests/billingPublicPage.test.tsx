import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { PublicBillingPage } from '../src/features/billing/PublicBillingPage';

vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>();
  return {
    ...actual,
    useNavigation: () => ({ state: 'idle' }),
  };
});

describe('public billing page', () => {
  it('shows a fully locked pricing preview with a coming soon message', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <PublicBillingPage />
      </MemoryRouter>
    );

    expect(html).toContain('vf-billing-shell');
    expect(html).toContain('data-billing-state="coming-soon"');
    expect(html).toContain('data-vf-brand-theme="aurora"');
    expect(html).toContain('Pricing details available at launch.');
    expect(html).toContain('Plans are blurred until launch.');
    expect(html).toContain('New account creation is temporarily paused while we finish launch checks.');
    expect(html).toContain('If you already have access, sign in and continue in the studio. Public signup will open soon.');
    expect(html).toContain('Sign in');
    expect(html).toContain('Back to landing');
    expect(html).not.toContain('Checkout');
  });
});
