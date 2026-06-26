import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const __dirname = dirname(fileURLToPath(import.meta.url));

vi.mock('../src/app/errors/AppErrorBoundary', () => ({
  AppErrorBoundary: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../src/app/providers/AppProviders', () => ({
  AppProviders: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('react-router', async (importOriginal) => {
  const original = await importOriginal<typeof import('react-router')>();
  return {
    ...original,
    useLocation: () => ({ pathname: '/app' }),
    useNavigate: () => vi.fn(),
    useRouteLoaderData: () => ({
      themeMode: 'dark',
      resolvedTheme: 'dark',
      brandTheme: 'vflow',
      motionLevel: 'rich',
      fontScale: 1.0,
      staticMode: false,
    }),
    Outlet: () => <main data-testid="app-shell-child">Studio</main>,
  };
});

import AppLayout from '../app/routes/layouts/app-shell-layout';

const layoutSourcePath = resolve(__dirname, '../app/routes/layouts/app-shell-layout.tsx');
const rootSourcePath = resolve(__dirname, '../app/root.tsx');
const themeDomSourcePath = resolve(__dirname, '../src/shared/theme/themeDom.ts');
const mainAppSourcePath = resolve(__dirname, '../src/app/workspace/MainApp.tsx');
const cssSourcePath = resolve(__dirname, '../src/styles/app-shell.css');

describe('app layout backdrop', () => {
  it('renders one shared wallpaper layer and the app shell contract', () => {
    const html = renderToStaticMarkup(
      <AppLayout />
    );

    const wallpaperMatches = html.match(/vf-live-wallpaper/g) ?? [];

    expect(html).toContain('data-vf-app-shell');
    expect(html).toContain('data-vf-brand-theme="vflow"');
    expect(html).toContain('data-vf-theme-mode="dark"');
    expect(html).toContain('data-vf-resolved-theme="dark"');
    expect(html).toContain('data-testid="app-shell-child"');
    expect(wallpaperMatches).toHaveLength(1);
  });

  it('keeps backdrop ownership in app layout and theme resolution in the root loader', () => {
    const layoutSource = readFileSync(layoutSourcePath, 'utf-8');
    const rootSource = readFileSync(rootSourcePath, 'utf-8');
    const themeDomSource = readFileSync(themeDomSourcePath, 'utf-8');
    const mainAppSource = readFileSync(mainAppSourcePath, 'utf-8');
    const cssSource = readFileSync(cssSourcePath, 'utf-8');

    // The app layout no longer mounts the AppThemeBootstrap component;
    // it reads the SSR-resolved theme from the root loader via
    // useRouteLoaderData('root') and delegates the data-* attributes to
    // it. LiveWallpaper stays in the layout because the backdrop layer
    // is a layout concern.
    expect(layoutSource).not.toContain('AppThemeBootstrap');
    expect(layoutSource).toContain('LiveWallpaper');
    expect(layoutSource).toContain('data-vf-app-shell');
    expect(layoutSource).toContain('useRouteLoaderData');

    // The shared themeDom module owns every browser-side document
    // mutation. The root loader uses these helpers (indirectly via
    // the data-vf-* attrs on <html>) but the layout never calls
    // them directly.
    expect(themeDomSource).toContain('readUiThemeModeFromStorage');
    expect(themeDomSource).toContain('readUiBrandThemeFromStorage');
    expect(themeDomSource).toContain('readUiMotionLevelFromStorage');
    expect(themeDomSource).toContain('export const applyMotionLevelToDocument');

    // The root renders the SSR-resolved theme from the loader, not a
    // hard-coded FOUC script.
    expect(rootSource).toContain('useLoaderData<typeof loader>()');
    expect(rootSource).toContain('data-vf-resolved-theme={data.resolvedTheme}');

    // MainApp must not re-mount the wallpaper or directly toggle motion
    // classes on the document — those are owned by the loader pipeline
    // and the shared `applyMotionLevelToDocument` helper.
    expect(mainAppSource).not.toContain('applyMotionLevelToDocument');
    expect(mainAppSource).not.toContain('vf-live-wallpaper');

    expect(cssSource).toContain("body[data-vf-resolved-theme='light'] .vf-live-wallpaper");
    expect(cssSource).toContain('.vf-motion-off .vf-live-wallpaper::before');
    expect(cssSource).toContain('.vf-motion-rich .vf-live-wallpaper::after');
    expect(cssSource).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
