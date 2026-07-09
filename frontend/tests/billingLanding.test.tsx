import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import { PublicBillingPage } from '../src/features/billing/PublicBillingPage';

describe('billing landing', () => {
  it('renders the public billing landing page with subscription plans', () => {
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
