/**
 * Seed admin user directly into Turso DB.
 *
 * Uses better-auth compatible password hashing (scrypt-based).
 * Credentials from service key files:
 *   Email:    admin1@vflowai.com
 *   Password: Admin123!!!
 *
 * Run: node scripts/seed-admin-db.mjs
 */
import { createClient } from "@libsql/client";
import { hashPassword } from "@better-auth/utils/password";
import { randomUUID } from "node:crypto";

const TOKEN = process.env.TURSO_AUTH_TOKEN || "";
const DB_URL = process.env.TURSO_DB_URL || "";

const ADMIN_EMAIL = "admin1@vflowai.com";
const ADMIN_NAME = "Admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_PASSWORD) {
  console.error("❌ ADMIN_PASSWORD environment variable is required.");
  console.error("   Set it before running: $env:ADMIN_PASSWORD='your-password'");
  process.exit(1);
}

const c = createClient({ url: DB_URL, authToken: TOKEN });

try {
  // 1. Check if admin already exists
  const existing = await c.execute({
    sql: "SELECT id FROM user WHERE email = ?",
    args: [ADMIN_EMAIL],
  });

  const userId =
    existing.rows.length > 0
      ? existing.rows[0].id
      : crypto.randomUUID?.() || "admin1";

  const isNew = existing.rows.length === 0;

  // 2. Generate password hash (better-auth scrypt format: salt:hash)
  const hashedPassword = await hashPassword(ADMIN_PASSWORD);
  console.log("Generated hash:", hashedPassword.substring(0, 30) + "...");

  // 3. Upsert into user table
  if (isNew) {
    await c.execute({
      sql: "INSERT INTO user (id, name, email, email_verified, role, created_at, updated_at) VALUES (?, ?, ?, 1, 'admin', CAST(strftime('%s','now') AS INTEGER), CAST(strftime('%s','now') AS INTEGER))",
      args: [userId, ADMIN_NAME, ADMIN_EMAIL],
    });
    console.log("Created user:", ADMIN_EMAIL, "UID:", userId);
  } else {
    await c.execute({
      sql: "UPDATE user SET email_verified = 1, role = 'admin', updated_at = unixepoch() WHERE id = ?",
      args: [userId],
    });
    console.log("Updated existing user:", ADMIN_EMAIL, "UID:", userId);
  }

  // 4. Upsert credential account (used by email/password sign-in)
  const credExists = await c.execute({
    sql: "SELECT id FROM account WHERE provider_id = 'credential' AND user_id = ?",
    args: [userId],
  });

  if (credExists.rows.length > 0) {
    await c.execute({
      sql: "UPDATE account SET password = ?, updated_at = unixepoch() WHERE provider_id = 'credential' AND user_id = ?",
      args: [hashedPassword, userId],
    });
    console.log("Updated credential account password");
  } else {
    await c.execute({
      sql: "INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at) VALUES (?, ?, 'credential', ?, ?, unixepoch(), unixepoch())",
      args: [crypto.randomUUID?.() || "acct1", userId, userId, hashedPassword],
    });
    console.log("Created credential account");
  }

  // 5. Upsert email account (also used by better-auth)
  const emailExists = await c.execute({
    sql: "SELECT id FROM account WHERE provider_id = 'email' AND user_id = ?",
    args: [userId],
  });

  if (emailExists.rows.length > 0) {
    await c.execute({
      sql: "UPDATE account SET password = ?, updated_at = unixepoch() WHERE provider_id = 'email' AND user_id = ?",
      args: [hashedPassword, userId],
    });
    console.log("Updated email account password");
  } else {
    await c.execute({
      sql: "INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at) VALUES (?, ?, 'email', ?, ?, unixepoch(), unixepoch())",
      args: [
        crypto.randomUUID?.() || "acct2",
        ADMIN_EMAIL,
        userId,
        hashedPassword,
      ],
    });
    console.log("Created email account");
  }

  // 6. Verify
  const verifyUser = await c.execute({
    sql: "SELECT id, email, role, email_verified FROM user WHERE id = ?",
    args: [userId],
  });
  console.log("\nVerification:");
  console.log(" User:", JSON.stringify(verifyUser.rows[0], null, 2));

  const verifyAccts = await c.execute({
    sql: "SELECT provider_id FROM account WHERE user_id = ?",
    args: [userId],
  });
  console.log(
    " Accounts:",
    verifyAccts.rows.map((r) => r.provider_id).join(", "),
  );

  console.log("\n✅ Admin user seeded successfully!");
  console.log("   Email:    admin1@vflowai.com");
  console.log("   Password: [REDACTED]");
} catch (e) {
  console.error("❌ Error:", e.message);
}
c.close();
