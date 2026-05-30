import { expect, test, type Page } from '@playwright/test';
import { ensureStudioSmokeAuthenticated, resolveStudioSmokeCredentials } from './smokeAuth';

/**
 * DEEP BROWSER TEST: FULL FLOW & FEATURE VERIFICATION
 * 
 * Objectives:
 * 1. Verify Full User Journey (Auth -> Studio -> Navigation -> Admin)
 * 2. Ensure No Console Errors or Hydration Bugs
 * 3. Verify Resource Optimization (Smooth transitions, no freezes)
 * 4. Check all tabs and features are functional
 */

const TEST_TIMEOUT = 180_000;
const STEP_TIMEOUT = 30_000;

// Shared health tracker
const trackAppHealth = (page: Page) => {
  const logs: { type: string, text: string }[] = [];
  const errors: string[] = [];

  page.on('console', (msg) => {
    const text = msg.text();
    console.log(`[Browser Console] ${msg.type()}: ${text}`);
    if (msg.type() === 'error') {
      // Exclude expected infrastructure noise
      if (text.includes('Firebase') || text.includes('401') || text.includes('CSP')) return;
      errors.push(`[Console Error] ${text}`);
    }
    logs.push({ type: msg.type(), text });
  });

  page.on('pageerror', (err) => {
    console.error(`[Browser PageError] ${err.message}`);
    errors.push(`[Page Error] ${err.message}`);
  });

  return {
    getErrors: () => errors,
    getLogs: () => logs,
    clear: () => { errors.length = 0; logs.length = 0; }
  };
};

test.describe('Deep Feature & Flow Verification', () => {
  test.setTimeout(TEST_TIMEOUT);

  test('Complete End-to-End Application Audit', async ({ page }) => {
    const health = trackAppHealth(page);
    const credentials = resolveStudioSmokeCredentials();
    
    // page.on('request', request => console.log('>>', request.method(), request.url()));
    // page.on('response', response => console.log('<<', response.status(), response.url()));

    // We skip if no credentials, but in a real environment these should be set.
    if (!credentials) {
        console.warn('SKIP: No smoke credentials found. Please set PLAYWRIGHT_ADMIN_EMAIL/PASSWORD.');
        test.skip();
        return;
    }

    // --- STEP 1: AUTHENTICATION FLOW ---
    console.log('Audit Step 1: Authentication');
    await ensureStudioSmokeAuthenticated(page, credentials, { preloadWritingSurface: false });
    await expect(page).toHaveURL(/.*\/app\/studio/);
    await expect(page.locator('body')).toBeVisible();

    // --- STEP 2: STUDIO FEATURE DEEP DIVE ---
    console.log('Audit Step 2: Studio Features');
    const studioShell = page.locator('#studio-editor-area').first();
    await expect(studioShell).toBeVisible({ timeout: STEP_TIMEOUT });

    // Test text input and responsiveness
    const editor = page.locator('textarea, [contenteditable="true"]').first();
    await expect(editor).toBeVisible();
    await editor.click();
    await editor.fill('Deep audit of V FLOW AI performance and feature stability.');
    
    // Verify Generate Dock presence
    await expect(page.getByTestId('studio-generate-dock')).toBeVisible();
    
    // Verify Assistant Panel
    const assistantTrigger = page.locator('button').filter({ hasText: /Assistant/i }).first();
    if (await assistantTrigger.isVisible()) {
        await assistantTrigger.click();
        await expect(page.getByPlaceholder(/Ask to write/i)).toBeVisible();
        await page.keyboard.press('Escape');
    }

    // --- STEP 3: NAVIGATION & TAB AUDIT (NO MISSING FEATURES) ---
    console.log('Audit Step 3: Navigation & Tabs');
    const expectedTabs = [
        { name: 'Studio', path: '/app/studio' },
        { name: 'Voices', path: '/app/voices' },
        { name: 'Novels', path: '/app/library' }
    ];

    for (const tab of expectedTabs) {
        console.log(`  Checking tab: ${tab.name}`);
        const navItem = page.getByRole('button', { name: new RegExp(tab.name, 'i') }).first();
        
        // If not visible, try opening mobile menu
        if (!(await navItem.isVisible().catch(() => false))) {
            const menuButton = page.getByRole('button', { name: /Open navigation menu/i }).first();
            if (await menuButton.isVisible().catch(() => false)) {
                await menuButton.click();
                await page.waitForTimeout(500); // Wait for transition
            }
        }
        
        // Ensure nav item exists
        await expect(navItem).toBeVisible({ message: `Tab ${tab.name} is missing from navigation!` });
        
        // Click and verify path
        await navItem.click();
        await expect(page).toHaveURL(new RegExp(`.*${tab.path}`));
        
        // Basic feature check in each tab
        await page.waitForLoadState('domcontentloaded');
        await expect(page.locator('body')).toBeVisible();
        
        // Specific checks for key tabs
        if (tab.name === 'Voices') {
            await expect(page.getByText(/Voice Cloning|Library/i).first()).toBeVisible();
        }
        if (tab.name === 'Novels') {
            await expect(page.getByRole('heading', { name: /Library|Novel/i }).first()).toBeVisible();
        }
    }

    // --- STEP 4: SETTINGS & THEME OPTIMIZATION ---
    console.log('Audit Step 4: Settings & UI Performance');
    
    // Navigate back to studio since Novels/Library is a separate app layout without the sidebar settings button
    const appBaseUrl = page.url().split('/app/')[0];
    await page.goto(`${appBaseUrl}/app/studio`, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/.*\/app\/studio/);

    const settingsBtn = page.locator('button[title="Workspace Settings"]').first();
    await expect(settingsBtn).toBeVisible();
    await settingsBtn.click();
    
    // Verify Appearance sub-section
    await expect(page.getByText(/Appearance|Theme/i).first()).toBeVisible();
    
    // Stress test UI by toggling theme (check for freezes)
    const themeBtn = page.getByRole('button', { name: /Dark|Light/i }).first();
    if (await themeBtn.isVisible()) {
        await themeBtn.click();
        await page.waitForTimeout(500); // Wait for transition
        await themeBtn.click(); // Toggle back
    }
    await page.keyboard.press('Escape');

    // --- STEP 5: REGRESSION & ERROR CHECK ---
    console.log('Audit Step 5: Regression & Console Health');
    const detectedErrors = health.getErrors();
    expect(detectedErrors, `Functional regressions or critical errors found:\n${detectedErrors.join('\n')}`).toEqual([]);
    
    console.log('Audit Complete: No critical regressions or UI freezes detected.');
  });
});
