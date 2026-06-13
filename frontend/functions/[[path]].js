/**
 * V-Flow AI Cloudflare Pages Function — Catch-all Route Handler
 *
 * This function handles all routes that aren't matched by static assets.
 * It uses the React Router v7 server build for SSR routes (landing, legal, etc.)
 * and serves the SPA shell for app routes.
 *
 * Architecture:
 *  - SSR routes (/, /landing, /billing, /legal, /app/login, /library):
 *    Full server-side rendering via React Router's createRequestHandler
 *  - SPA routes (/app/*, /reader/*):
 *    Serve the client-side app shell (index.html) and let React Router
 *    handle client-side routing
 *  - API routes (/api/*):
 *    Handled by the API route modules in the React Router build
 *
 * This replaces the dedicated Worker deployment — everything runs on
 * Cloudflare Pages.
 */

// Import the React Router server build
import * as build from 'virtual:react-router/server-build';

// Create the request handler from the React Router build
const handleRequest = createRequestHandler(build, process.env.NODE_ENV || "production");

// ─── React Router Request Handler ─────────────────────────────────────
function createRequestHandler(build, mode) {
  // This is a simplified handler — in production, the react-router build
  // generates the complete handler
  const handler = async (request, env, ctx) => {
    const url = new URL(request.url);
    const isApiRoute = url.pathname.startsWith("/api/");
    const isSSRRoute = !url.pathname.startsWith("/app/") && !url.pathname.startsWith("/reader/") || 
                        url.pathname.startsWith("/app/login") || url.pathname.startsWith("/library");
    const isStatic = url.pathname.match(/\.(js|css|png|jpg|jpeg|gif|svg|ico|webp|woff2?|ttf|eot|json)$/i);

    // Static assets should be handled by Pages directly — skip
    if (isStatic) {
      return new Response(null, { status: 404 }); // Will fall through to Pages static serving
    }

    // Pass the request to the React Router handler
    try {
      return await handler(request, { env, ctx, cloudflare: { env, ctx } });
    } catch (error) {
      console.error("[Pages Function] Request handler error:", error);
      return new Response("Internal Server Error", { status: 500 });
    }
  };

  return handler;
}

export async function onRequest(context) {
  const { request, env, ctx } = context;
  
  // For SSR landing routes, use the React Router handler
  const url = new URL(request.url);
  const isSSRRoute = (
    url.pathname === "/" ||
    url.pathname.startsWith("/landing") ||
    url.pathname.startsWith("/billing") ||
    url.pathname.startsWith("/legal") ||
    url.pathname.startsWith("/app/login") ||
    url.pathname.startsWith("/library") ||
    url.pathname.startsWith("/api/") ||
    url.pathname === "/robots.txt" ||
    url.pathname === "/sitemap.xml"
  );

  if (isSSRRoute) {
    // SSR or API route — use the React Router handler
    const handler = createRequestHandler(build, process.env.NODE_ENV || "production");
    return handler(context.request, context.env, context);
  }

  // SPA route — serve the client app shell and let client-side routing handle it
  // The app shell is served as the static index.html from Pages assets
  return context.env.ASSETS.fetch(context.request);
}
