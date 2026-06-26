import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootSourcePath = resolve(__dirname, '../app/root.tsx');
const mainAppSourcePath = resolve(__dirname, '../src/app/workspace/MainApp.tsx');
const themeDomSourcePath = resolve(__dirname, '../src/shared/theme/themeDom.ts');

describe('MainApp backdrop contract', () => {
  it('uses the shared themeDom helpers and does not mount the wallpaper locally', () => {
    const rootSource = readFileSync(rootSourcePath, 'utf-8');
    const mainAppSource = readFileSync(mainAppSourcePath, 'utf-8');
    const themeDomSource = readFileSync(themeDomSourcePath, 'utf-8');

    // The shared motion helper is the source of truth for the
    // wallpaper/backdrop contract — no per-component motion toggles.
    expect(themeDomSource).toContain('export const applyMotionLevelToDocument');
    expect(themeDomSource).toContain('export const applyThemeModeToDocument');
    expect(themeDomSource).toContain('export const applyBrandThemeToDocument');

    // Root.tsx renders the SSR-resolved theme from the loader, not
    // from a local `useState` default. The hard-coded dark FOUC script
    // has been removed in favour of `<html data-vf-resolved-theme=…>`.
    expect(rootSource).toContain('data-vf-resolved-theme={');
    expect(rootSource).not.toContain("document.documentElement.setAttribute('data-vf-resolved-theme', 'dark')");

    // MainApp must not re-mount the wallpaper or directly toggle motion
    // classes on the document — those are owned by the loader pipeline
    // and the shared `applyMotionLevelToDocument` helper.
    expect(mainAppSource).not.toContain('vf-live-wallpaper');
    expect(mainAppSource).not.toContain("document.body.classList.toggle('vf-motion-off'");
    expect(mainAppSource).not.toContain('document.body.dataset.motion = ');
  });
});
