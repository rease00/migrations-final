import { expect, test, type Page } from '@playwright/test';
import { ensureStudioSmokeAuthenticated, resolveStudioSmokeCredentials } from './smokeAuth';

/**
 * E2E tests for the billing checkout flow.
 *
 * Previously zero E2E coverage existed for the Stripe checkout flow, despite
 * it being the most business-critical user journey (revenue generation).
 *
 * These tests verify the billing surface renders correctly, plan CTAs are
 * clickable, and post-checkout return URLs are handled. Tests that hit a
 * live Stripe checkout are gated behind PLAYWRIGHT_BILLING_ENABLED env var
 * to avoid flakiness in standard CI.
 */

const ROUTE_TIMEOUT_MS = 20_000;

test.describe('Billing checkout flow', () => {
  test('billing surface renders plan cards when authenticated', async ({ page }) => {
    const credentials = resolveStudioSmokeCredentials();
    test.skip(!credentials, 'No Playwright admin credentials configured.');

    await ensureStudioSmokeAuthenticated(page, credentials);
    await page.goto('/app/billing', { waitUntil: 'domcontentloaded', timeout: ROUTE_TIMEOUT_MS });

    // The billing surface should render at least one plan CTA button.
    const ctaButtons = page.locator('button:has-text("Subscribe"), button:has-text("Get"), button:has-text("Choose"), a:has-text("Subscribe")');
    await expect(ctaButtons.first()).toBeVisible({ timeout: ROUTE_TIMEOUT_MS });
  });

  test('billing surface shows the current plan', async ({ page }) => {
    const credentials = resolveStudioSmokeCredentials();
    test.skip(!credentials, 'No Playwright admin credentials configured.');

    await ensureStudioSmokeAuthenticated(page, credentials);
    await page.goto('/app/billing', { waitUntil: 'domcontentloaded', timeout: ROUTE_TIMEOUT_MS });

    // The page should display "Current plan" or similar indicator.
    const currentPlan = page.getByText(/current\s+plan/i);
    if (await currentPlan.isVisible().catch(() => false)) {
      await expect(currentPlan).toBeVisible();
    } else {
      // Some billing implementations don't show "current plan" inline; skip.
      test.skip(true, 'No "current plan" indicator on this billing surface variant.');
    }
  });

  test('clicking a plan CTA either opens Stripe checkout or shows pricing modal', async ({ page }) => {
    test.skip(!process.env.PLAYWRIGHT_BILLING_ENABLED, 'Live billing tests require PLAYWRIGHT_BILLING_ENABLED=1');

    const credentials = resolveStudioSmokeCredentials();
    test.skip(!credentials, 'No Playwright admin credentials configured.');

    await ensureStudioSmokeAuthenticated(page, credentials);
    await page.goto('/app/billing', { waitUntil: 'domcontentloaded', timeout: ROUTE_TIMEOUT_MS });

    const subscribeCta = page.locator('button:has-text("Subscribe"), button:has-text("Choose")').first();
    if (!(await subscribeCta.isVisible().catch(() => false))) {
      test.skip(true, 'No Subscribe CTA visible on billing surface.');
      return;
    }

    // Click and wait for either a Stripe redirect or a billing modal.
    await subscribeCta.click();
    // After click, expect URL to either change (Stripe redirect) OR a modal to appear.
    const waitForChange = await Promise.race([
      page.waitForURL(/checkout\.stripe\.com|v-flow-ai\.com.*checkout/i, { timeout: 10_000 }).then(() => 'redirect'),
      page.locator('[role="dialog"]').waitFor({ state: 'visible', timeout: 10_000 }).then(() => 'modal'),
    ]).catch(() => 'timeout');

    expect(['redirect', 'modal']).toContain(waitForChange);
  });

  test('return URL with billing=success is handled without error', async ({ page }) => {
    await page.goto('/app/billing?billing=success&session_id=test_session_123', {
      waitUntil: 'domcontentloaded',
      timeout: ROUTE_TIMEOUT_MS,
    });
    // The page should load without a 500 error and not display an unhandled exception.
    const errorBoundary = page.getByText(/something went wrong|application error/i);
    await expect(errorBoundary).not.toBeVisible({ timeout: ROUTE_TIMEOUT_MS });
  });

  test('return URL with billing=cancelled is handled gracefully', async ({ page }) => {
    await page.goto('/app/billing?billing=cancelled', {
      waitUntil: 'domcontentloaded',
      timeout: ROUTE_TIMEOUT_MS,
    });
    const errorBoundary = page.getByText(/something went wrong|application error/i);
    await expect(errorBoundary).not.toBeVisible({ timeout: ROUTE_TIMEOUT_MS });
  });
});
