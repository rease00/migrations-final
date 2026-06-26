#!/usr/bin/env node

/**
 * Reset Admin Password — resets a specific admin user's password in Turso DB.
 *
 * Usage:
 *   node scripts/reset-admin-pw.mjs <email> [password]
 *
 * Environment:
 *   TURSO_DB_URL         (required) — Turso database URL
 *   TURSO_AUTH_TOKEN     (required) — Turso authentication token
 *   ADMIN_PASSWORD       (optional) — New password (prompted if not provided)
 *
 * Examples:
 *   node scripts/reset-admin-pw.mjs admin1@vflowai.com
 *   $env:ADMIN_PASSWORD="newPass123!"; node scripts/reset-admin-pw.mjs admin1@vflowai.com
 */

import { createClient } from "@libsql/client";
import { hashPassword } from "@better-auth/utils/password";
import { createInterface } from "node:readline";

const DB_URL = process.env.TURSO_DB_URL;
const TOKEN = process.env.TURSO_AUTH_TOKEN;

if (!DB_URL) {
  console.error("❌ TURSO_DB_URL environment variable is required.");
  process.exit(1);
}
if (!TOKEN) {
  console.error("❌ TURSO_AUTH_TOKEN environment variable is required.");
  process.exit(1);
}

async function promptPassword() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question("Enter new admin password: ", (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error("❌ Usage: node scripts/reset-admin-pw.mjs <email> [password]");
    process.exit(1);
  }

  const password = process.argv[3] || process.env.ADMIN_PASSWORD || (await promptPassword());

  if (!password || password.length < 8) {
    console.error("❌ Password must be at least 8 characters long.");
    process.exit(1);
  }

  const client = createClient({ url: DB_URL, authToken: TOKEN });

  try {
    // Find the user by email
    const userResult = await client.execute({
      sql: "SELECT id FROM user WHERE email = ?",
      args: [email],
    });

    if (userResult.rows.length === 0) {
      console.error(`❌ No user found with email: ${email}`);
      process.exit(1);
    }

    const userId = userResult.rows[0].id;

    // Hash the new password
    const hashedPassword = await hashPassword(password);
    console.log("Generated hash:", hashedPassword.substring(0, 30) + "...");

    // Update credential account
    await client.execute({
      sql: "UPDATE account SET password = ?, updated_at = unixepoch() WHERE provider_id = 'credential' AND user_id = ?",
      args: [hashedPassword, userId],
    });

    // Update email account
    await client.execute({
      sql: "UPDATE account SET password = ?, updated_at = unixepoch() WHERE provider_id = 'email' AND user_id = ?",
      args: [hashedPassword, userId],
    });

    console.log(`\n✅ Password reset successfully for: ${email}`);
  } catch (e) {
    console.error("❌ Error:", e instanceof Error ? e.message : e);
    process.exit(1);
  } finally {
    client.close();
  }
}

main();
