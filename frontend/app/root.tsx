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
import { useEffect, useState } from "react";
import "./globals.css";
import { DevCanonicalHostRedirect } from "@/components/DevCanonicalHostRedirect";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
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
    { title: "V FLOW AI" },
    { name: "description", content: "V FLOW AI helps creators build polished voice experiences and production-ready audio workflows." },
    { name: "application-name", content: "V FLOW AI" },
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
}

export async function loader({ request, context }: LoaderFunctionArgs): Promise<RootLoaderData> {
  const contextSnapshot = (context as { resolvedTheme?: RootLoaderData | undefined })?.resolvedTheme;
  const cookieHeader = request.headers.get("Cookie");
  const fromCookies = await parseResolvedUiTheme(cookieHeader);

  const themeMode = contextSnapshot?.themeMode ?? fromCookies.themeMode;
  const brandTheme = contextSnapshot?.brandTheme ?? fromCookies.brandTheme;
  const motionLevel = contextSnapshot?.motionLevel ?? fromCookies.motionLevel;
  const fontScale = contextSnapshot?.fontScale ?? fromCookies.fontScale;
  const staticMode = contextSnapshot?.staticMode ?? fromCookies.staticMode;
  const resolvedTheme = resolveUiResolvedTheme(themeMode, SYSTEM_RESOLVED_THEME);

  return {
    themeMode,
    resolvedTheme,
    brandTheme,
    motionLevel,
    fontScale,
    staticMode,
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
      if (e.key === 'vf_ui_theme') {
        window.location.reload();
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  return null;
}

export default function Root() {
  const data = useLoaderData<typeof loader>();
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      data-theme-mode={data.themeMode}
      data-vf-resolved-theme={data.resolvedTheme}
      data-vf-theme-mode={data.themeMode}
      data-vf-brand-theme={data.brandTheme}
    >
      <head>
        <Meta />
        <Links />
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
