import { createClient } from "@libsql/client";

const c = createClient({
  url: process.env.TURSO_DB_URL || "",
  authToken: process.env.TURSO_AUTH_TOKEN || "",
});

try {
  // Check user table schema
  const schema = await c.execute("SELECT sql FROM sqlite_master WHERE name='user'");
  console.log("User table SQL:");
  console.log(schema.rows[0]?.sql);

  // Check account table schema
  const acctSchema = await c.execute("SELECT sql FROM sqlite_master WHERE name='account'");
  console.log("\nAccount table SQL:");
  console.log(acctSchema.rows[0]?.sql);
} catch (e) {
  console.error("Error:", e.message);
}
c.close();
