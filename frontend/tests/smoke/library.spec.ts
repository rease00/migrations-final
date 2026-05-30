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
      
      // Verify V2 app switcher button is visible
      const switcherButton = page.getByRole('button', { name: 'Switch to Studio App' });
      await expect(switcherButton).toBeVisible();
      
      // Wait for layout rendering stability and take a screenshot
      await page.waitForTimeout(2000);
      const screenshotPath = 'C:\\Users\\1wasi\\.gemini\\antigravity\\brain\\3d865439-c443-4145-9ca1-b3a498dada43\\v2-library-header.png';
      await page.screenshot({ path: screenshotPath });
      console.log(`[test] Saved V2 Library screenshot to ${screenshotPath}`);

      // Verify click navigates to Studio
      await switcherButton.click();
      await page.waitForURL(/\/app\/studio/, { timeout: 15000 });
      await expect(page.locator('.vf-studio-grid, .vf-editor-shell').first()).toBeVisible({ timeout: 20000 });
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
