import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLoaderData,
  type LoaderFunctionArgs,
} from "react-router";
import { useEffect, useState } from "react";

/** Minimal loader data type for the landing root route.
 *  Provides the turnstileSiteKey needed by the login screen. */
export interface RootLoaderData {
  turnstileSiteKey: string;
}

/**
 * Landing root layout — SEO-optimized shell for public pages.
 *
 * This is a minimal root that provides:
 * - Standard meta tags for SEO
 * - Font preloading
 * - Service worker registration
 * - Theme cookie hydration
 */
export function meta() {
  return [
    { charset: "utf-8" },
    { name: "viewport", content: "width=device-width, initial-scale=1" },
    { title: "V FLOW AI" },
    {
      name: "description",
      content:
        "V FLOW AI helps creators build polished voice experiences and production-ready audio workflows.",
    },
    { name: "application-name", content: "V FLOW AI" },
  ];
}

export function links() {
  return [
    { rel: "icon", type: "image/svg+xml", href: "/brand-logo.svg" },
  ];
}

export default function Root() {
  return (
    <html lang="en">
      <head>
        <Meta />
        <Links />
      </head>
      <body>
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
