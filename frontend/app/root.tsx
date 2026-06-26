import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLoaderData,
  useRouteLoaderData,
  type LoaderFunctionArgs,
  type ActionFunctionArgs,
} from "react-router";
import { RouteErrorBoundary } from "../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../src/ui/RouteLoadingShell";
import { useEffect, useState } from "react";
import "./globals.css";
import { DevCanonicalHostRedirect } from "@/components/DevCanonicalHostRedirect";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
import { CookieConsent } from "@/features/landing/CookieConsent";
import { FullAppProviders } from "@/app/providers/FullAppProviders";
import { useUiStore } from "@/features/workspace/stores/useUiStore";
import {
  brandCookie,
  fontScaleCookie,
  motionCookie,
  parseResolvedUiTheme,
  staticModeCookie,
  themeCookie,
} from "./cookies";
import {
  resolveUiBrandThemeId,
  type UiBrandThemeId,
} from "@/shared/theme/brandThemes";
import {
  resolveUiFontScale,
  resolveUiMotionLevel,
  resolveUiResolvedTheme,
  resolveUiThemeMode,
  type ResolvedUiThemeMode,
  type UiMotionLevel,
  type UiThemeMode,
} from "@/shared/theme/themeDom";

/**
 * Theme resolution pipeline.
 *
 * 1. `entry.server.tsx` parses the `vf_ui_*` cookies off the `Cookie`
 *    header and stashes the snapshot in the load context.
 * 2. The root `loader` (below) re-parses defensively so a non-entry
 *    code path can still hit it, then merges the result with the
 *    `context.resolvedTheme` snapshot (entry takes precedence on the
 *    happy path).
 * 3. The `Root` component renders `<html data-vf-resolved-theme=…>`
 *    from the loader data so the SSR document is correct on the very
 *    first byte.
 * 4. The `ThemeStoreHydration` client component copies the loader
 *    data into the Zustand store so downstream components that read
 *    `useUiStore()` see the SSR-resolved values without a flash.
 * 5. The root `action` writes back to the cookies when the user
 *    changes the theme from a form (and the simpler setter paths in
 *    `useAccountData` / `useUiStore` write to the cookies via
 *    `document.cookie` so the next request picks them up).
 */
const SYSTEM_RESOLVED_THEME: ResolvedUiThemeMode = "light";

export function meta() {
  return [
    { charset: "utf-8" },
    { name: "viewport", content: "width=device-width, initial-scale=1" },
    { title: "V-Flow AI" },
    { name: "description", content: "V-Flow AI helps creators build polished voice experiences and production-ready audio workflows." },
    { name: "application-name", content: "V-Flow AI" },
    { name: "theme-color", media: "(prefers-color-scheme: light)", content: "#f4f7fb" },
    { name: "theme-color", media: "(prefers-color-scheme: dark)", content: "#0a0e14" },
  ];
}

export function links() {
  return [
    { rel: "icon", type: "image/svg+xml", href: "/brand-logo.svg" },
  ];
}

export interface RootLoaderData {
  themeMode: UiThemeMode;
  resolvedTheme: ResolvedUiThemeMode;
  brandTheme: UiBrandThemeId;
  motionLevel: UiMotionLevel;
  fontScale: number;
  staticMode: boolean;
  /** CSP nonce for inline script tags (SSR only — empty string after hydration). */
  nonce: string;
  /** CSRF token for mutation request protection. */
  csrfToken: string;
  /** Cloudflare Turnstile site key for bot protection on auth forms. */
  turnstileSiteKey: string;
}

export async function loader({ request, context }: LoaderFunctionArgs): Promise<RootLoaderData> {
  // In RR7, the context was a plain object made available to loaders as
  // `context.appContext` (injected by entry.server.tsx for nonce,
  // csrfToken, and resolvedTheme). In RR8, load context is a
  // RouterContextProvider — these extra props are no longer accessible.
  // Theme is parsed from cookies as a reliable fallback.
  // nonce is still generated in entry.server.tsx but no longer passed
  // through load context; it falls back to empty (Turnstile script is
  // skipped in SSR when nonce is not available, which is acceptable as
  // Turnstile is loaded client-side after hydration).
  const cookieHeader = request.headers.get("Cookie");
  const fromCookies = await parseResolvedUiTheme(cookieHeader);

  const themeMode = fromCookies.themeMode;
  const brandTheme = fromCookies.brandTheme;
  const motionLevel = fromCookies.motionLevel;
  const fontScale = fromCookies.fontScale;
  const staticMode = fromCookies.staticMode;
  const resolvedTheme = resolveUiResolvedTheme(themeMode, SYSTEM_RESOLVED_THEME);

  // nonce is generated in entry.server.tsx after loaders run.
  // It's NOT available in the loader context in RR8.
  // The Turnstile script (which needs nonce for CSP) is SSR-only;
  // after hydration, the browser CSP nonce is no longer needed.
  const nonce = "";
  const csrfToken = "";

  // Turnstile site key is a public value — safe to expose client-side.
  // In production this MUST be set via wrangler.jsonc vars. No hardcoded
  // fallback is provided: if the key is missing, Turnstile is disabled
  // and a warning is emitted so the developer knows to configure it.
  const rawKey = process.env.TURNSTILE_SITE_KEY;
  if (!rawKey) {
    console.warn(
      "[Turnstile] TURNSTILE_SITE_KEY is not configured. " +
      "Bot protection on auth forms will be disabled until you set it in wrangler.jsonc.",
    );
  }
  const turnstileSiteKey = rawKey ?? "";

  return {
    themeMode,
    resolvedTheme,
    brandTheme,
    motionLevel,
    fontScale,
    staticMode,
    nonce,
    csrfToken,
    turnstileSiteKey,
  };
}

/**
 * Persist a theme change to the appropriate cookie. The client also
 * writes to `localStorage` for cheap access on subsequent reads, but
 * the cookie is what the SSR pipeline reads.
 *
 * The form is a plain HTML form (`method="post"` against the current
 * route) — components that want to programmatically save a theme can
 * still do `useSubmit({ theme: 'dark' }, { method: 'post' })`.
 */
export async function action({ request }: ActionFunctionArgs): Promise<Response> {
  const formData = await request.formData();
  const setCookieHeaders: string[] = [];

  const nextTheme = resolveUiThemeMode(String(formData.get("theme") || ""));
  if (nextTheme !== "light" && nextTheme !== "dark" && nextTheme !== "system") {
    return new Response("Invalid theme", { status: 400 });
  }
  setCookieHeaders.push(await themeCookie.serialize(nextTheme));

  const nextBrandRaw = formData.get("brand");
  if (typeof nextBrandRaw === "string" && nextBrandRaw.length > 0) {
    const nextBrand = resolveUiBrandThemeId(nextBrandRaw);
    setCookieHeaders.push(await brandCookie.serialize(nextBrand));
  }

  const nextMotionRaw = formData.get("motion");
  if (typeof nextMotionRaw === "string" && nextMotionRaw.length > 0) {
    const nextMotion = resolveUiMotionLevel(nextMotionRaw);
    setCookieHeaders.push(await motionCookie.serialize(nextMotion));
  }

  const nextFontScaleRaw = formData.get("fontScale");
  if (typeof nextFontScaleRaw === "string" && nextFontScaleRaw.length > 0) {
    const nextFontScale = resolveUiFontScale(nextFontScaleRaw);
    setCookieHeaders.push(await fontScaleCookie.serialize(nextFontScale));
  }

  const nextStaticRaw = formData.get("staticMode");
  if (typeof nextStaticRaw === "string") {
    const nextStatic = nextStaticRaw === "true" || nextStaticRaw === "1";
    setCookieHeaders.push(await staticModeCookie.serialize(nextStatic));
  }

  const headers = new Headers();
  for (const cookie of setCookieHeaders) {
    headers.append("Set-Cookie", cookie);
  }
  // Redirect to the referrer (or the root) so the form post behaves
  // like a normal navigation and re-runs the loader.
  const referrer = request.headers.get("Referer");
  const redirectTo = referrer ? new URL(referrer).pathname + new URL(referrer).search : "/";
  headers.set("Location", redirectTo);
  return new Response(null, { status: 303, headers });
}

function ThemeStoreHydration() {
  const data = useRouteLoaderData<RootLoaderData>("root");
  const [hydrated, setHydrated] = useState(false);
  const setUiTheme = useUiStore((state) => state.setUiTheme);
  const setUiBrandTheme = useUiStore((state) => state.setUiBrandTheme);
  const setUiMotionLevel = useUiStore((state) => state.setUiMotionLevel);
  const setUiFontScale = useUiStore((state) => state.setUiFontScale);
  const setUiStaticMode = useUiStore((state) => state.setUiStaticMode);
  const setResolvedTheme = useUiStore((state) => state.setResolvedTheme);

  useEffect(() => {
    if (!data || hydrated) return;
    setUiTheme(data.themeMode);
    setUiBrandTheme(data.brandTheme);
    setUiMotionLevel(data.motionLevel);
    setUiFontScale(data.fontScale);
    setUiStaticMode(data.staticMode);
    setResolvedTheme(data.resolvedTheme);
    setHydrated(true);
  }, [
    data,
    hydrated,
    setUiTheme,
    setUiBrandTheme,
    setUiMotionLevel,
    setUiFontScale,
    setUiStaticMode,
    setResolvedTheme,
  ]);

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      // Sync theme from localStorage when another tab changes it —
      // instead of reloading the page, hydrate the store directly.
      if (e.key === 'vf_ui_theme' && e.newValue && e.newValue !== data?.themeMode) {
        setUiTheme(e.newValue as 'dark' | 'light' | 'system');
      }
      if (e.key === 'vf_ui_brand_theme' && e.newValue) {
        setUiBrandTheme(e.newValue as 'vflow' | 'aurora');
      }
      if (e.key === 'vf_ui_font_scale' && e.newValue) {
        setUiFontScale(Number(e.newValue) as 0 | 1 | 2);
      }
      if (e.key === 'vf_ui_motion' && e.newValue) {
        setUiMotionLevel(e.newValue as 'off' | 'balanced' | 'rich');
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [data, setUiTheme, setUiBrandTheme, setUiFontScale, setUiMotionLevel]);

  return null;
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading V-Flow AI…" />;
}

export default function Root() {
  const data = useLoaderData<typeof loader>();
  return (
    <html lang="en" data-scroll-behavior="smooth" data-theme-mode={data.themeMode} data-vf-resolved-theme={data.resolvedTheme}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Links />
        {/* Cloudflare Turnstile — bot protection for auth forms.
            Loaded with the CSP nonce so strict-dynamic trusts its
            dynamically-loaded sub-resources. */}
        {data.nonce ? (
          <script
            src="https://challenges.cloudflare.com/turnstile/v0/api.js"
            nonce={data.nonce}
            async
            defer
          />
        ) : null}
      </head>
      <body className={`${data.resolvedTheme === 'dark' ? 'vf-theme-dark' : 'vf-theme-light'} min-h-[100dvh] bg-vf-bg text-vf-text antialiased`}>
        {/* Accessibility: skip link so keyboard / screen-reader users can bypass
            the header and primary nav and jump directly to the main content. */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[200] focus:px-4 focus:py-2 focus:rounded-md focus:bg-cyan-500 focus:text-slate-900 focus:font-semibold focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white"
        >
          Skip to main content
        </a>
        <DevCanonicalHostRedirect />
        <ServiceWorkerRegistrar />
        <FullAppProviders>
          <ThemeStoreHydration />
          <CookieConsent />
          <main id="main-content" tabIndex={-1}>
            <Outlet />
          </main>
        </FullAppProviders>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
