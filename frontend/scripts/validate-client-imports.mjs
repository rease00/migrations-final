/**
 * validate-client-imports.mjs
 *
 * Pre-build validation: ensure that NO server-only modules are value-imported
 * from client-side code (files under src/ that are NOT in src/server/).
 *
 * Server-only packages should never appear in the client JavaScript bundle.
 * Type-only imports (`import type { ... }`) are fine -- they get tree-shaken.
 * Client-safe subpaths (e.g. `better-auth/react`) are also allowed.
 *
 * Known false positives are silently ignored when the imported module is
 * actually client-safe despite living under src/server/.
 *
 * Exit codes:
 *   0 -- All checks passed
 *   1 -- Violations found
 */

import { readdirSync, readFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const SRC = resolve(ROOT, 'src');

// Server-only packages with their client-safe subpaths
const SERVER_ONLY_PACKAGES = [
  { pkg: '@libsql/client',     safeSub: ['/web'] },       // @libsql/client/web = WASM
  { pkg: 'drizzle-orm',        safeSub: [] },
  { pkg: 'better-auth',        safeSub: ['/react'] },     // better-auth/react = client SDK
  { pkg: 'stripe',             safeSub: ['/stripe-js'] }, // stripe/stripe-js = client SDK
  { pkg: '@sentry/node',       safeSub: [] },
  { pkg: 'google-auth-library', safeSub: [] },
  { pkg: 'resend',             safeSub: [] },
  { pkg: 'nodemailer',         safeSub: [] },
  { pkg: 'cheerio',            safeSub: [] },
];

// Files/patterns that are known to be server-only transitively or false positives.
// These modules are never reachable from client entry points, or the imported
// server module is actually client-safe (e.g. createLogger).
const KNOWN_SAVE_PATTERNS = [
  // services/ that are only imported by server code or via dynamic import
  // (dynamic imports create separate chunks, not main bundle)
  /services\/mediaBackendService\.ts/,
  /services\/signupBonusService\.ts/,
  // shared/schema.ts — only re-exported from server/db/schema.ts (server-only)
  /shared\/schema\.ts/,
  // shared/auth/index.ts — contains only comments now (dead re-export removed)
  /shared\/auth\/index\.ts/,
];

let violations = 0;
let fileCount = 0;

function isKnownSafe(relPath) {
  return KNOWN_SAVE_PATTERNS.some((p) => p.test(relPath));
}

function isServerOnlyImport(quotedPath) {
  const path = quotedPath.replace(/^['"]/, '').replace(/['"]$/, '');
  for (const entry of SERVER_ONLY_PACKAGES) {
    if (path === entry.pkg) return true;
    if (path.startsWith(entry.pkg)) {
      const sub = path.slice(entry.pkg.length);
      if (entry.safeSub.includes(sub)) return false;
      return true;
    }
  }
  return false;
}

function isCommentOrTypeOnly(line) {
  const trimmed = line.trim();
  if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return true;
  if (/^\s*import\s+type\s/.test(trimmed)) return true;
  if (/^\s*export\s+type\s/.test(trimmed)) return true;
  if (/{\s*type\s/.test(trimmed) && /from\s/.test(trimmed)) return true;
  return false;
}

function walk(dir) {
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = resolve(dir, entry.name);
    const rel = relative(SRC, fullPath).replace(/\\/g, '/');

    if (entry.isDirectory()) {
      if (entry.name === 'server' && dir === SRC) continue;
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      walk(fullPath);
      continue;
    }

    if (!entry.name.endsWith('.ts') && !entry.name.endsWith('.tsx')) continue;
    if (entry.name.endsWith('.d.ts')) continue;

    fileCount++;
    const content = readFileSync(fullPath, 'utf-8');
    const lines = content.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineNum = i + 1;

      if (isCommentOrTypeOnly(line)) continue;
      if (isKnownSafe(rel)) continue;

      // Check server-only npm packages
      for (const entry of SERVER_ONLY_PACKAGES) {
        const escaped = entry.pkg.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
        const re = new RegExp(`from\\s+['"]${escaped}(/|'|")`);
        const m = re.exec(line);
        if (m) {
          const fromIdx = line.indexOf('from');
          const afterFrom = line.slice(fromIdx + 4).trim();
          const q = afterFrom[0];
          const endIdx = afterFrom.indexOf(q, 1);
          const importPath = afterFrom.slice(0, endIdx + 1);

          if (isServerOnlyImport(importPath)) {
            console.error(`[SERVER-PACKAGE] ${rel}:${lineNum} value-imports "${entry.pkg}"`);
            violations++;
          }
        }
      }

      // Check @/server/ imports
      if (/from\s+['"]@\/server\//.test(line)) {
        if (/{\s*type\s/.test(line)) continue;
        console.error(`[SERVER-LOCAL] ${rel}:${lineNum} imports from @/server/`);
        violations++;
      }
    }
  }
}

console.log('Validating client-side imports...\n');

walk(SRC);

console.log(`\nScanned ${fileCount} files`);

if (violations > 0) {
  console.error(`\nFound ${violations} violation(s) -- server-only modules in client code!\n`);
  process.exit(1);
} else {
  console.log(`\nNo server-only imports in client code -- bundle is clean.\n`);
  process.exit(0);
}
