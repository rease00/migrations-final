import { defineConfig } from 'drizzle-kit';
import path from 'node:path';

// Resolve from this file's location: frontend/drizzle.config.ts -> shared/schema.ts.
// Previously pointed to a re-export at src/server/db/schema.ts, which is one
// indirection removed from the canonical schema and could miss future additions.
const SHARED_SCHEMA = path.resolve(__dirname, '..', 'shared', 'schema.ts');

export default defineConfig({
  schema: SHARED_SCHEMA,
  out: './drizzle/migrations',
  dialect: 'turso',
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL || process.env.TURSO_DB_URL || '',
    authToken: process.env.TURSO_AUTH_TOKEN || process.env.TURSO_DB_AUTH_TOKEN,
  },
});
