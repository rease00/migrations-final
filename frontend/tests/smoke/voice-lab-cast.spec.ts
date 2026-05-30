import { expect, test } from '@playwright/test';
import { ensureStudioSmokeAuthenticated, resolveStudioSmokeCredentials } from './smokeAuth';

const ROUTE_TIMEOUT_MS = 45_000;

test.describe("Voice Lab & Cast & Crew Integration Tests", () => {
  test.beforeEach(async ({ page }) => {
    // Increase test timeout to allow complete login handoff and visual rendering to complete safely
    test.setTimeout(90_000);
    const credentials = resolveStudioSmokeCredentials();
    test.skip(!credentials, 'Missing Playwright credentials for authenticated smoke coverage.');
    await ensureStudioSmokeAuthenticated(page, credentials!, { preloadWritingSurface: false });
  });

  test("can navigate to Voice Lab tab and render Voice Cloning workspace", async ({ page }) => {
    // Page is already logged in and at /app/studio by beforeEach.
    // Verify left rail tab "Voice Lab" button is visible using title selector and click it.
    const voiceLabTab = page.locator('button[title="Voices"], a[title="Voices"], button[title="Voice Lab"], a[title="Voice Lab"]').first();
    await expect(voiceLabTab).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });
    await voiceLabTab.click();

    // URL should transition to /app/voices
    await expect(page).toHaveURL(/.*\/app\/voices.*/, { timeout: 15000 });

    // Click on the "Clone" sub-tab within Voices workspace to display voice cloning workspace
    const cloneTab = page.locator('button:has-text("Clone")').first();
    await expect(cloneTab).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });
    await cloneTab.click();

    // Verify Voice Cloning workspace elements are rendered (e.g. text "Benchmarking" or "Cloning")
    const voiceLabHeading = page.locator('p:has-text("Voice-cloning safety and consent"), h3:has-text("Cloning result")').first();
    await expect(voiceLabHeading).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });
  });

  test("Studio V2 Cast & Crew drawer renders speakers and cloning buttons when Multi-Speaker is toggled", async ({ page }) => {
    // Page is already logged in and at /app/studio.
    // Verify that single-speaker mode is default (Right rail shows "Voices" tab trigger via title)
    const voicesTrigger = page.locator('button[title="Voices"]').first();
    await expect(voicesTrigger).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });

    // Find the Multi-Speaker toggle button
    const multiSpeakerToggle = page.locator('button:has-text("Multi-Speaker")').first();
    await expect(multiSpeakerToggle).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });

    // Enable Multi-Speaker Mode
    const innerText = await multiSpeakerToggle.innerText();
    const isAlreadyOn = innerText.toLowerCase().includes('on');
    if (!isAlreadyOn) {
      await multiSpeakerToggle.click();
      await page.waitForTimeout(2000);
    }

    // Right rail tab trigger should dynamically update its title to "Cast"
    const castTrigger = page.locator('button[title="Cast"], button[title="Cast & Crew"]').first();
    await expect(castTrigger).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });

    // Click on Cast to open the right rail drawer
    await castTrigger.click();
    await page.waitForTimeout(2000);

    // The drawer should open and display "Cast & Crew" header
    const drawerHeader = page.locator('h3:has-text("Cast & Crew")').first();
    await expect(drawerHeader).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });

    // Verify presence of "AI Voice Caster" block or auto-assign options
    const aiCasterText = page.locator('h4:has-text("AI Voice Caster")').first();
    await expect(aiCasterText).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });

    // Verify "AI Auto" assign button is present and active
    const aiAutoButton = page.locator('button:has-text("AI Auto")').first();
    await expect(aiAutoButton).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });
    
    // Check that we list detected speakers or show "No Speakers Detected" placeholder
    const placeholder = page.locator('p:has-text("No Speakers Detected"), span:has-text("Narrator")').first();
    await expect(placeholder).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });
  });
});
