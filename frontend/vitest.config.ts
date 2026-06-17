import path from "node:path";
import fs from "node:fs";
import { defineConfig } from "vitest/config";
import { loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const envDir = path.resolve(__dirname, "..");
const envVars = loadEnv("", envDir, "");
Object.assign(process.env, envVars);

function servicesAliasPlugin(): Plugin {
  const searchPaths = [
    path.resolve(__dirname, "src/services"),
    path.resolve(__dirname, "src/features/account/services"),
  ];
  return {
    name: "vite-plugin-services-alias",
    enforce: "pre",
    resolveId(source, importer) {
      if (source.startsWith("@services/")) {
        const name = source.slice("@services/".length);
        for (const dir of searchPaths) {
          const ts = path.join(dir, `${name}.ts`);
          const tsx = path.join(dir, `${name}.tsx`);
          if (fs.existsSync(ts)) return ts;
          if (fs.existsSync(tsx)) return tsx;
        }
      }

      if (
        importer &&
        (source.startsWith("../services/") ||
          source.startsWith("../../services/"))
      ) {
        // Check if it exists locally relative to importer
        const localPath = path.resolve(path.dirname(importer), source);
        const exts = [".ts", ".tsx", ".js", ".jsx"];
        let existsLocally = false;
        for (const ext of exts) {
          if (
            fs.existsSync(localPath + ext) ||
            fs.existsSync(path.join(localPath, `index${ext}`))
          ) {
            existsLocally = true;
            break;
          }
        }
        if (existsLocally) {
          return null; // Let Vitest resolve it normally
        }

        // If not, resolve via search paths
        const name = source.split("/services/")[1];
        for (const dir of searchPaths) {
          const ts = path.join(dir, `${name}.ts`);
          const tsx = path.join(dir, `${name}.tsx`);
          if (fs.existsSync(ts)) return ts;
          if (fs.existsSync(tsx)) return tsx;
        }
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [servicesAliasPlugin(), react()],
  esbuild: {
    jsx: "automatic",
  },
  envDir,
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "src") },
      {
        find: "next/navigation",
        replacement: path.resolve(__dirname, "src/shims/next-navigation.ts"),
      },
      {
        find: "next/link",
        replacement: path.resolve(__dirname, "src/shims/next-link.tsx"),
      },
      {
        find: "next/image",
        replacement: path.resolve(__dirname, "src/shims/next-image.tsx"),
      },
      {
        find: "next/script",
        replacement: path.resolve(__dirname, "src/shims/next-script.tsx"),
      },
      {
        find: "next/dynamic",
        replacement: path.resolve(__dirname, "src/shims/next-dynamic.ts"),
      },
      {
        find: "next/server",
        replacement: path.resolve(__dirname, "src/shims/next-server.ts"),
      },
      {
        find: "next/headers",
        replacement: path.resolve(__dirname, "src/shims/next-headers.ts"),
      },
    ],
    dedupe: ["react", "react-dom", "react-router"],
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"],
    passWithNoTests: true,
    reporters: ["default"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    pool: "threads",
    poolOptions: {
      threads: {
        singleThread: true,
      },
    },
    // Keep CI stable on Windows where high worker fan-out can intermittently
    // trigger tinypool IPC channel closures at process shutdown.
    maxWorkers: 1,
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    coverage: {
      provider: "v8",
      thresholds: {
        statements: 50,
        branches: 50,
        functions: 50,
        lines: 50,
      },
    },
  },
});
