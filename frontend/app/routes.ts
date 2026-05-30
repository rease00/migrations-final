import { type RouteConfig, route, index, layout } from "@react-router/dev/routes";

export default [
  // Public facing pages for advanced SEO
  index("routes/landing.tsx", { id: "landing-index" }),
  route("landing", "routes/landing.tsx", { id: "landing-page" }),
  route("landing/:tab", "routes/landing.tsx", { id: "landing-tab" }),
  route("billing", "routes/billing.tsx", { id: "billing-page" }),
  route("legal", "routes/legal.tsx", { id: "legal-page" }),
  route("legal/:slug", "routes/legal.tsx", { id: "legal-slug" }),
  route("offline", "routes/offline.tsx", { id: "offline-page" }),

  // API proxy, reader route, and assets
  route("api/v2/billing/*", "routes/api.v2.billing.ts", { id: "api-v2-billing" }),
  route("api/v2/tts/*", "routes/api.v2.tts.ts", { id: "api-v2-tts" }),
  route("api/v2/publishing/*", "routes/api.v2.publishing.ts", { id: "api-v2-publishing" }),
  route("api/v2/ai/*", "routes/api.v2.ai.ts", { id: "api-v2-ai" }),
  route("api/v2/ops/*", "routes/api.v2.ops.ts", { id: "api-v2-ops" }),
  route("api/v2/admin/*", "routes/api.v2.admin.ts", { id: "api-v2-admin" }),
  route("api/v2/voiceClone/*", "routes/api.v2.voiceClone.ts", { id: "api-v2-voiceClone" }),
  route("api/v2/voice-clone/*", "routes/api.v2.voiceClone.ts", { id: "api-v2-voice-clone" }),
  route("api/v2/library/*", "routes/api.v2.library.ts", { id: "api-v2-library" }),
  route("api/auth/*", "routes/api.auth.ts", { id: "api-auth" }),
  route("api/dev/*", "routes/api.dev.ts", { id: "api-dev" }),
  route("reader/*", "routes/reader.tsx", { id: "reader-page" }),
  route("robots.txt", "routes/robots[.]txt.ts", { id: "robots" }),
  route("sitemap.xml", "routes/sitemap[.]xml.ts", { id: "sitemap" }),

  // Legacy redirects — maintain backward compat with v6 root-level paths
  route("login", "routes/legacy-redirect.tsx", { id: "legacy-login" }),
  route("onboarding", "routes/legacy-redirect.tsx", { id: "legacy-onboarding" }),
  route("user-id-setup", "routes/legacy-redirect.tsx", { id: "legacy-user-id-setup" }),
  route("profile", "routes/legacy-redirect.tsx", { id: "legacy-profile" }),
  route("account", "routes/legacy-redirect.tsx", { id: "legacy-account" }),
  route("library", "routes/legacy-redirect.tsx", { id: "legacy-library" }),
  route("writing", "routes/legacy-redirect.tsx", { id: "legacy-writing" }),
  route("library/:bookId/read", "routes/legacy-redirect.tsx", { id: "legacy-reader" }),

  route("app", "routes/layouts/app-shell-layout.tsx", { id: "app-shell" }, [
    index("routes/account.tsx", { id: "app-index" }),
    route("login", "routes/login.tsx", { id: "app-login" }),
    route("", "routes/layouts/auth-guard.tsx", { id: "app-auth-guard" }, [
      route("onboarding", "routes/onboarding.tsx", { id: "app-onboarding" }),
      route("user-id-setup", "routes/user-id-setup.tsx", { id: "app-user-id-setup" }),
      route("profile", "routes/profile.tsx", { id: "app-profile" }),
      route("account", "routes/account.tsx", { id: "app-account" }),
      route("library/:bookId/read", "routes/reader-route.tsx", { id: "app-reader-route" }),
      route("reader/*", "routes/reader-redirect.tsx", { id: "app-reader-redirect" }),
      route("library", "routes/library.tsx", { id: "app-library" }),
      route("writing", "routes/novel-writing.tsx", { id: "app-writing" }),
      route("*", "routes/workspace-catchall.tsx", { id: "app-workspace-catchall" }),
    ]),
  ]),

  // Fallback for unmatched routes — redirect to /app/* so workspace-catchall handles it
  route("*", "routes/legacy-redirect.tsx", { id: "wildcard-redirect" }),
] satisfies RouteConfig;
