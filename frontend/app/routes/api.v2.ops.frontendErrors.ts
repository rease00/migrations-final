import type { ActionFunctionArgs } from "react-router";
import { respond } from "../../src/server/middleware/response";

/**
 * POST /api/v2/ops/frontend-errors
 *
 * Ingests front-end error telemetry reports from client-side code.
 * Logs server-side and returns acknowledgment. This is a best-effort
 * endpoint — never throw or block on failures.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  try {
    const body = await request.json();
    console.error("[FRONTEND_ERROR]", JSON.stringify(body));
    return respond({ ok: true });
  } catch {
    return respond({ ok: false }, 400);
  }
};
