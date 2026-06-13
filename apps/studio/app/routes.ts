import { type RouteConfig, route, index, layout } from "@react-router/dev/routes";

/**
 * Studio app routes — SPA, client-rendered, auth-guarded.
 *
 * All routes are under /app/* and require authentication.
 * The app-shell layout provides the global navigation chrome,
 * and the auth-guard layout ensures the user is authenticated
 * before accessing workspace routes.
 */
export default [
  // ── App shell layout ───────────────────────────────────────────
  route("app", "routes/layouts/app-shell-layout.tsx", { id: "app-shell" }, [
    index("routes/account.tsx", { id: "app-index" }),

    // ── Auth guard ──────────────────────────────────────────────
    route("", "routes/layouts/auth-guard.tsx", { id: "app-auth-guard" }, [
      route("onboarding", "routes/onboarding.tsx", { id: "app-onboarding" }),
      route("user-id-setup", "routes/user-id-setup.tsx", { id: "app-user-id-setup" }),
      route("profile", "routes/profile.tsx", { id: "app-profile" }),
      route("account", "routes/account.tsx", { id: "app-account" }),

      // ── Workspace routes ──────────────────────────────────────
      route("studio", "routes/workspace-studio.tsx", { id: "app-workspace-studio" }),
      route("billing", "routes/workspace-billing.tsx", { id: "app-workspace-billing" }),
      route("voices", "routes/workspace-voices.tsx", { id: "app-workspace-voices" }),
      route("admin", "routes/workspace-admin.tsx", { id: "app-workspace-admin" }),
      route("settings", "routes/workspace-settings.tsx", { id: "app-workspace-settings" }),
      route("runs", "routes/workspace-runs.tsx", { id: "app-workspace-runs" }),
      // ── Catch-all for unknown routes ──────────────────────────
      route("*", "routes/workspace-catchall.tsx", { id: "app-workspace-catchall" }),
    ]),
  ]),

  // ── API routes ─────────────────────────────────────────────────
  route("api/v2/billing/*", "routes/api.v2.billing.ts", { id: "api-v2-billing" }),
  route("api/v2/tts/*", "routes/api.v2.tts.ts", { id: "api-v2-tts" }),
  route("api/v2/ai/*", "routes/api.v2.ai.ts", { id: "api-v2-ai" }),
  route("api/v2/ops/*", "routes/api.v2.ops.ts", { id: "api-v2-ops" }),
  route("api/v2/admin/*", "routes/api.v2.admin.ts", { id: "api-v2-admin" }),
  route("api/v2/voice-clone/*", "routes/api.v2.voiceClone.ts", { id: "api-v2-voice-clone" }),
  route("api/auth/*", "routes/api.auth.ts", { id: "api-auth" }),

  // ── Old path redirects ──────────────────────────────────────────
  route("redirect-old-paths", "routes/redirect-old-paths.ts", { id: "redirect-old-paths" }),

  // ── Catch-all redirect ─────────────────────────────────────────
  route("*", "routes/legacy-redirect.tsx", { id: "wildcard-redirect" }),
] satisfies RouteConfig;
