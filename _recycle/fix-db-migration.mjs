import { createClient } from "@libsql/client";

const url = process.env.TURSO_DB_URL;
const authToken = process.env.TURSO_DB_AUTH_TOKEN;

if (!url) {
  console.error("TURSO_DB_URL is required");
  process.exit(1);
}

const client = createClient({ url, authToken });

async function main() {
  // Check current user table schema
  const r = await client.execute("SELECT sql FROM sqlite_master WHERE name='user'");
  console.log("Current schema:", r.rows[0]?.sql);

  // Add missing columns for better-auth v1.6.11
  const migrations = [
    "ALTER TABLE user ADD COLUMN twoFactorEnabled INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE user ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE user ADD COLUMN banned INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE user ADD COLUMN banned_until INTEGER",
    "ALTER TABLE user ADD COLUMN role TEXT NOT NULL DEFAULT 'user'",
  ];

  for (const sql of migrations) {
    try {
      await client.execute(sql);
      console.log("OK:", sql);
    } catch (e) {
      if (e.message.includes("duplicate column name")) {
        console.log("SKIP (already exists):", sql);
      } else {
        console.log("ERROR:", e.message);
      }
    }
  }

  // Print final columns
  const r2 = await client.execute("PRAGMA table_info(user)");
  console.log("\nUser table columns:");
  for (const col of r2.rows) {
    console.log("  -", col.name, col.type);
  }

  client.close();
}

main().catch((e) => {
  console.error("Fatal:", e.message);
  process.exit(1);
});
