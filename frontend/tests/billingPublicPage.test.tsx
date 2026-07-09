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
  it('renders the public billing center with subscription plans', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <PublicBillingPage />
      </MemoryRouter>
    );

    expect(html).toContain('Back to Home');
    expect(html).toContain('Starter');
    expect(html).toContain('Creator');
    expect(html).toContain('Pro');
    expect(html).toContain('Creator Pro');
    expect(html).toContain('Choose a monthly plan');
  });
});
