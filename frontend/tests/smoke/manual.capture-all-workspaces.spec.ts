import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { ensureStudioSmokeAuthenticated, resolveStudioSmokeCredentials } from './smokeAuth';

const ROUTE_TIMEOUT_MS = 60_000;
const outputDir = path.resolve(process.cwd(), 'public/screenshots/audit');

const stabilizeWorkspace = async (page: any): Promise<void> => {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation-duration: 0s !important;
        animation-delay: 0s !important;
        transition-duration: 0s !important;
        caret-color: transparent !important;
      }
      html {
        scroll-behavior: auto !important;
      }
    `,
  }).catch(() => undefined);
  await page.waitForTimeout(2000);
};

test('capture all workspaces and their options for audit', async ({ page }) => {
  test.setTimeout(300_000);

  // Debugging console messages and network requests
  page.on('console', (msg: any) => console.log(`[PAGE LOG] ${msg.type()}: ${msg.text()}`));
  page.on('pageerror', (err: any) => console.error(`[PAGE ERROR] ${err.message}`));
  page.on('response', async (res: any) => {
    if (res.url().includes('/api/auth/')) {
      try {
        console.log(`[API RESPONSE] ${res.url()} -> Status ${res.status()} -> ${await res.text()}`);
      } catch (e) {}
    }
  });

  const credentials = resolveStudioSmokeCredentials();
  if (!credentials) {
    throw new Error('PLAYWRIGHT_ADMIN_EMAIL and PLAYWRIGHT_ADMIN_PASSWORD must be configured.');
  }

  await fs.mkdir(outputDir, { recursive: true });

  // Log in and go to studio
  console.log('Logging in...');
  await ensureStudioSmokeAuthenticated(page, credentials, { preloadWritingSurface: false });
  await page.goto('/app/studio', { waitUntil: 'load', timeout: ROUTE_TIMEOUT_MS });
  await stabilizeWorkspace(page);

  // 1. Studio Workspace - Default View
  console.log('Capturing Studio Workspace...');
  await page.screenshot({ path: path.join(outputDir, '1_studio_default.png'), fullPage: false });

  // Capture Right Panel Tabs in Studio
  const tabs = ['voices', 'presets', 'settings', 'mix', 'translate', 'history'];
  for (const tab of tabs) {
    const tabSelector = `button[data-testid="right-rail-tab-${tab}"], button:has-text("${tab.charAt(0).toUpperCase() + tab.slice(1)}")`;
    const tabBtn = page.locator(tabSelector).first();
    if (await tabBtn.isVisible()) {
      console.log(`Clicking Studio right panel tab: ${tab}`);
      await tabBtn.click({ force: true });
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.join(outputDir, `1_studio_${tab}.png`), fullPage: false });
    }
  }

  // 2. Novels Workspace
  console.log('Navigating to Novels Workspace...');
  await page.goto('/app/library', { waitUntil: 'load', timeout: ROUTE_TIMEOUT_MS });
  await stabilizeWorkspace(page);
  await page.screenshot({ path: path.join(outputDir, '2_novels_library.png'), fullPage: false });

  // 3. Voices Workspace
  console.log('Navigating to Voices Workspace...');
  await page.goto('/app/voices', { waitUntil: 'load', timeout: ROUTE_TIMEOUT_MS });
  await stabilizeWorkspace(page);
  await page.screenshot({ path: path.join(outputDir, '3_voices_workspace.png'), fullPage: false });

  // 4. History Workspace
  console.log('Navigating to History Workspace...');
  await page.goto('/app/history', { waitUntil: 'load', timeout: ROUTE_TIMEOUT_MS });
  await stabilizeWorkspace(page);
  await page.screenshot({ path: path.join(outputDir, '4_history_workspace.png'), fullPage: false });

  // 5. Billing Workspace
  console.log('Navigating to Billing Workspace...');
  await page.goto('/app/billing', { waitUntil: 'load', timeout: ROUTE_TIMEOUT_MS });
  await stabilizeWorkspace(page);
  await page.screenshot({ path: path.join(outputDir, '5_billing_workspace.png'), fullPage: false });

  // 6. Admin Workspace
  console.log('Navigating to Admin Workspace...');
  await page.goto('/app/admin', { waitUntil: 'load', timeout: ROUTE_TIMEOUT_MS });
  await stabilizeWorkspace(page);
  await page.screenshot({ path: path.join(outputDir, '6_admin_workspace.png'), fullPage: false });

  console.log('All screenshots captured successfully.');
});
