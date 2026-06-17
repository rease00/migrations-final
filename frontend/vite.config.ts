import { defineConfig, type Plugin } from "vite";
import { reactRouter } from "@react-router/dev/vite";
import path from "node:path";
import fs from "node:fs";

// visualizer is loaded conditionally via ANALYZE env
const visualizerPlugin = process.env.ANALYZE
  ? // @ts-ignore — rollup-plugin-visualizer is an optional devDependency
    (await import("rollup-plugin-visualizer")).visualizer({
      open: true,
      gzipSize: true,
    })
  : null;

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

export default defineConfig(({ ssrBuild }) => ({
  plugins: [servicesAliasPlugin(), reactRouter(), visualizerPlugin].filter(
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
      { find: "@vflow/shared", replacement: path.resolve(__dirname, "../packages/shared") },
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
      "@vflow/shared",
    ],
  },
  ssr: {
    external: [
      '@libsql/client',
      '@libsql/client/web',
      'drizzle-orm',
      'better-auth',
      'stripe',
      '@sentry/node',
      'google-auth-library',
      'resend',
      'nodemailer',
      'cheerio',
    ],
    noExternal: ['@vflow/shared'],
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react-router",
        "react-router/dom",
        "motion",
        "@vflow/shared",
      ],
    },
  },
  server: {
    port: Number(process.env.PORT || 3100),
  },
}));
