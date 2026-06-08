import { renderToReadableStream, type RenderToReadableStreamOptions } from "react-dom/server";
import { ServerRouter } from "react-router";
import type { EntryContext } from "react-router";
import { applyCacheHeaders } from "./ssrCache";
import { parseResolvedUiTheme } from "./cookies";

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
      resolvedTheme: resolvedThemeSnapshot,
    },
  } as unknown as EntryContext;

  const stream = await renderToReadableStream(
    <ServerRouter context={extendedContext} url={request.url} />,
    renderOptions,
  );

  // For streaming responses, set content-encoding hints so the browser
  // doesn't try to content-encode already-compressed streams.
  responseHeaders.set('Content-Type', 'text/html; charset=utf-8');
  if (isPublicRoute) {
    responseHeaders.set('X-Content-Type-Options', 'nosniff');
  }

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
