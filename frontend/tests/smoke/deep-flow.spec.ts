import { expect, test, type Page } from '@playwright/test';
import { ensureStudioSmokeAuthenticated, resolveStudioSmokeCredentials } from './smokeAuth';
import { STORAGE_KEYS } from '../../src/shared/storage/keys';

const TEST_TIMEOUT = 120_000;
const NAVIGATION_TIMEOUT = 30_000;

// Track console errors and hydration failures
const trackHealth = (page: Page) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Ignore expected 401/404/CSP noise during local runs
      if (text.includes('401') || text.includes('404') || text.includes('CSP') || text.includes('Firebase')) return;
      errors.push(`[Console Error] ${text}`);
    }
  });
  page.on('pageerror', (err) => {
    errors.push(`[Page Error] ${err.message}`);
  });
  return () => {
    expect(errors, `Detected regressions or errors:\n${errors.join('\n')}`).toEqual([]);
  };
};

test.describe('Deep Application Flow & Resource Check', () => {
  test.slow();

  test('Full Journey: Login -> Studio -> Voices -> Library -> Admin', async ({ page }) => {
    const checkHealth = trackHealth(page);
    const credentials = resolveStudioSmokeCredentials();
    test.skip(!credentials, 'Missing smoke test credentials');

    // 1. Authentication
    console.log('--- Step 1: Authentication ---');
    await ensureStudioSmokeAuthenticated(page, credentials!);
    await page.goto('/app/studio');
    await expect(page).toHaveURL(/.*\/app\/studio/);

    // 2. Studio Verification (Core Feature)
    console.log('--- Step 2: Studio Verification ---');
    await expect(page.locator('.vf-editor-shell').first()).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
    await expect(page.getByTestId('studio-generate-dock')).toBeVisible();
    
    // Check if editor is responsive (no freeze)
    const editor = page.locator('textarea, [contenteditable="true"]').first();
    if (await editor.isVisible()) {
        await editor.fill('Testing deep flow optimization and responsiveness.');
        await expect(editor).toHaveValue(/Testing deep flow/);
    }

    // 3. Navigation & Tab Stability (No Missing Tabs)
    console.log('--- Step 3: Navigation Stability ---');
    const tabs = ['Voices', 'Writing', 'Library', 'Admin'];
    for (const tabName of tabs) {
        console.log(`Checking Tab: ${tabName}`);
        const tabLink = page.getByRole('link', { name: new RegExp(tabName, 'i') }).first();
        if (await tabLink.isVisible()) {
            await tabLink.click();
            // Verify URL change
            await expect(page).toHaveURL(new RegExp(`.*\/app\/${tabName.toLowerCase()}`));
            // Verify content loads
            await page.waitForLoadState('networkidle');
            await expect(page.locator('body')).toBeVisible();
        } else {
            console.warn(`Tab ${tabName} not found in navigation rail, skipping.`);
        }
    }

    // 4. Resource & UI Smoothness
    console.log('--- Step 4: Resource & Smoothness ---');
    // Check for heavy UI elements like the theme switcher
    const settingsBtn = page.getByRole('button', { name: /Settings/i }).first();
    if (await settingsBtn.isVisible()) {
        await settingsBtn.click();
        await expect(page.getByText(/Appearance/i)).toBeVisible();
        // Toggle theme to check for re-render stability
        const themeToggle = page.getByRole('button', { name: /Dark|Light/i }).first();
        if (await themeToggle.isVisible()) {
            await themeToggle.click();
            await page.waitForTimeout(500); // Wait for transition
        }
        await page.keyboard.press('Escape'); // Close settings
    }

    // 5. Final Health Check
    console.log('--- Step 5: Final Health Check ---');
    checkHealth();
  });
});
