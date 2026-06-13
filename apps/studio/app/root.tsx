import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLoaderData,
  type LoaderFunctionArgs,
} from "react-router";
import "./globals.css";
import { resolveUiResolvedTheme } from "../src/shared/theme/themeDom";

/**
 * Studio root layout — SPA shell for authenticated app.
 *
 * This is a minimal root that provides:
 * - Global styles
 * - Full app providers
 * - Theme hydration from cookies
 */
export function meta() {
  return [
    { charset: "utf-8" },
    { name: "viewport", content: "width=device-width, initial-scale=1" },
    { title: "V FLOW AI Studio" },
    { name: "application-name", content: "V FLOW AI" },
  ];
}

export function links() {
  return [
    { rel: "icon", type: "image/svg+xml", href: "/brand-logo.svg" },
  ];
}

/**
 * Root loader — reads the theme cookie so the SSR-bootstrapped HTML
 * includes `data-vf-resolved-theme` and the correct body class,
 * preventing a dark-mode flash on initial paint.
 */
export async function loader({ request }: LoaderFunctionArgs) {
  const cookieHeader = request.headers.get("Cookie") || "";
  const themeCookie = cookieHeader
    .split(";")
    .find((c) => c.trim().startsWith("vf_ui_theme="));
  const themeMode: "light" | "dark" | "system" = themeCookie?.split("=")[1]?.trim() as "light" | "dark" | "system" ?? "dark";
  const resolvedTheme = resolveUiResolvedTheme(themeMode, "dark");
  return { themeMode, resolvedTheme };
}

export default function Root() {
  const data = useLoaderData<typeof loader>();
  return (
    <html lang="en" data-vf-resolved-theme={data.resolvedTheme}>
      <head>
        <Meta />
        <Links />
      </head>
      <body className={data.resolvedTheme === 'dark' ? 'vf-theme-dark' : 'vf-theme-light'}>
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
