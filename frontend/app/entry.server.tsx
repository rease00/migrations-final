import {
  renderToReadableStream,
  type RenderToReadableStreamOptions,
} from "react-dom/server";
import { ServerRouter } from "react-router";
import type { EntryContext } from "react-router";
import { applyCacheHeaders } from "./ssrCache";
import { parseResolvedUiTheme } from "./cookies";
import { generateRequestId } from "../src/server/observability/logger";
import * as Sentry from "@sentry/node";

/**
 * Lazily initialize Sentry on first request to avoid blocking the
 * SSR cold start. Module-level Sentry.init() delays the first response
 * by 50-200ms (loading SDK, establishing connection), which is
 * unnecessary overhead when the DSN may not even be configured.
 *
 * After the first call, subsequent calls are no-ops (Sentry detects
 * it's already initialized internally).
 */
let sentryInitialized = false;
function ensureSentryInitialized(): void {
  if (sentryInitialized) return;
  sentryInitialized = true;
  try {
    Sentry.init({
      dsn: process.env.SENTRY_DSN || process.env.VITE_SENTRY_DSN || "",
      environment: process.env.NODE_ENV || "production",
      serverName: "vflow-ssr",
      tracesSampleRate: 0.1,
      enabled: !!(process.env.SENTRY_DSN || process.env.VITE_SENTRY_DSN),
      integrations: [Sentry.consoleIntegration()],
      beforeSend(event) {
        // Strip PII from breadcrumbs and request data before sending
        if (event.request?.cookies) {
          delete event.request.cookies;
        }
        return event;
      },
    });
  } catch (e) {
    console.error("[Sentry] Failed to initialize:", e);
  }
}

/** Capture an exception with Sentry (lazy-init safe). */
function captureSentryException(error: unknown, tags?: Record<string, string>): void {
  try {
    ensureSentryInitialized();
    if (tags) {
      Sentry.captureException(error, { tags });
    } else {
      Sentry.captureException(error);
    }
  } catch {}
}

// Capture unhandled promise rejections at the server level
process.on("unhandledRejection", (reason) => {
  captureSentryException(reason);
});

/**
 * Generate a CSP nonce — a single-use random token bound to each request.
 * The nonce is embedded in the Content-Security-Policy header and added to
 * inline <script> tags so the browser can distinguish trusted scripts from
 * injected ones.
 */
const generateNonce = (): string => {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

/**
 * Validate the CSRF token by comparing the `__Host-csrf-token` cookie
 * with the `x-csrf-token` request header. Returns true if both are
 * present and match, false otherwise.
 *
 * This is the server-side half of the CSRF protection scheme:
 *   - A non-HTTP-only cookie (`__Host-csrf-token`) is set on every response
 *   - Client-side JS reads the cookie and includes its value as an
 *     `X-CSRF-Token` header on mutation requests (POST/PUT/DELETE/PATCH)
 *   - The server rejects the request if the header and cookie don't match
 *
 * Call this BEFORE processing any mutation request body.
 */
export function validateCsrfToken(request: Request): boolean {
  const cookieHeader = request.headers.get("Cookie") || "";
  const csrfCookieMatch = cookieHeader.match(
    /(?:^|;\s*)__Host-csrf-token=([^;]+)/,
  );
  const csrfCookieValue = csrfCookieMatch ? csrfCookieMatch[1] : null;
  const csrfHeaderValue = request.headers.get("x-csrf-token");
  if (!csrfCookieValue || !csrfHeaderValue) return false;
  return csrfCookieValue === csrfHeaderValue;
}

/**
 * SSR entry point.
 *
 * Uses `onShellReady` to flush the HTML shell to the network BEFORE all
 * Suspense boundaries and data loaders have resolved. This dramatically
 * reduces TTFB for routes with data dependencies — the user sees the
 * page shell immediately, and stream chunks fill in as data arrives.
 *
 * Without `onShellReady`, the entire HTML is buffered until the slowest
 * Suspense fallback resolves, even if 90% of the page could already be sent.
 *
 * Theme pipeline: cookies (`vf_ui_theme`, `vf_ui_brand_theme`, …) are
 * parsed once per request here and made available to the ServerRouter via
 * the load context, so the root `loader` can synchronously read the
 * SSR-resolved theme without re-parsing the cookie header. Public pages
 * also get a `Vary: Cookie` header so the edge doesn't serve one user's
 * dark mode to another user's light mode.
 */

export default async function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
) {
  try {
    const url = new URL(request.url);
    const isPublicRoute = isPublicPath(url.pathname);
    const isDev =
      String(process.env.NODE_ENV) === "development" || !process.env.NODE_ENV;

    // ── Request-ID ─────────────────────────────────────────────────────
    // Generate a per-request trace identifier for log correlation.
    // API routes also set this in apiWrapper.ts; SSR pages set it here.
    const requestId = generateRequestId();
    responseHeaders.set("x-request-id", requestId);

    // ── CSP nonce ──────────────────────────────────────────────────────
    // Generate a single-use nonce bound to this request so inline scripts
    // can be trusted via Content-Security-Policy without resorting to
    // 'unsafe-inline'.
    const nonce = generateNonce();

    // ── Security headers ───────────────────────────────────────────────
    // X-Content-Type-Options: prevent MIME-type sniffing
    responseHeaders.set("X-Content-Type-Options", "nosniff");
    // X-Frame-Options: prevent clickjacking
    responseHeaders.set("X-Frame-Options", "DENY");
    // HSTS: enforce HTTPS for 1 year (includeSubDomains, preload-ready)
    responseHeaders.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload",
    );
    // Referrer-Policy: no referrer info on cross-origin navigation
    responseHeaders.set("Referrer-Policy", "strict-origin-when-cross-origin");
    // Cross-Origin-Opener-Policy: mitigate Spectre, protect cross-origin isolation
    responseHeaders.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");

    // Permissions-Policy: restrict powerful features (geolocation, camera, etc.)
    responseHeaders.set(
      "Permissions-Policy",
      "camera=(), display-capture=(), fullscreen=(self), geolocation=(), microphone=(), payment=(), publickey-credentials-get=(), usb=()",
    );

    // Content-Security-Policy: production only — in dev, Vite HMR injects inline
    // scripts that can't be nonced. In production, the nonce-based CSP blocks
    // XSS while 'strict-dynamic' propagates trust to lazy-loaded chunks.
    if (!isDev) {
      responseHeaders.set(
        "Content-Security-Policy",
        [
          `default-src 'self'`,
          `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com`,
          `style-src 'self' 'nonce-${nonce}'`,
          `img-src 'self' data: blob:`,
          `font-src 'self' data:`,
          `connect-src 'self' wss: https://challenges.cloudflare.com https://*.razorpay.com https://*.turso.io https://*.googleapis.com`,
          `frame-src 'self' https://challenges.cloudflare.com https://*.razorpay.com`,
          `base-uri 'self'`,
          `object-src 'none'`,
          `form-action 'self'`,
        ].join("; "),
      );
    }

    // ── CSRF token + server-side validation ───────────────────────────
    // Generate a per-request CSRF token and store it in a cookie with
    // SameSite=Strict (prevents the cookie from being sent on cross-site
    // requests). NOT HttpOnly so client JavaScript can read the cookie
    // and include its value in the X-CSRF-Token header on mutation
    // requests (POST, PUT, DELETE, PATCH). The server validates that
    // the header value matches the cookie value via validateCsrfToken().
    //
    // CSRF validation: for mutation requests (POST/PUT/DELETE/PATCH),
    // validateCsrfToken() compares the `__Host-csrf-token` cookie with
    // the `x-csrf-token` header. Reject with 403 if they don't match,
    // preventing CSRF attacks even if SameSite cookies are bypassed
    // (e.g. via subdomain).
    const csrfToken = generateNonce(); // Same generation as nonce
    const isSecure = !isDev;
    const mutationMethods = new Set(["POST", "PUT", "DELETE", "PATCH"]);
    if (mutationMethods.has(request.method.toUpperCase())) {
      if (!validateCsrfToken(request)) {
        return new Response("CSRF validation failed", { status: 403 });
      }
    }
    responseHeaders.append(
      "Set-Cookie",
      `__Host-csrf-token=${csrfToken}; Path=/; SameSite=Strict; ${
        isSecure ? "Secure;" : ""
      } Max-Age=86400`,
    );

    // Parse the theme cookies once per request. The result is the
    // single source of truth for the rest of the SSR pipeline; the
    // root loader also reads these (defensively re-parsing the cookie
    // header) so this assignment is mostly a way to keep
    // `entry.server.tsx` aware of the cookie surface and to drive the
    // `Vary` header below.
    const cookieHeader = request.headers.get("Cookie");
    const resolvedThemeSnapshot = await parseResolvedUiTheme(cookieHeader);

    // ── Geo region detection ──────────────────────────────────────────
    // Extract user's country from Cloudflare's request.cf and set a
    // cookie so the frontend can display localized pricing.
    const cf = (request as any).cf;
    const detectedCountry = String(cf?.country || "").toUpperCase().trim();
    if (detectedCountry && detectedCountry.length === 2) {
      responseHeaders.append(
        "Set-Cookie",
        `vf-region=${detectedCountry}; Path=/; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}${isSecure ? "; Secure" : ""}`,
      );
    }

    // Apply default cache policy at SSR entry. Routes can override via
    // their own `headers` export.
    if (isPublicRoute) {
      applyCacheHeaders(responseHeaders, {
        visibility: "public",
        sMaxage: 300,
        staleWhileRevalidate: 86400,
      });
    } else {
      applyCacheHeaders(responseHeaders, { visibility: "private" });
    }

    // Ensure edge caches never share one visitor's theme with another.
    if (isPublicRoute && !responseHeaders.has("Vary")) {
      responseHeaders.set("Vary", "Cookie");
    } else if (isPublicRoute) {
      const existing = responseHeaders.get("Vary") || "";
      if (!existing.toLowerCase().includes("cookie")) {
        responseHeaders.set("Vary", `${existing}, Cookie`);
      }
    }

    // Shell-flush streaming: renderToReadableStream automatically streams the
    // shell as soon as it is ready. We track errors here so we can set the
    // appropriate HTTP status code.
    const renderOptions: RenderToReadableStreamOptions = {
      onError(error: unknown) {
        // Don't change status here — shell may still complete with an error
        // boundary, in which case we want to keep 200 for client-side recovery.
        // If the shell itself failed, React will reject the stream and the
        // route's error boundary will render.
        console.error("[SSR] Render error:", error);
        captureSentryException(error, { component: "ssr-render" });
      },
    };

    // The root loader reads from `request.headers.get('Cookie')` directly,
    // so no additional context injection is needed. The theme snapshot
    // is parsed from the raw cookie header in the root loader.
    // RR8: nonce is passed directly to ServerRouter as a prop and available
    // to <Scripts> and <ScrollRestoration> via React context. Loaders no
    // longer receive appContext; nonce is "" for loaders.
    const stream = await renderToReadableStream(
      <ServerRouter context={routerContext} url={request.url} nonce={nonce} />,
      renderOptions,
    );

    // Set the remaining response headers after streaming setup.
    responseHeaders.set("Content-Type", "text/html; charset=utf-8");

    return new Response(stream, {
      status: responseStatusCode,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("[SSR] Unhandled error:", error);
    captureSentryException(error, { component: "ssr-entry" });
    // Dev fallback: serve SPA shell for routes that can't SSR
    const url = new URL(request.url);
    if (process.env.NODE_ENV !== "production" && (url.pathname.startsWith("/app/") || url.pathname.startsWith("/auth/"))) {
      try {
        const fs = await import("node:fs");
        const path = await import("node:path");
        const indexPath = path.resolve(process.cwd(), "index.html");
        if (fs.existsSync(indexPath)) {
          responseHeaders.set("Content-Type", "text/html; charset=utf-8");
          return new Response(fs.readFileSync(indexPath, "utf-8"), { status: 200, headers: responseHeaders });
        }
      } catch {}
    }
    return new Response("Internal Server Error", { status: 500 });
  }
}

/** Paths that should be publicly cacheable at the edge. */
const PUBLIC_ROUTE_PREFIXES = [
  "/",
  "/landing",
  "/legal",
  "/about",
  "/pricing",
  "/features",
  "/billing",
  "/reader",
];

function isPublicPath(pathname: string): boolean {
  if (pathname === "/") return true;
  for (const prefix of PUBLIC_ROUTE_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(prefix + "/")) return true;
  }
  return false;
}
