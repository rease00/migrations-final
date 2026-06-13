import { type RouteConfig, route, index } from "@react-router/dev/routes";

/**
 * Landing app routes — SSR-enabled, SEO-optimized public pages.
 *
 * These routes serve the marketing site, legal pages, billing info,
 * login, and static assets (robots.txt, sitemap.xml).
 * The studio app handles all authenticated /app/* routes.
 */
export default [
  // ── Public landing pages (SEO-critical) ────────────────────────
  index("routes/landing.tsx", { id: "landing-index" }),
  route("landing", "routes/landing.tsx", { id: "landing-page" }),
  route("landing/:tab", "routes/landing.tsx", { id: "landing-tab" }),
  route("billing", "routes/billing.tsx", { id: "billing-page" }),
  route("legal", "routes/legal.tsx", { id: "legal-page" }),
  route("legal/:slug", "routes/legal.tsx", { id: "legal-slug" }),
  route("offline", "routes/offline.tsx", { id: "offline-page" }),

  // ── Auth ───────────────────────────────────────────────────────
  route("app/login", "routes/login.tsx", { id: "ssr-login" }),

  // ── API routes ─────────────────────────────────────────────────
  route("api/auth/*", "routes/api.auth.ts", { id: "api-auth" }),

  // ── Static assets ──────────────────────────────────────────────
  route("robots.txt", "routes/robots[.]txt.ts", { id: "robots" }),
  route("sitemap.xml", "routes/sitemap[.]xml.ts", { id: "sitemap" }),

  // ── Redirect old paths → upcoming-soon ─────────────────────────
  route("redirect-old-paths", "routes/redirect-old-paths.ts", { id: "redirect-old-paths" }),
  route("upcoming-soon", "routes/upcoming-soon.tsx", { id: "upcoming-soon" }),

  // ── Catch-all redirect → studio ────────────────────────────────
  route("*", "routes/legacy-redirect.tsx", { id: "wildcard-redirect" }),
] satisfies RouteConfig;
