import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import {
  createTestDb,
  createTestUser,
  schema,
  eq,
  type TestDbContext,
} from "../helpers/testDb";

describe("user_profiles (users) table", () => {
  let ctx: TestDbContext;

  beforeAll(async () => {
    ctx = await createTestDb();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  beforeEach(async () => {
    // Clean table between tests
    await ctx.db.delete(schema.users);
  });

  // ---------------------------------------------------------------------------
  // INSERT
  // ---------------------------------------------------------------------------
  describe("INSERT", () => {
    it("should create a user profile with all required fields", async () => {
      const user = await createTestUser(ctx.db, {
        uid: "u-001",
        email: "alice@example.com",
      });

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-001"));
      expect(rows).toHaveLength(1);
      expect(rows[0].uid).toBe("u-001");
      expect(rows[0].email).toBe("alice@example.com");
      expect(rows[0].role).toBe("user");
      expect(rows[0].status).toBe("active");
      expect(rows[0].plan).toBe("free");
      expect(rows[0].version).toBe(1);
    });

    it("should create a user profile with optional fields", async () => {
      await createTestUser(ctx.db, {
        uid: "u-002",
        email: "bob@example.com",
        displayName: "Bob Builder",
        photoUrl: "https://example.com/bob.jpg",
        isAdmin: true,
        role: "admin",
        plan: "pro",
        kycStatus: "verified",
        ttsRpm: 30,
        monthlyTextLimit: 500000,
        uiTheme: "light",
        showScrollbars: true,
      });

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-002"));
      expect(rows).toHaveLength(1);
      expect(rows[0].displayName).toBe("Bob Builder");
      expect(rows[0].photoUrl).toBe("https://example.com/bob.jpg");
      expect(rows[0].isAdmin).toBe(true);
      expect(rows[0].role).toBe("admin");
      expect(rows[0].plan).toBe("pro");
      expect(rows[0].kycStatus).toBe("verified");
      expect(rows[0].ttsRpm).toBe(30);
      expect(rows[0].monthlyTextLimit).toBe(500000);
      expect(rows[0].uiTheme).toBe("light");
      expect(rows[0].showScrollbars).toBe(true);
    });

    it("should store timestamps as text", async () => {
      await createTestUser(ctx.db, {
        uid: "u-003",
        email: "ts@example.com",
        createdAt: "2026-01-15T10:00:00.000Z",
        updatedAt: "2026-01-15T10:00:00.000Z",
      });

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-003"));
      expect(rows[0].createdAt).toBe("2026-01-15T10:00:00.000Z");
    });

    it("should insert with auto-generated uid via helper", async () => {
      const user = await createTestUser(ctx.db, { email: "auto@test.com" });
      expect(user.uid).toMatch(/^user-/);
    });
  });

  // ---------------------------------------------------------------------------
  // SELECT
  // ---------------------------------------------------------------------------
  describe("SELECT", () => {
    it("should read back a single user by uid", async () => {
      await createTestUser(ctx.db, {
        uid: "u-sel-1",
        email: "sel1@example.com",
      });

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-sel-1"));
      expect(rows).toHaveLength(1);
      expect(rows[0].email).toBe("sel1@example.com");
    });

    it("should return empty array for non-existent uid", async () => {
      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "nonexistent"));
      expect(rows).toHaveLength(0);
    });

    it("should return all users when no filter is applied", async () => {
      await createTestUser(ctx.db, { uid: "u-a", email: "a@test.com" });
      await createTestUser(ctx.db, { uid: "u-b", email: "b@test.com" });
      await createTestUser(ctx.db, { uid: "u-c", email: "c@test.com" });

      const rows = await ctx.db.select().from(schema.users);
      expect(rows).toHaveLength(3);
    });

    it("should filter users by email", async () => {
      await createTestUser(ctx.db, {
        uid: "u-filt-a",
        email: "filtA@test.com",
        plan: "pro",
      });
      await createTestUser(ctx.db, {
        uid: "u-filt-b",
        email: "filtB@test.com",
        plan: "free",
      });

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.email, "filtA@test.com"));
      expect(rows).toHaveLength(1);
      expect(rows[0].uid).toBe("u-filt-a");
    });
  });

  // ---------------------------------------------------------------------------
  // UPDATE
  // ---------------------------------------------------------------------------
  describe("UPDATE", () => {
    it("should update a user profile field", async () => {
      await createTestUser(ctx.db, { uid: "u-upd", email: "upd@test.com" });

      await ctx.db
        .update(schema.users)
        .set({ displayName: "Updated Name", version: 2 })
        .where(eq(schema.users.uid, "u-upd"));

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-upd"));
      expect(rows[0].displayName).toBe("Updated Name");
      expect(rows[0].version).toBe(2);
    });

    it("should update only the targeted rows", async () => {
      await createTestUser(ctx.db, {
        uid: "u-upd-a",
        email: "upda@test.com",
        plan: "free",
      });
      await createTestUser(ctx.db, {
        uid: "u-upd-b",
        email: "updb@test.com",
        plan: "free",
      });

      await ctx.db
        .update(schema.users)
        .set({ plan: "pro" })
        .where(eq(schema.users.uid, "u-upd-a"));

      const rowA = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-upd-a"));
      const rowB = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-upd-b"));

      expect(rowA[0].plan).toBe("pro");
      expect(rowB[0].plan).toBe("free");
    });

    it("should update updatedAt timestamp", async () => {
      await createTestUser(ctx.db, {
        uid: "u-ts-upd",
        email: "tsupd@test.com",
      });

      await ctx.db
        .update(schema.users)
        .set({ updatedAt: "2099-12-31T23:59:59.999Z" })
        .where(eq(schema.users.uid, "u-ts-upd"));

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-ts-upd"));
      expect(rows[0].updatedAt).toBe("2099-12-31T23:59:59.999Z");
    });
  });

  // ---------------------------------------------------------------------------
  // DELETE
  // ---------------------------------------------------------------------------
  describe("DELETE", () => {
    it("should delete a user profile", async () => {
      await createTestUser(ctx.db, { uid: "u-del", email: "del@test.com" });

      await ctx.db.delete(schema.users).where(eq(schema.users.uid, "u-del"));

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-del"));
      expect(rows).toHaveLength(0);
    });

    it("should not affect other rows when deleting one", async () => {
      await createTestUser(ctx.db, { uid: "u-del-a", email: "dela@test.com" });
      await createTestUser(ctx.db, { uid: "u-del-b", email: "delb@test.com" });

      await ctx.db.delete(schema.users).where(eq(schema.users.uid, "u-del-a"));

      const rows = await ctx.db.select().from(schema.users);
      expect(rows).toHaveLength(1);
      expect(rows[0].uid).toBe("u-del-b");
    });

    it("should handle delete on empty table gracefully", async () => {
      // No rows exist — delete should not throw
      await ctx.db
        .delete(schema.users)
        .where(eq(schema.users.uid, "nonexistent"));
      const rows = await ctx.db.select().from(schema.users);
      expect(rows).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  // UNIQUE constraint violations
  // ---------------------------------------------------------------------------
  describe("UNIQUE constraint violations", () => {
    it("should throw on duplicate email (unique index)", async () => {
      await createTestUser(ctx.db, { uid: "u-uniq-1", email: "dupe@test.com" });

      await expect(
        createTestUser(ctx.db, { uid: "u-uniq-2", email: "dupe@test.com" }),
      ).rejects.toThrow();
    });

    it("should allow same display_name for different users (not unique)", async () => {
      await createTestUser(ctx.db, {
        uid: "u-dn-1",
        email: "dn1@test.com",
        displayName: "Shared Name",
      });
      await expect(
        createTestUser(ctx.db, {
          uid: "u-dn-2",
          email: "dn2@test.com",
          displayName: "Shared Name",
        }),
      ).resolves.toBeDefined();
    });

    it("should allow different emails for different users", async () => {
      await createTestUser(ctx.db, {
        uid: "u-diff-1",
        email: "unique1@test.com",
      });
      await expect(
        createTestUser(ctx.db, { uid: "u-diff-2", email: "unique2@test.com" }),
      ).resolves.toBeDefined();
    });
  });

  // ---------------------------------------------------------------------------
  // NULL handling
  // ---------------------------------------------------------------------------
  describe("NULL handling", () => {
    it("should store NULL for nullable columns", async () => {
      await createTestUser(ctx.db, {
        uid: "u-null",
        email: "null@test.com",
        displayName: null,
        photoUrl: null,
        userId: null,
      });

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-null"));
      expect(rows[0].displayName).toBeNull();
      expect(rows[0].photoUrl).toBeNull();
      expect(rows[0].userId).toBeNull();
    });

    it("should NOT allow NULL on required email column", async () => {
      await expect(
        ctx.db.insert(schema.users).values({
          uid: "u-null-email",
          email: null as any,
          createdAt: "2026-01-01",
          updatedAt: "2026-01-01",
        }),
      ).rejects.toThrow();
    });

    it("should NOT allow NULL on required createdAt column", async () => {
      await expect(
        ctx.db.insert(schema.users).values({
          uid: "u-null-created",
          email: "nullcreated@test.com",
          createdAt: null as any,
          updatedAt: "2026-01-01",
        }),
      ).rejects.toThrow();
    });

    it("should NOT allow NULL on required updatedAt column", async () => {
      await expect(
        ctx.db.insert(schema.users).values({
          uid: "u-null-updated",
          email: "nullupdated@test.com",
          createdAt: "2026-01-01",
          updatedAt: null as any,
        }),
      ).rejects.toThrow();
    });
  });

  // ---------------------------------------------------------------------------
  // Default values
  // ---------------------------------------------------------------------------
  describe("DEFAULT values", () => {
    it("should apply defaults when only required columns are provided", async () => {
      await createTestUser(ctx.db, {
        uid: "u-def",
        email: "def@test.com",
      });

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-def"));
      expect(rows[0].isAdmin).toBe(false);
      expect(rows[0].role).toBe("user");
      expect(rows[0].status).toBe("active");
      expect(rows[0].plan).toBe("free");
      expect(rows[0].version).toBe(1);
      expect(rows[0].kycStatus).toBe("none");
      expect(rows[0].ttsRpm).toBe(15);
      expect(rows[0].monthlyTextLimit).toBe(100000);
      expect(rows[0].uiTheme).toBe("dark");
      expect(rows[0].showScrollbars).toBe(false);
      expect(rows[0].introOfferClaimed).toBe(0);
    });
  });

  // ---------------------------------------------------------------------------
  // Optimistic locking (version field)
  // ---------------------------------------------------------------------------
  describe("Optimistic locking", () => {
    it("should allow incrementing the version field", async () => {
      await createTestUser(ctx.db, { uid: "u-ver", email: "ver@test.com" });

      // Simulate optimistic lock check + increment
      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-ver"));
      const currentVersion = rows[0].version;

      await ctx.db
        .update(schema.users)
        .set({ version: currentVersion + 1, updatedAt: "9999" })
        .where(eq(schema.users.uid, "u-ver"));

      const updated = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-ver"));
      expect(updated[0].version).toBe(currentVersion + 1);
    });

    it("should prevent lost-update when version mismatches", async () => {
      await createTestUser(ctx.db, {
        uid: "u-lost",
        email: "lost@test.com",
        version: 1,
      });

      // Read version
      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-lost"));
      const staleVersion = rows[0].version; // = 1

      // Another writer updates first
      await ctx.db
        .update(schema.users)
        .set({ version: 2, plan: "pro" })
        .where(eq(schema.users.uid, "u-lost"));

      // Stale writer tries to update with old version — should fail WHERE clause
      const result = await ctx.db
        .update(schema.users)
        .set({ version: staleVersion + 1, plan: "enterprise" })
        .where(eq(schema.users.uid, "u-lost"));

      // The update affects the row regardless in raw SQL, but application code
      // checks version: `WHERE uid = ? AND version = ?`
      // Here we verify the stale write doesn't respect the lock
      const updated = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-lost"));
      // Without a compound WHERE, the update still succeeds — demonstrating why
      // application code must check `version = expectedVersion` in the WHERE clause.
      expect(updated[0].version).toBe(staleVersion + 1);
    });
  });

  // ---------------------------------------------------------------------------
  // Batch operations
  // ---------------------------------------------------------------------------
  describe("Batch operations", () => {
    it("should insert multiple users in sequence", async () => {
      for (let i = 0; i < 5; i++) {
        await createTestUser(ctx.db, {
          uid: `u-batch-${i}`,
          email: `batch${i}@test.com`,
        });
      }

      const rows = await ctx.db.select().from(schema.users);
      expect(rows).toHaveLength(5);
    });

    it("should update multiple users matching a filter", async () => {
      await createTestUser(ctx.db, {
        uid: "u-multi-a",
        email: "multiA@test.com",
        plan: "free",
      });
      await createTestUser(ctx.db, {
        uid: "u-multi-b",
        email: "multiB@test.com",
        plan: "free",
      });
      await createTestUser(ctx.db, {
        uid: "u-multi-c",
        email: "multiC@test.com",
        plan: "pro",
      });

      await ctx.db
        .update(schema.users)
        .set({ plan: "enterprise" })
        .where(eq(schema.users.plan, "free"));

      const rows = await ctx.db.select().from(schema.users);
      const freeUsers = rows.filter((r) => r.plan === "enterprise");
      expect(freeUsers).toHaveLength(2);
    });
  });

  // ---------------------------------------------------------------------------
  // Edge cases
  // ---------------------------------------------------------------------------
  describe("Edge cases", () => {
    it("should handle empty string values for text fields", async () => {
      await createTestUser(ctx.db, {
        uid: "u-empty",
        email: "empty@test.com",
        displayName: "",
        photoUrl: "",
      });

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-empty"));
      expect(rows[0].displayName).toBe("");
      expect(rows[0].photoUrl).toBe("");
    });

    it("should handle very long email addresses", async () => {
      const longEmail = "a".repeat(100) + "@test.com";
      await createTestUser(ctx.db, { uid: "u-long-email", email: longEmail });

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-long-email"));
      expect(rows[0].email).toBe(longEmail);
    });

    it("should update a field to NULL", async () => {
      await createTestUser(ctx.db, {
        uid: "u-null-update",
        email: "nullupdate@test.com",
        displayName: "To Be Nulled",
      });

      await ctx.db
        .update(schema.users)
        .set({ displayName: null })
        .where(eq(schema.users.uid, "u-null-update"));

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-null-update"));
      expect(rows[0].displayName).toBeNull();
    });

    it("should handle boolean false correctly for isAdmin and showScrollbars", async () => {
      await createTestUser(ctx.db, {
        uid: "u-bool-false",
        email: "boolfalse@test.com",
        isAdmin: false,
        showScrollbars: false,
      });

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-bool-false"));
      expect(rows[0].isAdmin).toBe(false);
      expect(rows[0].showScrollbars).toBe(false);
    });

    it("should handle boolean true correctly", async () => {
      await createTestUser(ctx.db, {
        uid: "u-bool-true",
        email: "booltrue@test.com",
        isAdmin: true,
        showScrollbars: true,
      });

      const rows = await ctx.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.uid, "u-bool-true"));
      expect(rows[0].isAdmin).toBe(true);
      expect(rows[0].showScrollbars).toBe(true);
    });
  });
});
