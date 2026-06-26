import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const replaceMock = vi.fn();
const emitMock = vi.fn();

vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>();
  return {
    ...actual,
    useNavigate: () => replaceMock,
    useRouteLoaderData: (id: string) => {
      if (id === 'root') {
        return { turnstileSiteKey: 'mock-site-key' };
      }
      return null;
    },
  };
});

vi.mock('../src/shared/notifications/NotificationProvider', () => ({
  NotificationProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useNotifications: () => ({
    emit: emitMock,
  }),
  useOptionalNotifications: () => ({
    emit: emitMock,
  }),
}));

vi.mock('../src/shared/notifications/NotificationUI', () => ({
  NotificationUI: () => null,
}));

import { MemoryRouter } from 'react-router';
import { AppProviders } from '../src/app/providers/AppProviders';
import { LoginRouteClient } from '../src/app/routes/LoginRouteClient';

describe('LoginRouteClient', () => {
  it('renders under AppProviders without losing the shared user context', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <AppProviders>
          <LoginRouteClient initialMode="login" />
        </AppProviders>
      </MemoryRouter>,
    );

    expect(html).toContain('Sign In');
    expect(html).toContain('route-login-email');
    expect(replaceMock).not.toHaveBeenCalled();
    expect(emitMock).not.toHaveBeenCalled();
  });
});
