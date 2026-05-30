import { expect, test } from '@playwright/test';
import { ensureStudioSmokeAuthenticated, resolveStudioSmokeCredentials } from './smokeAuth';
import path from 'node:path';

test.describe('Visual Theme Verification', () => {
  test('should switch to light mode and take screenshots of the studio', async ({ page }) => {
    test.setTimeout(120000);

    const credentials = resolveStudioSmokeCredentials();
    expect(credentials).not.toBeNull();
    if (!credentials) return;

    // 1. Authenticate and go to Studio
    await ensureStudioSmokeAuthenticated(page, credentials, { preloadWritingSurface: false });
    await page.goto('/app/studio', { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Wait for the workspace studio view or editor shell
    await page.locator('.vf-editor-shell, .vf-studio-grid, [data-studio-v2="true"]').first().waitFor({ state: 'visible', timeout: 30000 });
    await page.waitForTimeout(2000); // allow hydration/loading to settle

    // Close the initial right panel overlay if visible
    const closeOverlayBtn = page.locator('#v2-close-right-panel');
    if (await closeOverlayBtn.isVisible().catch(() => false)) {
      await closeOverlayBtn.click();
      await page.waitForTimeout(500);
    }

    // 2. Open Workspace Settings Drawer
    const settingsButton = page.locator('button[title="Workspace Settings"]').first();
    await expect(settingsButton).toBeVisible();
    await settingsButton.click();
    await page.waitForTimeout(500);

    // 3. Switch to Light Mode
    const lightThemeBtn = page.locator('button:has-text("Light")').first();
    await expect(lightThemeBtn).toBeVisible();
    await lightThemeBtn.click();
    await page.waitForTimeout(1000); // allow theme changes to paint

    // 4. Capture settings panel state in Light Mode
    const appDataDir = 'C:\\Users\\1wasi\\.gemini\\antigravity\\brain\\4208596f-ba43-4115-b869-875a2db44db2';
    await page.screenshot({ path: path.join(appDataDir, 'light_mode_settings_panel.png') });

    // 5. Close settings drawer to see main workspace in Light Mode
    const closeSettingsButton = page.locator('button[aria-label="Close settings panel"]').first();
    await expect(closeSettingsButton).toBeVisible();
    await closeSettingsButton.click();
    await page.waitForTimeout(1000);

    const editorBg = await page.evaluate(() => {
      const el = document.getElementById('studio-editor-area');
      if (!el) return 'Element not found';
      const style = window.getComputedStyle(el);
      
      const childrenStyles = Array.from(el.querySelectorAll('*')).map((child) => {
        const cStyle = window.getComputedStyle(child);
        return {
          tagName: child.tagName,
          id: child.id,
          classList: Array.from(child.classList),
          backgroundColor: cStyle.backgroundColor,
          color: cStyle.color,
          background: cStyle.background,
        };
      });

      return {
        background: style.background,
        backgroundColor: style.backgroundColor,
        color: style.color,
        border: style.border,
        classList: Array.from(el.classList),
        parentClassList: el.parentElement ? Array.from(el.parentElement.classList) : [],
        bodyClassList: Array.from(document.body.classList),
        childrenStyles,
      };
    });
    console.log('[Antigravity Debug] Editor Area Styles:', JSON.stringify(editorBg, null, 2));

    // 6. Capture main Workspace in Light Mode (Default Aurora theme)
    await page.screenshot({ path: path.join(appDataDir, 'light_mode_workspace_aurora.png') });

    // 7. Open settings again and test another theme (e.g. Neon Pulse or V Flow)
    await settingsButton.click();
    await page.waitForTimeout(500);

    // Try V Flow Brand Palette button
    const vflowBrandBtn = page.locator('button:has-text("V Flo")').first();
    if (await vflowBrandBtn.isVisible().catch(() => false)) {
      await vflowBrandBtn.click();
      await page.waitForTimeout(1000);
      await closeSettingsButton.click();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(appDataDir, 'light_mode_workspace_vflow.png') });
    }
  });
});
