import { test, expect } from "@playwright/test";

test.describe("v2 AI API endpoints", () => {
  test("POST /api/v2/ai/generate-text returns 401 for unauthorized request", async ({ request }) => {
    const response = await request.post("/api/v2/ai/generate-text", {
      data: {
        prompt: "Hello",
      },
    });
    
    // It should be 401 Unauthorized because we didn't send a token
    expect(response.status()).toBe(401);
    
    const body = await response.json();
    expect(body.error).toContain("Missing Authorization");
  });

  test("POST /api/v2/ai/analyze-script returns 401 for unauthorized request", async ({ request }) => {
    const response = await request.post("/api/v2/ai/analyze-script", {
      data: {
        text: "Some script text",
      },
    });
    
    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body.error).toContain("Missing Authorization");
  });

  test("POST /api/v2/ai/generate-image returns 401 for unauthorized request", async ({ request }) => {
    const response = await request.post("/api/v2/ai/generate-image", {
      data: {},
    });
    
    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body.error).toContain("Missing Authorization");
  });
});
