/**
 * Generate SPA Shell (index.html) for static SPA routes.
 *
 * When React Router is configured with `ssr: true` (our hybrid setup),
 * the `react-router build` command does NOT generate a static `index.html`
 * in `build/client/`. This script reads the Vite build manifest and creates
 * the SPA shell that the Cloudflare Worker serves for /app/* routes.
 *
 * The shell includes the root CSS and entry.client JS with correct hashed
 * filenames, so the browser can hydrate the React app client-side without
 * any SSR on the edge.
 *
 * Usage: node scripts/generate-spa-shell.mjs
 * Runs automatically after `react-router build` via package.json scripts.
 */

import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const BUILD_CLIENT_DIR = resolve(__dirname, "..", "build", "client");
const ASSETS_DIR = resolve(BUILD_CLIENT_DIR, "assets");

// ── Validate build output exists ────────────────────────────────────────
if (!existsSync(ASSETS_DIR)) {
  console.error(
    "[spa-shell] ERROR: Build assets directory not found at %s\n" +
    "[spa-shell] Run `npm run build` first.",
    ASSETS_DIR,
  );
  process.exit(1);
}

// ── Find entry.client JS and root CSS by scanning assets ────────────────
const assetFiles = readdirSync(ASSETS_DIR);
const entryClientFile = assetFiles.find((f) => f.startsWith("entry.client-") && f.endsWith(".js"));
const rootCssFile = assetFiles.find((f) => f.startsWith("root-") && f.endsWith(".css"));

if (!entryClientFile) {
  console.error(
    "[spa-shell] ERROR: entry.client-*.js not found in build/client/assets/.\n" +
    "[spa-shell] This indicates the build did not produce a client entry point.",
  );
  process.exit(1);
}

const entryClientJs = `assets/${entryClientFile}`;
const cssFiles = rootCssFile ? [`assets/${rootCssFile}`] : [];

// ── Build the HTML shell ────────────────────────────────────────────────
const cssLinks = cssFiles
  .map((css) => `    <link rel="stylesheet" href="/${css}">`)
  .join("\n");

const html = `<!DOCTYPE html>
<html lang="en" data-vf-resolved-theme="light">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="application-name" content="V-Flow AI" />
    <meta name="description" content="V-Flow AI helps creators build polished voice experiences and production-ready audio workflows." />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="theme-color" content="#000000" />
    <link rel="icon" type="image/svg+xml" href="/brand-logo.svg" />
    <link rel="manifest" href="/manifest.webmanifest" />
${cssLinks}
    <title>V-Flow AI</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/${entryClientJs}"></script>
  </body>
</html>
`;

const outputPath = resolve(BUILD_CLIENT_DIR, "index.html");
writeFileSync(outputPath, html, "utf-8");
console.log("[spa-shell] ✓ Generated SPA shell → build/client/index.html");
console.log("[spa-shell]   Entry JS: /%s", entryClientJs);
for (const css of cssFiles) {
  console.log("[spa-shell]   CSS:      /%s", css);
}
