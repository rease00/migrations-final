/**
 * Dev server launcher — reads root .env.local and injects vars into process.env
 * before starting react-router dev server.
 *
 * Usage: node scripts/dev.mjs
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootEnvPath = resolve(__dirname, "..", ".env.local");

// Load all env vars from root .env.local
if (existsSync(rootEnvPath)) {
  const content = readFileSync(rootEnvPath, "utf-8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.substring(0, eqIdx).trim();
    const val = trimmed.substring(eqIdx + 1).trim();
    if (!process.env[key]) {
      const cleanVal =
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
          ? val.slice(1, -1)
          : val;
      process.env[key] = cleanVal;
    }
  }
}

// Ensure dev env vars that aren't in .env.local
if (!process.env.TURNSTILE_SECRET_KEY) process.env.TURNSTILE_SECRET_KEY = "1x0000000000000000000000000000000AA";
if (!process.env.TURNSTILE_SITE_KEY) process.env.TURNSTILE_SITE_KEY = "1x0000000000000000000000AA";
if (!process.env.VITE_TURNSTILE_SITE_KEY) process.env.VITE_TURNSTILE_SITE_KEY = "1x0000000000000000000000AA";
if (!process.env.NODE_ENV) process.env.NODE_ENV = "development";
if (!process.env.TURSO_DB_TOKEN) {
  // fallback: same as TURSO_DB_AUTH_TOKEN
  process.env.TURSO_DB_TOKEN = process.env.TURSO_DB_AUTH_TOKEN || "";
}

console.log("[dev] TURSO_DB_URL:", process.env.TURSO_DB_URL ? "SET" : "MISSING");
console.log("[dev] TURSO_DB_TOKEN:", process.env.TURSO_DB_TOKEN ? "SET" : "MISSING");
console.log("[dev] BETTER_AUTH_SECRET:", process.env.BETTER_AUTH_SECRET ? "SET" : "MISSING");
console.log("[dev] TURNSTILE_SECRET_KEY:", process.env.TURNSTILE_SECRET_KEY ? "SET" : "MISSING");
console.log("[dev] NODE_ENV:", process.env.NODE_ENV);
console.log("[dev] GOOGLE_SERVICE_ACCOUNT_EMAIL:", process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ? "SET" : "MISSING");
console.log("[dev] GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY:", process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY ? "SET" : "MISSING");

// Now dynamically import the react-router CLI — it runs in THIS process
// with all env vars already set.
const { execSync } = await import("node:child_process");

const frontendDir = resolve(__dirname, "..", "frontend");
const rrPath = resolve(__dirname, "..", "frontend", "node_modules", ".bin");

try {
  execSync(`npx --yes react-router dev --host 127.0.0.1`, {
    cwd: frontendDir,
    stdio: "inherit",
    env: {
      ...process.env,
      PATH: `${rrPath};${process.env.PATH || ""}`,
      NODE_OPTIONS: "--max-old-space-size=8192 --max-semi-space-size=128",
      UV_THREADPOOL_SIZE: "16",
      NODE_NO_WARNINGS: "1",
    },
    shell: true,
  });
} catch {
  process.exit(1);
}
