import type { ActionFunctionArgs } from "react-router";
import { createLogger, type LogContext } from "../../src/server/observability/logger";
import { respond } from "../../src/server/middleware/response";

const feLog = createLogger("api.frontend-errors");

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
    feLog.error("frontend_error", body as LogContext);
    return respond({ ok: true });
  } catch {
    return respond({ ok: false }, 400);
  }
};
