import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/server/db/schema.ts',
  out: './drizzle/migrations',
  dialect: 'turso',
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL || process.env.TURSO_DB_URL || '',
    authToken: process.env.TURSO_AUTH_TOKEN || process.env.TURSO_DB_AUTH_TOKEN,
  },
});
