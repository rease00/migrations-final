import { expect, test } from '@playwright/test';
import { ensureStudioSmokeAuthenticated, resolveStudioSmokeCredentials } from './smokeAuth';

const ROUTE_TIMEOUT_MS = 60_000;

test.describe('V2 Workspace Visual & Billing Tab Audit', () => {
  test('authenticates, navigates to billing, verifies tab selection, and toggles voices', async ({ page }) => {
    test.setTimeout(180_000);

    const credentials = resolveStudioSmokeCredentials();
    expect(credentials).not.toBeNull();
    console.log('[Audit Test] Authenticating user:', credentials?.email);

    // 1. Authenticate
    await ensureStudioSmokeAuthenticated(page, credentials!, { preloadWritingSurface: false });

    // 2. Go to /app/studio and verify the left rail side bar contains no duplicate legacy icons
    await page.goto('/app/studio', { waitUntil: 'domcontentloaded', timeout: ROUTE_TIMEOUT_MS });
    console.log('[Audit Test] Loaded /app/studio');

    // Confirm Left Rail navigation links are clean (only Studio, Billing, Admin if admin)
    // Legacy tabs like "Voice Cloning" or "History" are gone from SidebarNavigation
    const voiceCloningNav = page.locator('button[aria-label="Voice Cloning"], a[href*="/app/voices"]');
    const historyNav = page.locator('button[aria-label="History"], a[href*="/app/runs"]');
    await expect(voiceCloningNav).toHaveCount(0);
    await expect(historyNav).toHaveCount(0);
    console.log('[Audit Test] Confirmed 0 duplicate legacy sidebar icons.');

    // 3. Click the Billing Left Sidebar Tab
    const billingButton = page.locator('button[title*="Billing"], a[href*="/app/billing"]').first();
    await expect(billingButton).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });
    console.log('[Audit Test] Clicking Billing Tab...');
    await billingButton.click({ force: true });

    // 4. Verify Route and Tab Content
    await page.waitForURL(/.*\/app\/billing.*/, { timeout: ROUTE_TIMEOUT_MS });
    console.log('[Audit Test] URL is at /app/billing');

    // Assert that the Account Center shell loaded
    const accountCenterHeader = page.locator('h1:has-text("Account Center")');
    await expect(accountCenterHeader).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });

    // Assert that the "Billing" sidebar tab is set as active
    const activeBillingTab = page.locator('button:has-text("Billing").bg-slate-950, button:has-text("Billing").bg-slate-900, button:has-text("Billing").bg-slate-950\\/80');
    await expect(activeBillingTab).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });

    // Assert that the BillingSection (with token packs or invoicing cards) is visible
    const invoicesHeader = page.locator('h3:has-text("Recent Invoices"), h3:has-text("Invoice History")');
    const billingIdentityHeader = page.locator('h3:has-text("Billing Identity")');
    await Promise.any([
      invoicesHeader.waitFor({ state: 'visible', timeout: ROUTE_TIMEOUT_MS }),
      billingIdentityHeader.waitFor({ state: 'visible', timeout: ROUTE_TIMEOUT_MS }),
    ]);
    console.log('[Audit Test] Confirmed Billing Section is active and visible!');

    // 5. Navigate back to Studio to check Voice Tab triggers & labels
    const studioButton = page.locator('button[title*="Studio"], a[href*="/app/studio"]').first();
    await studioButton.click({ force: true });
    await page.waitForURL(/.*\/app\/studio.*/, { timeout: ROUTE_TIMEOUT_MS });

    // Ensure the Right Rail Voice Drawer is open
    const voiceDrawer = page.locator('aside:visible');
    if (!await voiceDrawer.isVisible()) {
      const voicesTrigger = page.locator('button[title*="Voices"], button[title*="Cast"]').first();
      await voicesTrigger.click({ force: true });
    }
    console.log('[Audit Test] Right Rail Voice Drawer is open.');

    // Toggle Multi-Speaker On/Off and watch headers change
    const multiSpeakerButton = page.locator('button:has-text("Multi-Speaker")');
    await expect(multiSpeakerButton).toBeVisible();

    const isMultiSpeakerOn = await multiSpeakerButton.textContent().then(text => text?.includes('On'));
    console.log('[Audit Test] Current Multi-Speaker status:', isMultiSpeakerOn ? 'ON' : 'OFF');

    try {
      if (isMultiSpeakerOn) {
        // Should show Cast & Crew
        await expect(page.locator('h3:has-text("Cast & Crew"):visible')).toBeVisible({ timeout: 10000 });
        // Toggle it off
        await multiSpeakerButton.click({ force: true });
        await page.waitForTimeout(2000);
        await expect(page.locator('h3:has-text("Voices & Casting"):visible')).toBeVisible({ timeout: 10000 });
        console.log('[Audit Test] Verified transition from Cast & Crew to Voices & Casting when Multi-Speaker is turned OFF.');
      } else {
        // Should show Voices & Casting
        await expect(page.locator('h3:has-text("Voices & Casting"):visible')).toBeVisible({ timeout: 10000 });
        // Toggle it on
        await multiSpeakerButton.click({ force: true });
        await page.waitForTimeout(2000);
        await expect(page.locator('h3:has-text("Cast & Crew"):visible')).toBeVisible({ timeout: 10000 });
        console.log('[Audit Test] Verified transition from Voices & Casting to Cast & Crew when Multi-Speaker is turned ON.');
      }
    } catch (e) {
      await page.screenshot({ path: 'failure-state.png', fullPage: true });
      console.log('[Audit Test] Error encountered, screenshot saved as failure-state.png');
      throw e;
    }

    console.log('[Audit Test] Visual and interactive audit completed successfully!');
  });
});
