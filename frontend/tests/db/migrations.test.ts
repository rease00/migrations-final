import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { sql, eq } from "drizzle-orm";
import * as schema from "../../src/shared/schema";

/**
 * Migration tests — verify that the schema SQL in testDb.ts creates tables
 * that match the drizzle-orm schema definitions. We also test that the table
 * structures accept the types defined in schema.ts.
 *
 * These tests do NOT run the actual migration files (0000–0005) since they
 * require a migration meta/journal and target a specific DB path. Instead,
 * they validate that our in-memory schema is structurally correct.
 */

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS user_profiles (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT,
  photo_url TEXT,
  is_admin INTEGER DEFAULT 0,
  role TEXT DEFAULT 'user',
  status TEXT DEFAULT 'active',
  plan TEXT DEFAULT 'free',
  user_id TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  kyc_status TEXT NOT NULL DEFAULT 'none',
  tts_rpm INTEGER DEFAULT 10,
  monthly_text_limit INTEGER DEFAULT 100000,
  ui_theme TEXT DEFAULT 'dark',
  show_scrollbars INTEGER DEFAULT 0,
  intro_offer_claimed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON user_profiles (email);
CREATE INDEX IF NOT EXISTS idx_users_status ON user_profiles (status);
CREATE INDEX IF NOT EXISTS idx_users_role ON user_profiles (role);

CREATE TABLE IF NOT EXISTS wallets (
  uid TEXT PRIMARY KEY,
  vff_balance INTEGER NOT NULL DEFAULT 0,
  paid_vf_balance INTEGER NOT NULL DEFAULT 0,
  vc_free_balance INTEGER NOT NULL DEFAULT 0,
  vc_paid_balance INTEGER NOT NULL DEFAULT 0,
  monthly_free_remaining INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS account_entitlements (
  uid TEXT PRIMARY KEY NOT NULL,
  plan TEXT DEFAULT 'free',
  status TEXT DEFAULT 'active',
  monthly_vf_limit INTEGER DEFAULT 0,
  monthly_text_limit INTEGER DEFAULT 100000,
  tts_rpm INTEGER DEFAULT 10,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS billing_webhook_events (
  id TEXT PRIMARY KEY,
  stripe_event_id TEXT,
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received',
  payload_json TEXT NOT NULL DEFAULT '{}',
  processed_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bwe_stripe_event_id ON billing_webhook_events (stripe_event_id);
CREATE INDEX IF NOT EXISTS idx_bwe_type ON billing_webhook_events (type);
CREATE INDEX IF NOT EXISTS idx_bwe_status ON billing_webhook_events (status);

CREATE TABLE IF NOT EXISTS tts_generation_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'tts',
  input_text TEXT,
  voice_id TEXT,
  audio_key TEXT,
  duration_seconds REAL,
  char_count INTEGER DEFAULT 0,
  vf_cost INTEGER DEFAULT 0,
  status TEXT DEFAULT 'completed',
  content_fingerprint TEXT,
  watermark_id TEXT,
  error_message TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER,
  is_expired INTEGER DEFAULT 0,
  r2_bucket TEXT DEFAULT 'AUDIO_BUCKET'
);
CREATE INDEX IF NOT EXISTS idx_tts_gen_history_user_id ON tts_generation_history (user_id);
CREATE INDEX IF NOT EXISTS idx_tts_gen_history_created_at ON tts_generation_history (created_at);
CREATE INDEX IF NOT EXISTS idx_tts_gen_history_expires ON tts_generation_history (expires_at);
CREATE INDEX IF NOT EXISTS idx_tts_gen_user_created ON tts_generation_history (user_id, created_at);
`;

describe("Schema migration tests", () => {
  let client: Client;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeAll(async () => {
    client = createClient({ url: ":memory:" });
    const statements = SCHEMA_SQL.split(";")
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith("--"));
    for (const sqlStmt of statements) {
      await client.execute(sqlStmt);
    }
    db = drizzle(client, { schema });
  });

  afterAll(async () => {
    client.close();
  });

  // ---------------------------------------------------------------------------
  // Table existence
  // ---------------------------------------------------------------------------
  describe("Table existence", () => {
    it("should have all 5 tables created", async () => {
      const result = await client.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('user_profiles', 'wallets', 'account_entitlements', 'billing_webhook_events', 'tts_generation_history') ORDER BY name",
      );
      const tableNames = result.rows.map((r) => r.name);
      expect(tableNames).toContain("user_profiles");
      expect(tableNames).toContain("wallets");
      expect(tableNames).toContain("account_entitlements");
      expect(tableNames).toContain("billing_webhook_events");
      expect(tableNames).toContain("tts_generation_history");
    });
  });

  // ---------------------------------------------------------------------------
  // Index existence
  // ---------------------------------------------------------------------------
  describe("Index existence", () => {
    it("should have all expected indexes created", async () => {
      const result = await client.execute(
        "SELECT name FROM sqlite_master WHERE type='index' AND sql IS NOT NULL",
      );
      const indexNames = result.rows.map((r) => r.name as string);

      // user_profiles indexes
      expect(indexNames).toContain("idx_users_email");
      expect(indexNames).toContain("idx_users_status");
      expect(indexNames).toContain("idx_users_role");

      // billing_webhook_events indexes
      expect(indexNames).toContain("idx_bwe_stripe_event_id");
      expect(indexNames).toContain("idx_bwe_type");
      expect(indexNames).toContain("idx_bwe_status");

      // tts_generation_history indexes
      expect(indexNames).toContain("idx_tts_gen_history_user_id");
      expect(indexNames).toContain("idx_tts_gen_history_created_at");
      expect(indexNames).toContain("idx_tts_gen_history_expires");
      expect(indexNames).toContain("idx_tts_gen_user_created");
    });
  });

  // ---------------------------------------------------------------------------
  // Column types match schema.ts expectations
  // ---------------------------------------------------------------------------
  describe("Column type validation", () => {
    it("should have correct column types for user_profiles", async () => {
      const result = await client.execute("PRAGMA table_info(user_profiles)");
      const columns = Object.fromEntries(
        result.rows.map((r) => [r.name, r.type]),
      );

      expect(columns.uid).toBe("TEXT");
      expect(columns.email).toBe("TEXT");
      expect(columns.is_admin).toBe("INTEGER");
      expect(columns.version).toBe("INTEGER");
      expect(columns.tts_rpm).toBe("INTEGER");
      expect(columns.monthly_text_limit).toBe("INTEGER");
      expect(columns.created_at).toBe("TEXT");
      expect(columns.updated_at).toBe("TEXT");
    });

    it("should have correct column types for wallets", async () => {
      const result = await client.execute("PRAGMA table_info(wallets)");
      const columns = Object.fromEntries(
        result.rows.map((r) => [r.name, r.type]),
      );

      expect(columns.uid).toBe("TEXT");
      expect(columns.vff_balance).toBe("INTEGER");
      expect(columns.paid_vf_balance).toBe("INTEGER");
      expect(columns.vc_free_balance).toBe("INTEGER");
      expect(columns.vc_paid_balance).toBe("INTEGER");
      expect(columns.monthly_free_remaining).toBe("INTEGER");
      expect(columns.updated_at).toBe("INTEGER");
      expect(columns.created_at).toBe("INTEGER");
    });

    it("should have correct column types for tts_generation_history", async () => {
      const result = await client.execute(
        "PRAGMA table_info(tts_generation_history)",
      );
      const columns = Object.fromEntries(
        result.rows.map((r) => [r.name, r.type]),
      );

      expect(columns.id).toBe("TEXT");
      expect(columns.user_id).toBe("TEXT");
      expect(columns.type).toBe("TEXT");
      expect(columns.duration_seconds).toBe("REAL");
      expect(columns.char_count).toBe("INTEGER");
      expect(columns.vf_cost).toBe("INTEGER");
      expect(columns.is_expired).toBe("INTEGER");
      expect(columns.created_at).toBe("INTEGER");
    });
  });

  // ---------------------------------------------------------------------------
  // NOT NULL constraints
  // ---------------------------------------------------------------------------
  describe("NOT NULL constraints", () => {
    it("should enforce NOT NULL on user_profiles.email", async () => {
      await expect(
        db.insert(schema.users).values({
          uid: "nn-test-1",
          email: null as any,
          createdAt: "2026-01-01",
          updatedAt: "2026-01-01",
        }),
      ).rejects.toThrow();
    });

    it("should enforce NOT NULL on user_profiles.created_at", async () => {
      await expect(
        db.insert(schema.users).values({
          uid: "nn-test-2",
          email: "nn2@test.com",
          createdAt: null as any,
          updatedAt: "2026-01-01",
        }),
      ).rejects.toThrow();
    });

    it("should enforce NOT NULL on billing_webhook_events.type", async () => {
      await expect(
        db.insert(schema.billingWebhookEvents).values({
          id: "nn-test-3",
          type: null as any,
          status: "received",
          createdAt: Date.now(),
        }),
      ).rejects.toThrow();
    });

    it("should enforce NOT NULL on tts_generation_history.user_id", async () => {
      await expect(
        db.insert(schema.ttsGenerationHistory).values({
          id: "nn-test-4",
          userId: null as any,
          type: "tts",
          createdAt: Date.now(),
        }),
      ).rejects.toThrow();
    });
  });

  // ---------------------------------------------------------------------------
  // DEFAULT values via raw SQL
  // ---------------------------------------------------------------------------
  describe("DEFAULT values via raw SQL", () => {
    it("user_profiles should have correct column defaults", async () => {
      const result = await client.execute("PRAGMA table_info(user_profiles)");
      const defaults = Object.fromEntries(
        result.rows.map((r) => [r.name, r.dflt_value]),
      );

      // SQLite stores INTEGER defaults as their string form
      expect(defaults.is_admin).toBe("0");
      expect(defaults.role).toBe("'user'");
      expect(defaults.status).toBe("'active'");
      expect(defaults.plan).toBe("'free'");
      expect(defaults.version).toBe("1");
      expect(defaults.kyc_status).toBe("'none'");
      expect(defaults.tts_rpm).toBe("10");
      expect(defaults.monthly_text_limit).toBe("100000");
      expect(defaults.ui_theme).toBe("'dark'");
      expect(defaults.show_scrollbars).toBe("0");
      expect(defaults.intro_offer_claimed).toBe("0");
    });

    it("wallets should default all balances to 0", async () => {
      const result = await client.execute("PRAGMA table_info(wallets)");
      const defaults = Object.fromEntries(
        result.rows.map((r) => [r.name, r.dflt_value]),
      );

      expect(defaults.vff_balance).toBe("0");
      expect(defaults.paid_vf_balance).toBe("0");
      expect(defaults.vc_free_balance).toBe("0");
      expect(defaults.vc_paid_balance).toBe("0");
      expect(defaults.monthly_free_remaining).toBe("0");
    });

    it("tts_generation_history should have correct defaults", async () => {
      const result = await client.execute(
        "PRAGMA table_info(tts_generation_history)",
      );
      const defaults = Object.fromEntries(
        result.rows.map((r) => [r.name, r.dflt_value]),
      );

      expect(defaults.type).toBe("'tts'");
      expect(defaults.char_count).toBe("0");
      expect(defaults.vf_cost).toBe("0");
      expect(defaults.status).toBe("'completed'");
      expect(defaults.is_expired).toBe("0");
      expect(defaults.r2_bucket).toBe("'AUDIO_BUCKET'");
    });

    it("billing_webhook_events should default status to received", async () => {
      const result = await client.execute(
        "PRAGMA table_info(billing_webhook_events)",
      );
      const defaults = Object.fromEntries(
        result.rows.map((r) => [r.name, r.dflt_value]),
      );

      expect(defaults.status).toBe("'received'");
      expect(defaults.payload_json).toBe("'{}'");
    });
  });

  // ---------------------------------------------------------------------------
  // UNIQUE constraint enforcement
  // ---------------------------------------------------------------------------
  describe("UNIQUE constraint enforcement", () => {
    it("should enforce UNIQUE on user_profiles.email", async () => {
      await db.insert(schema.users).values({
        uid: "uniq-1",
        email: "unique@test.com",
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
      });

      await expect(
        db.insert(schema.users).values({
          uid: "uniq-2",
          email: "unique@test.com",
          createdAt: "2026-01-01",
          updatedAt: "2026-01-01",
        }),
      ).rejects.toThrow();
    });
  });

  // ---------------------------------------------------------------------------
  // PRIMARY KEY enforcement
  // ---------------------------------------------------------------------------
  describe("PRIMARY KEY enforcement", () => {
    it("should enforce PK on wallets.uid", async () => {
      await db.insert(schema.wallets).values({
        uid: "pk-w-1",
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      await expect(
        db.insert(schema.wallets).values({
          uid: "pk-w-1",
          updatedAt: new Date(1000),
          createdAt: new Date(1000),
        }),
      ).rejects.toThrow();
    });

    it("should enforce PK on billing_webhook_events.id", async () => {
      await db.insert(schema.billingWebhookEvents).values({
        id: "pk-bwe-1",
        type: "test",
        status: "received",
        createdAt: Date.now(),
      });

      await expect(
        db.insert(schema.billingWebhookEvents).values({
          id: "pk-bwe-1",
          type: "test",
          status: "received",
          createdAt: Date.now(),
        }),
      ).rejects.toThrow();
    });

    it("should enforce PK on tts_generation_history.id", async () => {
      await db.insert(schema.ttsGenerationHistory).values({
        id: "pk-tts-1",
        userId: "some-user",
        type: "tts",
        createdAt: Date.now(),
      });

      await expect(
        db.insert(schema.ttsGenerationHistory).values({
          id: "pk-tts-1",
          userId: "some-user",
          type: "tts",
          createdAt: Date.now(),
        }),
      ).rejects.toThrow();
    });
  });

  // ---------------------------------------------------------------------------
  // Drizzle-orm schema ↔ SQL schema consistency
  // ---------------------------------------------------------------------------
  describe("Drizzle schema ↔ SQL schema consistency", () => {
    it("should allow inserting and reading all 5 table types via drizzle", async () => {
      // user_profiles
      await db.insert(schema.users).values({
        uid: "consist-1",
        email: "consist@test.com",
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
      });
      const users = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "consist-1"));
      expect(users).toHaveLength(1);

      // wallets
      await db.insert(schema.wallets).values({
        uid: "consist-1",
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });
      const wallets = await db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "consist-1"));
      expect(wallets).toHaveLength(1);

      // account_entitlements
      await db.insert(schema.accountEntitlements).values({
        uid: "consist-1",
        updatedAt: "2026-01-01",
      });
      const entitlements = await db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "consist-1"));
      expect(entitlements).toHaveLength(1);

      // billing_webhook_events
      await db.insert(schema.billingWebhookEvents).values({
        id: "consist-evt",
        type: "test",
        status: "received",
        createdAt: Date.now(),
      });
      const events = await db
        .select()
        .from(schema.billingWebhookEvents)
        .where(eq(schema.billingWebhookEvents.id, "consist-evt"));
      expect(events).toHaveLength(1);

      // tts_generation_history
      await db.insert(schema.ttsGenerationHistory).values({
        id: "consist-tts",
        userId: "consist-1",
        type: "tts",
        createdAt: Date.now(),
      });
      const ttsRecords = await db
        .select()
        .from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.id, "consist-tts"));
      expect(ttsRecords).toHaveLength(1);
    });
  });
});
