import { createClient } from "@libsql/client";

const url = process.env.TURSO_DB_URL;
const authToken = process.env.TURSO_DB_AUTH_TOKEN;

const client = createClient({ url, authToken });

async function main() {
  // Clean up conflicting user_profiles records
  await client.execute("DELETE FROM user_profiles WHERE email = 'admin1@vflowai.com'");
  console.log("Cleaned user_profiles for admin1@vflowai.com");

  // Remove existing auth user for clean state
  const existing = await client.execute("SELECT id, email FROM user WHERE email = 'admin1@vflowai.com'");
  if (existing.rows.length > 0) {
    const uid = existing.rows[0].id;
    console.log("Found existing auth user:", uid);
    await client.execute("DELETE FROM session WHERE userId = ?", [uid]);
    await client.execute("DELETE FROM account WHERE userId = ?", [uid]);
    await client.execute("DELETE FROM user WHERE id = ?", [uid]);
    console.log("Cleaned auth records for admin1@vflowai.com");
  }

  // Clean test users
  for (const email of ["testuser@test.com", "testuser2@test.com"]) {
    const u = await client.execute("SELECT id FROM user WHERE email = ?", [email]);
    if (u.rows.length > 0) {
      const uid = u.rows[0].id;
      await client.execute("DELETE FROM session WHERE userId = ?", [uid]);
      await client.execute("DELETE FROM account WHERE userId = ?", [uid]);
      await client.execute("DELETE FROM user WHERE id = ?", [uid]);
      console.log("Cleaned:", email);
    }
  }

  console.log("DB cleanup complete");
  client.close();
}

main().catch((e) => {
  console.error("Fatal:", e.message);
  process.exit(1);
});
