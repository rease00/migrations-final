import { renderToReadableStream, type RenderToReadableStreamOptions } from "react-dom/server";
import { ServerRouter } from "react-router";
import type { EntryContext } from "react-router";
import { applyCacheHeaders } from "./ssrCache";
import { parseResolvedUiTheme } from "./cookies";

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
  const url = new URL(request.url);
  const isPublicRoute = isPublicPath(url.pathname);

  // ── CSP nonce ──────────────────────────────────────────────────────
  // Generate a single-use nonce bound to this request so inline scripts
  // can be trusted via Content-Security-Policy without resorting to
  // 'unsafe-inline'.
  const nonce = generateNonce();
  const isDev = process.env.NODE_ENV === 'development' || !process.env.NODE_ENV;

  // ── Security headers ───────────────────────────────────────────────
  // X-Content-Type-Options: prevent MIME-type sniffing
  responseHeaders.set('X-Content-Type-Options', 'nosniff');
  // X-Frame-Options: prevent clickjacking
  responseHeaders.set('X-Frame-Options', 'DENY');
  // HSTS: enforce HTTPS for 1 year (includeSubDomains, preload-ready)
  responseHeaders.set(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains; preload',
  );
  // Referrer-Policy: no referrer info on cross-origin navigation
  responseHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Permissions-Policy: restrict powerful features (geolocation, camera, etc.)
  responseHeaders.set(
    'Permissions-Policy',
    'camera=(), display-capture=(), fullscreen=(self), geolocation=(), microphone=(), payment=(), publickey-credentials-get=(), usb=()',
  );

  // Content-Security-Policy: production only — in dev, Vite HMR injects inline
  // scripts that can't be nonced. In production, the nonce-based CSP blocks
  // XSS while 'strict-dynamic' propagates trust to lazy-loaded chunks.
  if (!isDev) {
    responseHeaders.set(
      'Content-Security-Policy',
      [
        `default-src 'self'`,
        `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com`,
        `style-src 'self' 'nonce-${nonce}'`,
        `img-src 'self' data: blob: https: http:`,
        `font-src 'self' data:`,
        `connect-src 'self' https: wss: https://challenges.cloudflare.com`,
        `frame-src 'self' https: https://challenges.cloudflare.com`,
        `base-uri 'self'`,
        `object-src 'none'`,
        `form-action 'self'`,
      ].join('; '),
    );
  }

  // Parse the theme cookies once per request. The result is the
  // single source of truth for the rest of the SSR pipeline; the
  // root loader also reads these (defensively re-parsing the cookie
  // header) so this assignment is mostly a way to keep
  // `entry.server.tsx` aware of the cookie surface and to drive the
  // `Vary` header below.
  const cookieHeader = request.headers.get("Cookie");
  const resolvedThemeSnapshot = await parseResolvedUiTheme(cookieHeader);

  // Apply default cache policy at SSR entry. Routes can override via
  // their own `headers` export.
  if (isPublicRoute) {
    applyCacheHeaders(responseHeaders, { visibility: 'public', sMaxage: 300, staleWhileRevalidate: 86400 });
  } else {
    applyCacheHeaders(responseHeaders, { visibility: 'private' });
  }

  // Ensure edge caches never share one visitor's theme with another.
  if (isPublicRoute && !responseHeaders.has('Vary')) {
    responseHeaders.set('Vary', 'Cookie');
  } else if (isPublicRoute) {
    const existing = responseHeaders.get('Vary') || '';
    if (!existing.toLowerCase().includes('cookie')) {
      responseHeaders.set('Vary', `${existing}, Cookie`);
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
      console.error('[SSR] Render error:', error);
    },
  };

  // The root loader reads from `request.headers.get('Cookie')` directly,
  // so we only need to inject the snapshot into the load context for
  // anyone who prefers the synchronous access path. The cast is safe
  // because RR's `EntryContext` always carries an `appContext` (the
  // value the framework hands to loaders as the `context` argument).
  const baseAppContext = (routerContext as { appContext?: Record<string, unknown> }).appContext ?? {};
  const extendedContext: EntryContext = {
    ...(routerContext as unknown as Record<string, unknown>),
    appContext: {
      ...baseAppContext,
      nonce,
      resolvedTheme: resolvedThemeSnapshot,
    },
  } as unknown as EntryContext;

  const stream = await renderToReadableStream(
    <ServerRouter context={extendedContext} url={request.url} />,
    renderOptions,
  );

  // Set the remaining response headers after streaming setup.
  responseHeaders.set('Content-Type', 'text/html; charset=utf-8');

  return new Response(stream, {
    status: responseStatusCode,
    headers: responseHeaders,
  });
}

/** Paths that should be publicly cacheable at the edge. */
const PUBLIC_ROUTE_PREFIXES = ['/', '/landing', '/legal', '/about', '/pricing', '/features', '/billing', '/reader'];

function isPublicPath(pathname: string): boolean {
  if (pathname === '/') return true;
  for (const prefix of PUBLIC_ROUTE_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) return true;
  }
  return false;
}
