import { test, expect } from "@playwright/test";

test.describe("V2 Ops API routes", () => {
  test("GET /api/v2/ops/health returns health status", async ({ page }) => {
    const response = await page.goto("/api/v2/ops/health");
    expect(response?.status()).toBe(200);
    const body = await response?.json();
    expect(body.ok).toBe(true);
    expect(body.service).toBe("voice-flow-next-control-plane");
    expect(body.runtime.active).toBe(true);
  });

  test("GET /api/v2/ops/contracts returns contracts schema", async ({ page }) => {
    const response = await page.goto("/api/v2/ops/contracts");
    expect(response?.status()).toBe(200);
    const body = await response?.json();
    expect(body.domains).toBeDefined();
    expect(body.domains.length).toBeGreaterThan(0);
    expect(body.domains[0].domain).toBe("account");
  });
});
