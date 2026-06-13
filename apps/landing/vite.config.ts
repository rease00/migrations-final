import { defineConfig } from "vite";
import { reactRouter } from "@react-router/dev/vite";
import path from "node:path";
import fs from "node:fs";

function servicesAliasPlugin() {
  const searchPaths = [
    path.resolve(__dirname, "src/services"),
    path.resolve(__dirname, "../../frontend/src/services"),
    path.resolve(__dirname, "src/features/account/services"),
    path.resolve(__dirname, "src/features/publishing/services"),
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

export default defineConfig({
  plugins: [servicesAliasPlugin(), reactRouter()],
  envDir: path.resolve(__dirname, "../.."),
  build: {
    target: "es2022",
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("react") || id.includes("react-dom") || id.includes("react-router")) return "vendor-react";
            if (id.includes("@radix-ui")) return "vendor-radix";
            if (id.includes("motion/") || id.includes("@motionone/")) return "vendor-motion";
            if (id.includes("zustand")) return "vendor-state";
            if (id.includes("lucide-react")) return "vendor-icons";
          }
        },
        experimentalMinChunkSize: 5_000,
      },
    },
  },
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "src") },
      { find: "@services/", replacement: path.resolve(__dirname, "src/services/") },
      { find: "@vflow/shared", replacement: path.resolve(__dirname, "../../packages/shared") },
    ],
    dedupe: ["react", "react-dom", "react-router"],
  },
  optimizeDeps: {
    include: ["react", "react-dom", "react-dom/client", "react-router", "react-router/dom"],
  },
  ssr: {
    optimizeDeps: {
      include: ["react", "react-dom", "react-dom/client", "react-router", "react-router/dom"],
    },
  },
  server: { port: Number(process.env.PORT || 3101) },
});
