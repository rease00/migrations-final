import { renderToReadableStream, type RenderToReadableStreamOptions } from "react-dom/server";
import { ServerRouter } from "react-router";
import type { EntryContext } from "react-router";

/**
 * Studio SSR entry point (ssr: false mode).
 *
 * In SPA mode, this is rarely called — most routes are client-rendered.
 * This file exists mainly for the initial shell response.
 */
export default async function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
) {
  // ── CSP: generate nonce per request ────────────────────────────────
  const nonceBytes = new Uint8Array(32);
  crypto.getRandomValues(nonceBytes);
  const nonce = btoa(String.fromCharCode(...nonceBytes));
  const isDev = process.env.NODE_ENV === 'development' || !process.env.NODE_ENV;

  // CSP only in production — Vite HMR needs inline scripts in dev
  if (!isDev) {
    responseHeaders.set(
      'Content-Security-Policy',
      `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; font-src 'self' data:; connect-src 'self' wss: https://challenges.cloudflare.com; base-uri 'self'; object-src 'none'; frame-src 'self' https://challenges.cloudflare.com; frame-ancestors 'none'; form-action 'self'`,
    );
  }
  responseHeaders.set("X-Content-Type-Options", "nosniff");
  responseHeaders.set("X-Frame-Options", "DENY");
  responseHeaders.set(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains; preload",
  );
  responseHeaders.set("Referrer-Policy", "strict-origin-when-cross-origin");
  responseHeaders.set(
    "Permissions-Policy",
    "camera=(), display-capture=(), fullscreen=(self), geolocation=(), microphone=(), payment=(), publickey-credentials-get=(), usb=()",
  );

  const renderOptions: RenderToReadableStreamOptions = {
    onError(error: unknown) {
      console.error("[SSR] Render error:", error);
    },
  };

  const stream = await renderToReadableStream(
    <ServerRouter context={routerContext} url={request.url} />,
    renderOptions,
  );

  responseHeaders.set("Content-Type", "text/html; charset=utf-8");

  return new Response(stream, {
    status: responseStatusCode,
    headers: responseHeaders,
  });
}
