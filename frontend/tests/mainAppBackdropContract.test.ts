import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const appThemeBootstrapPath = fileURLToPath(new URL('../src/app/providers/AppThemeBootstrap.tsx', import.meta.url));

describe('MainApp backdrop contract', () => {
  it('uses the shared motion helper and does not mount the wallpaper locally', () => {
    const source = readFileSync(appThemeBootstrapPath, 'utf-8');

    expect(source).toContain('applyMotionLevelToDocument(document, motionLevel)');
    expect(source).not.toContain('vf-live-wallpaper');
    expect(source).not.toContain("document.body.classList.toggle('vf-motion-off'");
    expect(source).not.toContain('document.body.dataset.motion = ');
  });
});
