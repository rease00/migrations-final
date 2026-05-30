import { expect, test } from '@playwright/test';
import { ensureStudioSmokeAuthenticated, resolveStudioSmokeCredentials } from './smokeAuth';

test.describe('Settings Consolidation Visual Verification', () => {
  test('should show relocated preferences in Workspace Settings and hide settings tab from Account Center', async ({ page }) => {
    test.setTimeout(90000);

    const credentials = resolveStudioSmokeCredentials();
    expect(credentials).not.toBeNull();
    if (!credentials) return;

    // 1. Authenticate and go to Studio
    await ensureStudioSmokeAuthenticated(page, credentials, { preloadWritingSurface: false });
    await page.goto('/app/studio', { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Wait for the workspace studio view or editor shell
    await page.locator('.vf-editor-shell, .vf-studio-grid, [data-studio-v2="true"]').first().waitFor({ state: 'visible', timeout: 30000 });

    // Close the initial right panel overlay if visible
    const closeOverlayBtn = page.locator('#v2-close-right-panel');
    if (await closeOverlayBtn.isVisible().catch(() => false)) {
      await closeOverlayBtn.click();
      await page.waitForTimeout(500); // allow overlay transition to complete
    }

    // 2. Open Workspace Settings Drawer
    const settingsButton = page.locator('button[title="Workspace Settings"]').first();
    await expect(settingsButton).toBeVisible();
    await settingsButton.click();

    // Verify Settings Drawer is visible
    const drawerHeader = page.getByRole('heading', { name: /Workspace Settings/i }).first();
    await expect(drawerHeader).toBeVisible();

    // 3. Verify visual appearance options are visible
    await expect(page.getByText('Interface Theme', { exact: true })).toBeVisible();
    await expect(page.getByText('Brand palette', { exact: true })).toBeVisible();
    await expect(page.getByText('UI Scale', { exact: true })).toBeVisible();

    // 5. Close settings drawer
    const closeSettingsButton = page.locator('button[aria-label="Close settings panel"]').first();
    await expect(closeSettingsButton).toBeVisible();
    await closeSettingsButton.click();
    await expect(drawerHeader).not.toBeVisible();

    // 6. Navigate to Account Center Profile page
    await page.goto('/app/profile', { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Wait for Account Center header or navigation
    await page.getByRole('heading', { name: /Account Center/i }).first().waitFor({ state: 'visible', timeout: 30000 });

    // Verify that the "Settings" navigation option is NOT present in the navigation list
    const settingsNavOption = page.locator('nav').getByText('Settings', { exact: true });
    await expect(settingsNavOption).toHaveCount(0);
  });
});
