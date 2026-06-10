import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
// Use the HTTP/edge-friendly client. The default `@libsql/client` import
// pulls a native TCP driver that does not work in Cloudflare Workers.
// `@libsql/client/web` ships an isomorphic fetch-based driver.
import { createClient } from '@libsql/client/web';
import * as schema from './schema';

export type DrizzleDb = LibSQLDatabase<typeof schema>;

let _drizzle: DrizzleDb | null = null;

const isNodeRuntime = (): boolean =>
  typeof process !== 'undefined' && !!(process as { versions?: { node?: string } }).versions?.node;

// SSR/Worker safety: `node:fs` and `node:path` only exist in a Node.js
// runtime. In Cloudflare Workers they are unavailable and importing them at
// the top of the file would crash the isolate. We lazily attempt the import
// and silently no-op in any non-Node environment. The .env file loading is a
// local-dev convenience only — in production the env is injected by
// `initEnv()` in `app/entry.worker.ts`.
type FsModule = typeof import('node:fs');
type PathModule = typeof import('node:path');

let _fsModule: FsModule | null = null;
let _pathModule: PathModule | null = null;
let _nodeModulesAttempted = false;

const loadNodeModules = async (): Promise<void> => {
  if (_nodeModulesAttempted) return;
  _nodeModulesAttempted = true;
  if (!isNodeRuntime()) return;
  try {
    const [fsModule, pathModule] = await Promise.all([
      import('node:fs') as Promise<FsModule>,
      import('node:path') as Promise<PathModule>,
    ]);
    _fsModule = fsModule;
    _pathModule = pathModule;
  } catch {
    _fsModule = null;
    _pathModule = null;
  }
};

const loadEnvFiles = async (): Promise<void> => {
  if (!isNodeRuntime()) return;
  await loadNodeModules();
  if (!_fsModule || !_pathModule) return;
  const fs = _fsModule;
  const path = _pathModule;
  const envPaths = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '.env.local'),
    path.resolve(process.cwd(), '../.env'),
    path.resolve(process.cwd(), '../.env.local'),
  ];
  for (const envPath of envPaths) {
    if (fs.existsSync(envPath)) {
      try {
        const content = fs.readFileSync(envPath, 'utf8');
        for (const line of content.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          const idx = trimmed.indexOf('=');
          if (idx <= 0) continue;
          const key = trimmed.slice(0, idx).trim();
          const val = trimmed.slice(idx + 1).trim();
          const unquoted = (
            (val.startsWith('"') && val.endsWith('"')) ||
            (val.startsWith("'") && val.endsWith("'"))
          ) ? val.slice(1, -1) : val;
          if (!process.env[key]) {
            process.env[key] = unquoted;
          }
        }
      } catch (e) {
        console.error(`Failed to load env file ${envPath}:`, e);
      }
    }
  }
};

// Eagerly load Node modules at module init time so the sync loader can use them.
await loadNodeModules();

// Synchronously load .env files for local dev. Uses cached module references
// from the eager init above — does NOT use dynamic import.
function loadEnvFilesSync(): void {
  if (!isNodeRuntime()) return;
  const fs = _fsModule;
  const path = _pathModule;
  if (!fs || !path) return;
  const envPaths = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '.env.local'),
    path.resolve(process.cwd(), '../.env'),
    path.resolve(process.cwd(), '../.env.local'),
    // Also check frontend/ subdirectory for monorepo setups
    path.resolve(process.cwd(), 'frontend/.env'),
    path.resolve(process.cwd(), 'frontend/.env.local'),
  ];
  for (const envPath of envPaths) {
    if (fs.existsSync(envPath)) {
      try {
        const content = fs.readFileSync(envPath, 'utf8');
        for (const line of content.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          const idx = trimmed.indexOf('=');
          if (idx <= 0) continue;
          const key = trimmed.slice(0, idx).trim();
          const val = trimmed.slice(idx + 1).trim();
          const unquoted = (
            (val.startsWith('"') && val.endsWith('"')) ||
            (val.startsWith("'") && val.endsWith("'"))
          ) ? val.slice(1, -1) : val;
          if (!process.env[key]) {
            process.env[key] = unquoted;
          }
        }
      } catch (e) {
        console.error(`Failed to load env file ${envPath}:`, e);
      }
    }
  }
}

export function getDrizzleDb(urlOverride?: string, tokenOverride?: string): DrizzleDb {
  if (_drizzle && !urlOverride) return _drizzle;

  // Synchronously load .env files for local dev. In production (Cloudflare Workers)
  // env is populated by `initEnv()` in `app/entry.worker.ts` before any DB call.
  if (!process.env.TURSO_DATABASE_URL && !process.env.TURSO_DB_URL) {
    loadEnvFilesSync();
  }

  const url = urlOverride || process.env.TURSO_DATABASE_URL || process.env.TURSO_DB_URL || '';
  const authToken = tokenOverride || process.env.TURSO_AUTH_TOKEN || process.env.TURSO_DB_AUTH_TOKEN || '';

  if (!url) {
    throw new Error('TURSO_DATABASE_URL not configured.');
  }

  // `TURSO_TRANSPORT=auto` (default) means: use HTTP/edge client. This is
  // mandatory on Cloudflare Workers because the native TCP driver is not
  // available. We pin the value to keep the bundle small.
  const client = createClient({ url, authToken });
  const dbInstance = drizzle(client, { schema });
  if (!urlOverride) {
    _drizzle = dbInstance;
  }
  return dbInstance;
}

// Proxy-backed lazy initializer to prevent module-evaluation-time crashes on Workers
export const db = new Proxy({} as DrizzleDb, {
  get(target, prop, receiver) {
    const database = getDrizzleDb();
    return Reflect.get(database, prop, receiver);
  }
});
