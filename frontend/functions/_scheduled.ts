/**
 * Daily Maintenance Cron Handler (Pages Function)
 *
 * Handles the Cloudflare Pages Cron Trigger configured in wrangler.jsonc:
 *   "triggers": { "crons": ["0 6 * * *"] }
 *
 * This runs at 06:00 UTC daily and performs:
 *  - R2 cleanup (all buckets) — delete expired objects
 *  - Abuse score decay — auto-unsuspend users after good behavior
 *  - Payment dunning — retry failed payments
 *  - Queue health check — verify queue consumer is active
 *  - Studio cleanup — orphaned sessions, expired presets, R2 artifacts
 *
 * This handler exists because Cloudflare Pages routes cron events via Pages
 * Functions. The `entry.worker.ts` `scheduled()` handler is the canonical
 * cron handler compiled into the React Router worker, but having this
 * dedicated Pages Function ensures reliable cron event delivery in Pages
 * deployments.
 */

import { setEnv } from "../src/server/utils/env";

export async function scheduled(
  event: { cron?: string; type: "scheduled" },
  env: Record<string, unknown>,
  ctx: ExecutionContext,
): Promise<void> {
  // Initialize env bindings so getEnv()/getEnvOrThrow()/process.env
  // all resolve correctly (same as initEnv() in entry.worker.ts does).
  setEnv(env);
  for (const key of Object.keys(env)) {
    const value = env[key];
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      (process.env as Record<string, string>)[key] = String(value);
    }
  }

  ctx.waitUntil(
    (async () => {
      const { runDailyMaintenance } = await import(
        "../src/server/cron/daily"
      );
      await runDailyMaintenance(env, ctx);
    })(),
  );
}
