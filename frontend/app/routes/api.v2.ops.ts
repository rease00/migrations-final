import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { respond, respondError, ErrorCode } from "../../src/server/middleware/response";
import { handleHealthCheck } from "../../src/server/observability/health";
import { createLogger } from "../../src/server/observability/logger";
import { getTursoClient } from "@/shared/db/client";

const log = createLogger("api.ops");

const APP_VERSION = "0.1.0";
const SERVER_START_MS = Date.now();

const CANONICAL_API_FAMILIES = Object.freeze({
  account: "/api/v2/account",
  billing: "/api/v2/billing",
  studio: "/api/v2/studio",
  library: "/api/v2/library",
  publishing: "/api/v2/publishing",
  voiceClone: "/api/v2/voice-clone",
  admin: "/api/v2/admin",
  ops: "/api/v2/ops",
});

const LEGACY_PROXY_BASE = "/api/backend";

const REPLATFORM_CONTRACT_DOMAINS = [
  {
    domain: "account",
    phase: 2,
    canonicalBase: CANONICAL_API_FAMILIES.account,
    legacyPrefixes: ["/account", "/auth", "/kyc", "/withdrawal"],
    status: "migrating",
    notes: [
      "Canonical account bootstrap, profile, entitlements, notifications, delete, reader legal-ack, and support endpoints now live in Next.js.",
      "Legacy account catchall remains for rollback and any tail paths that have not been cut over yet.",
    ],
  },
  {
    domain: "billing",
    phase: 2,
    canonicalBase: CANONICAL_API_FAMILIES.billing,
    legacyPrefixes: ["/billing"],
    status: "migrating",
    notes: [
      "Billing account summary, checkout, portal, subscription, token-pack, wallet conversion, and webhook routes now have native Next.js handlers.",
      "The compatibility proxy still covers remaining billing fallbacks and proxy-mode account billing rollouts.",
      "Stripe and Razorpay server clients should converge behind Next.js routes in the next migration slice.",
    ],
  },
  {
    domain: "studio",
    phase: 3,
    canonicalBase: CANONICAL_API_FAMILIES.studio,
    legacyPrefixes: ["/ai", "/health", "/routing", "/runtime", "/tts"],
    status: "migrating",
    notes: [
      "Canonical studio TTS, novel jobs, long-text, stream, export, and modernize paths now exist under the Cloudflare-native /api/v2/studio surface.",
      "The compatibility proxy still serves legacy ai, health, routing, runtime, and tts roots for launch overlap.",
      "Heavy media work can stay behind provider APIs or managed runtimes while product-facing routes converge in the Workers runtime.",
    ],
  },
  {
    domain: "library",
    phase: 4,
    canonicalBase: CANONICAL_API_FAMILIES.library,
    legacyPrefixes: ["/reader", "/v1/reader"],
    status: "migrating",
    notes: [
      "Reader object delivery and legal acknowledgement now have first-party native surfaces.",
      "The compatibility /api/v2/library proxy still requires an external backend for unmigrated reader flows.",
      "Full reader dashboard, sessions, uploads, and commercial checks still need domain-by-domain migration.",
    ],
  },
  {
    domain: "voice-clone",
    phase: 5,
    canonicalBase: CANONICAL_API_FAMILIES.voiceClone,
    legacyPrefixes: ["/voice-clone", "/voice-lab"],
    status: "migrating",
    notes: [
      "Voice clone artifacts are now stored in the D1 voice_clone_artifacts table with full CRUD operations.",
      "Voice clone job records are persisted to D1 via the dedicated voice_clone_jobs table in addition to the domain job store.",
      "The domain job store also works with D1 via the native adapter across all domains.",
      "Proxy mode is launch-safe only when VF_MEDIA_BACKEND_URL is configured to a real compatibility backend.",
    ],
  },
  {
    domain: "admin",
    phase: 7,
    canonicalBase: CANONICAL_API_FAMILIES.admin,
    legacyPrefixes: ["/admin", "/runtime", "/routing"],
    status: "migrating",
    notes: [
      "Canonical admin routes now dispatch natively inside the Workers runtime with VF_ADMIN_OPS_MODE proxy fallback.",
      "Legacy admin proxy remains available for rollback during the migration window.",
    ],
  },
  {
    domain: "ops",
    phase: 7,
    canonicalBase: CANONICAL_API_FAMILIES.ops,
    legacyPrefixes: ["/health", `${LEGACY_PROXY_BASE}`],
    status: "cutover-ready",
    notes: [
      "Health, contracts inventory, and guardian routes now exist as native handlers.",
      "Legacy ops proxy remains available only as rollback compatibility during the migration window.",
    ],
  },
];

export const loader = apiHandler(
  async (request, _user, _params, ctx) => {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // Simple liveness probe — delegate to handleHealthCheck for basic checks
    if (pathname === "/health" || pathname === "/api/health") {
      return handleHealthCheck({
        service: "v-flow-ai",
        version: APP_VERSION,
        startupTime: SERVER_START_MS,
      });
    }

    const env = ctx.env as Record<string, unknown>;

    const nodeEnv = String(env.NODE_ENV || "production").trim();

    const environment = String(env.ENVIRONMENT || nodeEnv).trim();

    // ── DB connectivity check ──
    let dbStatus: { ok: boolean; latencyMs?: number; error?: string } = {
      ok: false,
    };
    const dbStart = Date.now();
    try {
      const db = getTursoClient();
      await db.execute({ sql: "SELECT 1", args: [] });
      dbStatus = { ok: true, latencyMs: Date.now() - dbStart };
    } catch (err) {
      dbStatus = {
        ok: false,
        latencyMs: Date.now() - dbStart,
        error: err instanceof Error ? err.message : String(err),
      };
    }

    // ── KV connectivity check ──
    const kv = env.CACHE as { get?: Function; put?: Function } | undefined;
    let kvStatus: {
      ok: boolean;
      available: boolean;
      latencyMs?: number;
      error?: string;
    } = {
      ok: false,
      available: false,
    };
    if (kv) {
      const kvStart = Date.now();
      try {
        await kv.get!("__health_check__");
        kvStatus = {
          ok: true,
          available: true,
          latencyMs: Date.now() - kvStart,
        };
      } catch (err) {
        kvStatus = {
          ok: false,
          available: true,
          latencyMs: Date.now() - kvStart,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    } else {
      kvStatus = { ok: true, available: false };
    }

    const uptimeMs = Date.now() - SERVER_START_MS;

    const runtimeInfo = {
      active: true,
      mode: "cloudflare-native",
      deploymentTarget: "cloudflare-workers",
      nextRuntime: "workerd",
      nodeEnv,
      environment,
      cloudflareWorkers: { supported: true, standaloneOutput: true },
      cloudRun: { supported: false, standaloneOutput: true },
      nativeLaunchReady: true,
      legacyProxyBase: LEGACY_PROXY_BASE,
      legacyProxyConfigured: false,
      legacyProxyLocalDevFallbackEnabled: false,
      legacyProxyLaunchReady: true,
      canonicalFamilies: CANONICAL_API_FAMILIES,
    };

    if (
      pathname.endsWith("/v2/ops/health") ||
      pathname === "/api/v2/ops/health"
    ) {
      const allHealthy = dbStatus.ok && kvStatus.ok;
      return respond({
        service: "voice-flow-next-control-plane",
        version: APP_VERSION,
        status: allHealthy ? "healthy" : "degraded",
        environment,
        uptimeMs,
        uptimeReadable: formatUptime(uptimeMs),
        checkedAt: new Date().toISOString(),
        checks: {
          database: dbStatus,
          kv: kvStatus,
        },
        runtime: runtimeInfo,
      });
    }

    if (
      pathname.endsWith("/v2/ops/contracts") ||
      pathname === "/api/v2/ops/contracts"
    ) {
      return respond({
        generatedAt: new Date().toISOString(),
        runtime: runtimeInfo,
        domains: REPLATFORM_CONTRACT_DOMAINS,
      });
    }

    return respondError("Not Found", 404);
  },
  { bypassAuth: true },
);

/** Format milliseconds as a human-readable uptime string (e.g. "2h 15m 30s"). */
/**
 * Action handler for ops endpoints that require mutation (POST).
 * Currently supports the frontend error telemetry ingestion endpoint.
 */
export const action = apiHandler(
  async (request, _user, _params, ctx) => {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // POST /api/v2/ops/guardian/frontend-errors
    if (
      pathname.endsWith("/ops/guardian/frontend-errors") ||
      pathname === "/api/v2/ops/guardian/frontend-errors"
    ) {
      try {
        const body = await request.json();
        log.info("frontend_error_reported", {
          message: String((body as Record<string, unknown>)?.message ?? ""),
          route: String((body as Record<string, unknown>)?.route ?? ""),
          severity: String((body as Record<string, unknown>)?.severity ?? "error"),
          timestamp: String((body as Record<string, unknown>)?.timestamp ?? ""),
        });
        return respond({ ok: true });
      } catch (err) {
        log.error("frontend_error_parse_failed", {
          error: err instanceof Error ? err.message : String(err),
        });
        return respondError("Invalid error payload", 400, undefined, ErrorCode.VALIDATION_ERROR);
      }
    }

    return respondError("Not Found", 404, undefined, ErrorCode.NOT_FOUND);
  },
  { bypassAuth: true },
);

function formatUptime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);
  return parts.join(" ");
}
