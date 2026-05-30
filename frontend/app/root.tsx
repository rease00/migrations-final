import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";
import "./globals.css";
import { DevCanonicalHostRedirect } from "@/components/DevCanonicalHostRedirect";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
import { FullAppProviders } from "@/app/providers/FullAppProviders";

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
    { rel: "icon", href: "/favicon.ico" },
  ];
}

export default function Root() {
  return (
    <html lang="en" data-scroll-behavior="smooth" data-theme-mode="dark" data-vf-resolved-theme="dark" data-vf-theme-mode="dark">
      <head>
        <Meta />
        <Links />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                document.documentElement.setAttribute('data-theme-mode', 'dark');
                document.documentElement.setAttribute('data-vf-resolved-theme', 'dark');
                document.documentElement.setAttribute('data-vf-theme-mode', 'dark');
              })();
            `,
          }}
        />
      </head>
      <body className="min-h-screen bg-[color:var(--vf-bg)] text-[color:var(--vf-text)] antialiased">
        <DevCanonicalHostRedirect />
        <ServiceWorkerRegistrar />
        <FullAppProviders>
          <Outlet />
        </FullAppProviders>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
