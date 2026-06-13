// Webhook handler for Stripe billing events
// Extracted from route file to avoid React Router client build transform issues

import { apiHandler } from "../../app/src/server/middleware/apiWrapper";

// Export the webhook handler wrapped with bypassAuth option
export function createWebhookHandler() {
  return apiHandler(
    async (request: Request, _user: unknown, _params: unknown, ctx: Record<string, unknown>) => {
      // Webhook processing will be handled inline in the route
      // This is just a wrapper factory
      return new Response("ok", { status: 200 });
    },
    { bypassAuth: true }
  );
}
