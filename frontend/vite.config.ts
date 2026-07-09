import { defineConfig, type Plugin } from "vite";
import { reactRouter } from "@react-router/dev/vite";
import path from "node:path";
import fs from "node:fs";

// Resolves @services/XYZ → first match in the service search dirs (dev + build)
function servicesAliasPlugin(): Plugin {
  const searchPaths = [
    path.resolve(__dirname, "src/services"),
    path.resolve(__dirname, "src/features/account/services"),
  ];
  return {
    name: "vite-plugin-services-alias",
    enforce: "pre",
    resolveId(source) {
      if (!source.startsWith("@services/")) return null;
      const name = source.slice("@services/".length);
      for (const dir of searchPaths) {
        const ts = path.join(dir, `${name}.ts`);
        const tsx = path.join(dir, `${name}.tsx`);
        if (fs.existsSync(ts)) return ts;
        if (fs.existsSync(tsx)) return tsx;
      }
      return null;
    },
  };
}

// ── Dev SPA Shell ─────────────────────────────────────────────────────
// In production, Cloudflare Pages Functions intercept SPA routes
// (/app/*, etc.) and serve a static index.html before SSR ever runs.
// In dev mode, there is no Pages Function, so we need to replicate this
// behavior: intercept SPA routes and let Vite transform index.html.
//
// SSR routes: /, /landing, /landing/:tab, /api/*
// SPA routes: everything else
const SSR_ROUTES = new Set(["/", "/landing", "/billing", "/legal"]);
const SSR_PREFIXES = ["/landing/", "/api/", "/legal/"];

function isSpaRoute(pathname: string): boolean {
  if (SSR_ROUTES.has(pathname)) return false;
  for (const prefix of SSR_PREFIXES) {
    if (pathname.startsWith(prefix)) return false;
  }
  if (pathname === "/robots.txt" || pathname === "/sitemap.xml") return false;
  return true;
}

function spaDevShellPlugin(): Plugin {
  const indexPath = path.resolve(__dirname, "index.html");
  if (!fs.existsSync(indexPath)) {
    console.warn("[spa-dev] index.html not found");
    return { name: "vite-plugin-spa-dev-shell" };
  }
  const indexHtml = fs.readFileSync(indexPath, "utf-8");

  return {
    name: "vite-plugin-spa-dev-shell",
    configureServer(server) {
      return () => {
        server.middlewares.use(async (req, res, next) => {
          const reqUrl = req.url || "/";
          if (req.method !== "GET") return next();

          const url = new URL(reqUrl, "http://localhost");
          // Skip file requests (Vite handles these)
          if (/\.\w+$/.test(url.pathname)) return next();
          // Skip Vite internal and RR virtual module requests
          if (url.pathname.startsWith("/@vite/") || url.pathname.startsWith("/@id/") || url.pathname.startsWith("/@react-router/")) return next();
          // Skip SSR routes
          if (!isSpaRoute(url.pathname)) return next();

          // Inject the React Router manifest + HMR runtime scripts into the SPA shell.
          // These are normally injected by the RR SSR handler, but since we're bypassing
          // SSR for SPA routes, we add them manually so HydratedRouter can bootstrap.
          const manifestScripts = [
            '<script type="module" src="/@id/__x00__virtual:react-router/inject-hmr-runtime"></script>',
            '<script>window.__reactRouterManifest={version:"dev",url:"/@id/__x00__virtual:react-router/browser-manifest",entry:{module:"/app/entry.client.tsx",imports:[]},routes:{}}</script>',
          ];

          const html = indexHtml.replace(
            '</head>',
            manifestScripts.join('\n') + '\n</head>'
          );

          try {
            const transformed = await server.transformIndexHtml(url.pathname, html);
            res.statusCode = 200;
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.end(transformed);
          } catch (err) {
            console.error("[spa-dev] transformIndexHtml failed:", err);
            next();
          }
        });
      };
    },
  };
}

export default defineConfig(async ({ ssrBuild }) => {
  // visualizer is loaded conditionally via ANALYZE env
  const visualizerPlugin = process.env.ANALYZE
    ? (await import("rollup-plugin-visualizer")).visualizer({
        open: true,
        gzipSize: true,
      })
    : null;

  return {
  plugins: [servicesAliasPlugin(), reactRouter(), visualizerPlugin, spaDevShellPlugin()].filter(
    Boolean,
  ),
  envDir: path.resolve(__dirname, ".."),
  build: {
    target: "es2022",
    rollupOptions: {
      output: {
        // Split vendor code into dedicated chunks for better caching and
        // smaller initial bundle. Without manualChunks, all vendor code lands
        // in one or two large chunks, hurting cacheability.
        manualChunks(id, { getModuleInfo }) {
          const info = getModuleInfo(id);
          if (info?.isExternal) return;

          if (id.includes("node_modules")) {
            if (
              id.includes("node_modules/react/") ||
              id.includes("node_modules/react-dom/") ||
              id.includes("node_modules/react-router/") ||
              id.includes("node_modules/@remix-run/") ||
              id.includes("node_modules/@react-router/")
            ) {
              return "vendor-react";
            }
            if (id.includes("@radix-ui")) return "vendor-radix";
            if (id.includes("motion/") || id.includes("@motionone/"))
              return "vendor-motion";
            if (id.includes("zustand")) return "vendor-state";
            if (id.includes("better-auth")) return "vendor-auth";
            if (id.includes("@libsql/"))
              return "vendor-db";
            if (id.includes("lucide-react")) return "vendor-icons";
            if (
              id.includes("clsx") ||
              id.includes("tailwind-merge") ||
              id.includes("vaul") ||
              id.includes("cmdk")
            ) {
              return "vendor-misc";
            }
          }
        },
        // Aggregate tiny chunks (<5KB) to reduce HTTP request waterfall.
        experimentalMinChunkSize: 5_000,
      },
    },
  },
  define: {},
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "src") },
    ],
    dedupe: ["react", "react-dom", "react-router"],
  },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react-router",
      "react-router/dom",
      "motion",
    ],
  },
  ssr: {
    external: [
      '@libsql/client',
      '@libsql/client/web',
      '@libsql/kysely-libsql',
      'drizzle-orm',
      'kysely',
      'better-auth',
      '@sentry/node',
      'google-auth-library',
      'nodemailer',
      'cheerio',
    ],
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react-router",
        "react-router/dom",
        "motion",
      ],
    },
  },
  server: {
    port: Number(process.env.PORT || 3100),
  },
}; });
