import {
  type RouteConfig,
  route,
  index,
  layout,
} from "@react-router/dev/routes";

export default [
  // Public facing pages for advanced SEO
  index("routes/landing.tsx", { id: "landing-index" }),
  route("landing", "routes/landing.tsx", { id: "landing-page" }),
  route("landing/:tab", "routes/landing.tsx", { id: "landing-tab" }),
  // billing route — redirects to /landing (see routes/billing.tsx)
  route("billing", "routes/billing.tsx", { id: "billing-page" }),
  route("legal", "routes/legal.tsx", { id: "legal-page" }),
  route("legal/:slug", "routes/legal.tsx", { id: "legal-slug" }),
  route("offline", "routes/offline.tsx", { id: "offline-page" }),

  // API proxy and assets
  route("api/v2/account/*", "routes/api.v2.account.ts", {
    id: "api-v2-account",
  }),
  route("api/v2/characters/*", "routes/api.v2.characters.ts", {
    id: "api-v2-characters",
  }),
  route("api/v2/billing/*", "routes/api.v2.billing.ts", {
    id: "api-v2-billing",
  }),
  route("api/v2/tts/*", "routes/api.v2.tts.ts", { id: "api-v2-tts" }),
  route("api/v2/ai/*", "routes/api.v2.ai.ts", { id: "api-v2-ai" }),
  route("api/v2/ops/frontend-errors", "routes/api.v2.ops.frontendErrors.ts", {
    id: "api-v2-ops-frontend-errors",
  }),
  route("api/v2/ops/*", "routes/api.v2.ops.ts", { id: "api-v2-ops" }),
  route("api/v2/admin/*", "routes/api.v2.admin.ts", { id: "api-v2-admin" }),
  route("api/v2/voice-clone/*", "routes/api.v2.voiceClone.ts", {
    id: "api-v2-voice-clone",
  }),
  route("api/auth/*", "routes/api.auth.ts", { id: "api-auth" }),
  // ⚠️ WARNING: api/dev/* is a development-only route. Remove before production deploy.
  // route("api/dev/*", "routes/api.dev.ts", { id: "api-dev" }),
  route("robots.txt", "routes/robots[.]txt.ts", { id: "robots" }),
  route("sitemap.xml", "routes/sitemap[.]xml.ts", { id: "sitemap" }),

  route("app/login", "routes/login.tsx", { id: "ssr-login" }),

  route("app", "routes/layouts/app-shell-layout.tsx", { id: "app-shell" }, [
    index("routes/account.tsx", { id: "app-index" }),
    route("", "routes/layouts/auth-guard.tsx", { id: "app-auth-guard" }, [
      route("onboarding", "routes/onboarding.tsx", { id: "app-onboarding" }),
      route("user-id-setup", "routes/user-id-setup.tsx", {
        id: "app-user-id-setup",
      }),
      route("profile", "routes/profile.tsx", { id: "app-profile" }),
      route("account", "routes/account.tsx", { id: "app-account" }),

      // Explicit workspace routes — replaces legacy AppScreen enum routing
      route("studio", "routes/workspace-studio.tsx", {
        id: "app-workspace-studio",
      }),
      route("billing", "routes/workspace-billing.tsx", {
        id: "app-workspace-billing",
      }),
      route("voices", "routes/workspace-voices.tsx", {
        id: "app-workspace-voices",
      }),
      route("admin", "routes/workspace-admin.tsx", {
        id: "app-workspace-admin",
      }),
      route("settings", "routes/workspace-settings.tsx", {
        id: "app-workspace-settings",
      }),
      route("runs", "routes/workspace-runs.tsx", { id: "app-workspace-runs" }),
      // Catchall for truly unknown workspace routes — renders 404 Coming Soon
      route("*", "routes/workspace-catchall.tsx", {
        id: "app-workspace-catchall",
      }),
    ]),
  ]),

  // Upcoming-soon + old path redirects
  route("upcoming-soon", "routes/upcoming-soon.tsx", { id: "upcoming-soon" }),
  route("redirect-old-paths", "routes/redirect-old-paths.ts", {
    id: "redirect-old-paths",
  }),

  // Fallback for unmatched routes — redirect to /app/* so workspace-catchall handles it
  route("*", "routes/legacy-redirect.tsx", { id: "wildcard-redirect" }),
] satisfies RouteConfig;
