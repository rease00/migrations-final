import { test, expect, type Page } from '@playwright/test';
import { ensureStudioSmokeAuthenticated, resolveStudioSmokeCredentials } from './smokeAuth';

const ROUTE_TIMEOUT_MS = 20_000;

const waitForLibrarySurface = async (page: Page) => {
  await Promise.any([
    page.getByTestId('readers-subnav').first().waitFor({ state: 'visible', timeout: ROUTE_TIMEOUT_MS }),
    page.getByRole('heading', { name: /^(Library|Novel)$/i }).first().waitFor({ state: 'visible', timeout: ROUTE_TIMEOUT_MS }),
  ]);
};

test.describe('Library Page', () => {
  test('should navigate to library and verify all sections', async ({ page }) => {
    test.setTimeout(120_000);
    const credentials = resolveStudioSmokeCredentials();
    test.skip(!credentials, 'Missing Playwright admin credentials for authenticated smoke coverage.');
    await ensureStudioSmokeAuthenticated(page, credentials!, { preloadWritingSurface: false });

    await page.goto('/app/library');
    await waitForLibrarySurface(page);

    const legacySurfaceVisible = await page.getByTestId('readers-subnav').first().isVisible().catch(() => false);
    if (!legacySurfaceVisible) {
      await expect(page.getByRole('heading', { name: /^(Library|Novel)$/i })).toBeVisible();
      await expect(page.getByRole('button', { name: /Favorites/i })).toBeVisible();
      
      // Click Account tab in V2 Hub
      const accountTab = page.getByRole('button', { name: 'Account' });
      await expect(accountTab).toBeVisible();
      await accountTab.click();
      
      // Inside Account Center, select Preferences tab
      const preferencesTab = page.getByRole('button', { name: 'Preferences' });
      await expect(preferencesTab).toBeVisible();
      await preferencesTab.click();
      
      // Verify preferences elements
      await expect(page.getByRole('heading', { name: 'Appearance Settings' })).toBeVisible();
      await expect(page.getByText('Interface Theme', { exact: true })).toBeVisible();
      await expect(page.getByText('Brand Palette', { exact: true })).toBeVisible();
      
      // Interact with light/dark/system theme button
      const lightThemeButton = page.getByRole('button', { name: 'light', exact: true });
      await expect(lightThemeButton).toBeVisible();
      await lightThemeButton.click();
      
      // Click a brand palette
      const neonPalette = page.getByRole('button', { name: 'Neon Pulse' });
      await expect(neonPalette).toBeVisible();
      await neonPalette.click();

      // Click font scale 110%
      const fontScale110 = page.getByRole('button', { name: '110%' });
      await expect(fontScale110).toBeVisible();
      await fontScale110.click();

      // Take a high-quality screenshot of the completed Preferences screen
      await page.waitForTimeout(2000);
      const preferencesScreenshotPath = 'C:\\Users\\1wasi\\.gemini\\antigravity\\brain\\3d865439-c443-4145-9ca1-b3a498dada43\\v2-preferences-appearance.png';
      await page.screenshot({ path: preferencesScreenshotPath });
      console.log(`[test] Saved Preferences screenshot to ${preferencesScreenshotPath}`);
      
      // Verify V2 app switcher button is visible
      const switcherButton = page.getByRole('button', { name: 'Switch to Studio App' });
      await expect(switcherButton).toBeVisible();

      // Verify click navigates to Studio
      await switcherButton.click();
      await page.waitForURL(/\/app\/studio/, { timeout: 25000 });
      await expect(page).toHaveURL(/\/app\/studio/);
      return;
    }

    await page.getByText('Browse', { exact: true }).first().click();
    await expect(page.locator('input[placeholder^="Search books"]')).toBeVisible();

    await page.getByText('Favorites', { exact: true }).first().click();
    // Favorites might not have search books, so we just wait for something stable
    await page.waitForTimeout(500);

    await page.getByTestId('readers-writer-trigger').click();
    await expect(page.getByTestId('readers-writer-tab')).toBeVisible();

    await page.getByText('AI Chat', { exact: true }).first().click();
    await expect(page.locator('text=V Flow Librarian').first()).toBeVisible();
  });
});
