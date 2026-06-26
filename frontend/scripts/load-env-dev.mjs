/**
 * Dev-only: Load .env.local into process.env.
 *
 * Used via NODE_OPTIONS="--import=./scripts/load-env-dev.mjs" so that
 * env vars (DB credentials, API keys, etc.) are available in process.env
 * BEFORE any SSR module is evaluated.
 *
 * The .env.local file lives in the workspace root (one level up from
 * frontend/). Reads it line-by-line and sets process.env for each
 * KEY=VALUE pair (ignoring comments and blank lines).
 *
 * This approach is more reliable than Node's --env-file flag on Windows.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Resolve .env.local relative to the workspace root.
// When this script runs (via npm in frontend/), CWD is frontend/.
const envPath = resolve(process.cwd(), '..', '.env.local');

try {
  const content = readFileSync(envPath, 'utf-8');
  let loadedCount = 0;
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    // Strip surrounding quotes if present
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (key && !process.env[key]) {
      process.env[key] = value;
      loadedCount++;
    }
  }
  console.log('[load-env-dev] Loaded', loadedCount, 'env vars');
  console.log('[load-env-dev] TURSO_DB_URL:', process.env.TURSO_DB_URL ? 'SET' : 'MISSING');
} catch (err) {
  // .env.local might not exist in CI, that's OK
  if (err && typeof err === 'object' && 'code' in err && err.code !== 'ENOENT') {
    console.warn('[load-env-dev] Failed to load .env.local:', err.message || String(err));
  }
}
