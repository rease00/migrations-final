import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import {
  createTestDb,
  createTestUser,
  schema,
  eq,
  type TestDbContext,
} from "../helpers/testDb";

describe("wallets table", () => {
  let ctx: TestDbContext;

  beforeAll(async () => {
    ctx = await createTestDb();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  beforeEach(async () => {
    await ctx.db.delete(schema.wallets);
    await ctx.db.delete(schema.users);
  });

  // ---------------------------------------------------------------------------
  // INSERT
  // ---------------------------------------------------------------------------
  describe("INSERT", () => {
    it("should create a wallet with all defaults", async () => {
      await createTestUser(ctx.db, { uid: "w-001", email: "w1@test.com" });

      await ctx.db.insert(schema.wallets).values({
        uid: "w-001",
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-001"));

      expect(rows).toHaveLength(1);
      expect(rows[0].vffBalance).toBe(0);
      expect(rows[0].paidVfBalance).toBe(0);
      expect(rows[0].vcFreeBalance).toBe(0);
      expect(rows[0].vcPaidBalance).toBe(0);
      expect(rows[0].monthlyFreeRemaining).toBe(0);
    });

    it("should create a wallet with custom balances", async () => {
      await createTestUser(ctx.db, { uid: "w-002", email: "w2@test.com" });

      await ctx.db.insert(schema.wallets).values({
        uid: "w-002",
        vffBalance: 5000,
        paidVfBalance: 2500,
        vcFreeBalance: 100,
        vcPaidBalance: 50,
        monthlyFreeRemaining: 10,
        updatedAt: new Date(2000),
        createdAt: new Date(2000),
      });

      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-002"));

      expect(rows[0].vffBalance).toBe(5000);
      expect(rows[0].paidVfBalance).toBe(2500);
      expect(rows[0].vcFreeBalance).toBe(100);
      expect(rows[0].vcPaidBalance).toBe(50);
      expect(rows[0].monthlyFreeRemaining).toBe(10);
    });

    it("should create wallets for multiple users", async () => {
      for (let i = 0; i < 3; i++) {
        await createTestUser(ctx.db, {
          uid: `w-multi-${i}`,
          email: `wm${i}@test.com`,
        });
        await ctx.db.insert(schema.wallets).values({
          uid: `w-multi-${i}`,
          vffBalance: i * 100,
          updatedAt: new Date(1000),
          createdAt: new Date(1000),
        });
      }

      const rows = await ctx.db.select().from(schema.wallets);
      expect(rows).toHaveLength(3);
    });
  });

  // ---------------------------------------------------------------------------
  // SELECT
  // ---------------------------------------------------------------------------
  describe("SELECT", () => {
    it("should read back a wallet by uid", async () => {
      await createTestUser(ctx.db, { uid: "w-sel", email: "wsel@test.com" });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-sel",
        vffBalance: 999,
        updatedAt: new Date(),
        createdAt: new Date(),
      });

      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-sel"));

      expect(rows).toHaveLength(1);
      expect(rows[0].vffBalance).toBe(999);
    });

    it("should return empty for non-existent wallet", async () => {
      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "nonexistent-wallet"));
      expect(rows).toHaveLength(0);
    });

    it("should return all wallets when no filter is applied", async () => {
      await createTestUser(ctx.db, { uid: "w-all-a", email: "waa@test.com" });
      await createTestUser(ctx.db, { uid: "w-all-b", email: "wab@test.com" });

      await ctx.db.insert(schema.wallets).values({
        uid: "w-all-a",
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-all-b",
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      const rows = await ctx.db.select().from(schema.wallets);
      expect(rows).toHaveLength(2);
    });
  });

  // ---------------------------------------------------------------------------
  // UPDATE — Balance management
  // ---------------------------------------------------------------------------
  describe("UPDATE (balance management)", () => {
    it("should increment vffBalance (credit user)", async () => {
      await createTestUser(ctx.db, { uid: "w-cred", email: "wcred@test.com" });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-cred",
        vffBalance: 1000,
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      // Simulate credit: read current, add, write back
      const before = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-cred"));
      const newBalance = before[0].vffBalance + 500;

      await ctx.db
        .update(schema.wallets)
        .set({ vffBalance: newBalance, updatedAt: new Date(2000) })
        .where(eq(schema.wallets.uid, "w-cred"));

      const after = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-cred"));
      expect(after[0].vffBalance).toBe(1500);
    });

    it("should decrement vffBalance (debit user)", async () => {
      await createTestUser(ctx.db, { uid: "w-deb", email: "wdeb@test.com" });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-deb",
        vffBalance: 1000,
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      const before = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-deb"));
      const newBalance = before[0].vffBalance - 300;

      await ctx.db
        .update(schema.wallets)
        .set({ vffBalance: newBalance, updatedAt: new Date(2000) })
        .where(eq(schema.wallets.uid, "w-deb"));

      const after = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-deb"));
      expect(after[0].vffBalance).toBe(700);
    });

    it("should allow zero and negative balance values", async () => {
      await createTestUser(ctx.db, { uid: "w-neg", email: "wneg@test.com" });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-neg",
        vffBalance: 100,
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      // Set to 0
      await ctx.db
        .update(schema.wallets)
        .set({ vffBalance: 0 })
        .where(eq(schema.wallets.uid, "w-neg"));

      let rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-neg"));
      expect(rows[0].vffBalance).toBe(0);

      // SQLite doesn't enforce CHECK on INTEGER columns by default; negative is allowed
      await ctx.db
        .update(schema.wallets)
        .set({ vffBalance: -50 })
        .where(eq(schema.wallets.uid, "w-neg"));

      rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-neg"));
      expect(rows[0].vffBalance).toBe(-50);
    });

    it("should update multiple balance columns atomically", async () => {
      await createTestUser(ctx.db, {
        uid: "w-multi",
        email: "wmulti@test.com",
      });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-multi",
        vffBalance: 0,
        paidVfBalance: 0,
        vcFreeBalance: 0,
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      await ctx.db
        .update(schema.wallets)
        .set({
          vffBalance: 1000,
          paidVfBalance: 500,
          vcFreeBalance: 25,
          updatedAt: new Date(2000),
        })
        .where(eq(schema.wallets.uid, "w-multi"));

      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-multi"));
      expect(rows[0].vffBalance).toBe(1000);
      expect(rows[0].paidVfBalance).toBe(500);
      expect(rows[0].vcFreeBalance).toBe(25);
    });

    it("should update only targeted wallet", async () => {
      await createTestUser(ctx.db, {
        uid: "w-target-a",
        email: "wtA@test.com",
      });
      await createTestUser(ctx.db, {
        uid: "w-target-b",
        email: "wtB@test.com",
      });

      await ctx.db.insert(schema.wallets).values({
        uid: "w-target-a",
        vffBalance: 100,
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-target-b",
        vffBalance: 200,
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      await ctx.db
        .update(schema.wallets)
        .set({ vffBalance: 999 })
        .where(eq(schema.wallets.uid, "w-target-a"));

      const rowA = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-target-a"));
      const rowB = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-target-b"));

      expect(rowA[0].vffBalance).toBe(999);
      expect(rowB[0].vffBalance).toBe(200);
    });

    it("should update monthlyFreeRemaining", async () => {
      await createTestUser(ctx.db, {
        uid: "w-monthly",
        email: "wmonthly@test.com",
      });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-monthly",
        monthlyFreeRemaining: 10,
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      await ctx.db
        .update(schema.wallets)
        .set({ monthlyFreeRemaining: 0 })
        .where(eq(schema.wallets.uid, "w-monthly"));

      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-monthly"));
      expect(rows[0].monthlyFreeRemaining).toBe(0);
    });

    it("should handle large balance values", async () => {
      await createTestUser(ctx.db, {
        uid: "w-large",
        email: "wlarge@test.com",
      });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-large",
        vffBalance: 2147483647, // max 32-bit signed int
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-large"));
      expect(rows[0].vffBalance).toBe(2147483647);
    });
  });

  // ---------------------------------------------------------------------------
  // DELETE
  // ---------------------------------------------------------------------------
  describe("DELETE", () => {
    it("should delete a wallet", async () => {
      await createTestUser(ctx.db, { uid: "w-del", email: "wdel@test.com" });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-del",
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      await ctx.db
        .delete(schema.wallets)
        .where(eq(schema.wallets.uid, "w-del"));

      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-del"));
      expect(rows).toHaveLength(0);
    });

    it("should not affect other wallets when deleting one", async () => {
      await createTestUser(ctx.db, { uid: "w-del-a", email: "wdelA@test.com" });
      await createTestUser(ctx.db, { uid: "w-del-b", email: "wdelB@test.com" });

      await ctx.db.insert(schema.wallets).values({
        uid: "w-del-a",
        vffBalance: 100,
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-del-b",
        vffBalance: 200,
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      await ctx.db
        .delete(schema.wallets)
        .where(eq(schema.wallets.uid, "w-del-a"));

      const rows = await ctx.db.select().from(schema.wallets);
      expect(rows).toHaveLength(1);
      expect(rows[0].uid).toBe("w-del-b");
    });

    it("should handle delete on empty table gracefully", async () => {
      await ctx.db
        .delete(schema.wallets)
        .where(eq(schema.wallets.uid, "nonexistent"));
      const rows = await ctx.db.select().from(schema.wallets);
      expect(rows).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  // UNIQUE / PK constraint
  // ---------------------------------------------------------------------------
  describe("UNIQUE constraint violations", () => {
    it("should reject duplicate uid (primary key)", async () => {
      await createTestUser(ctx.db, { uid: "w-pk", email: "wpk@test.com" });

      await ctx.db.insert(schema.wallets).values({
        uid: "w-pk",
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      await expect(
        ctx.db.insert(schema.wallets).values({
          uid: "w-pk",
          updatedAt: new Date(1000),
          createdAt: new Date(1000),
        }),
      ).rejects.toThrow();
    });

    it("should allow different uids for different wallets", async () => {
      await createTestUser(ctx.db, { uid: "w-ok-1", email: "wok1@test.com" });
      await createTestUser(ctx.db, { uid: "w-ok-2", email: "wok2@test.com" });

      await ctx.db.insert(schema.wallets).values({
        uid: "w-ok-1",
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });
      await expect(
        ctx.db.insert(schema.wallets).values({
          uid: "w-ok-2",
          updatedAt: new Date(1000),
          createdAt: new Date(1000),
        }),
      ).resolves.toBeDefined();
    });
  });

  // ---------------------------------------------------------------------------
  // Default values
  // ---------------------------------------------------------------------------
  describe("DEFAULT values", () => {
    it("should default all balances to 0", async () => {
      await createTestUser(ctx.db, { uid: "w-def", email: "wdef@test.com" });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-def",
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-def"));

      expect(rows[0].vffBalance).toBe(0);
      expect(rows[0].paidVfBalance).toBe(0);
      expect(rows[0].vcFreeBalance).toBe(0);
      expect(rows[0].vcPaidBalance).toBe(0);
      expect(rows[0].monthlyFreeRemaining).toBe(0);
    });
  });

  // ---------------------------------------------------------------------------
  // NULL handling
  // ---------------------------------------------------------------------------
  describe("NULL handling", () => {
    it("should NOT allow NULL on required uid column", async () => {
      await expect(
        ctx.db.insert(schema.wallets).values({
          uid: null as any,
          updatedAt: new Date(1000),
          createdAt: new Date(1000),
        }),
      ).rejects.toThrow();
    });

    it("should NOT allow NULL on required vffBalance column", async () => {
      await expect(
        ctx.db.insert(schema.wallets).values({
          uid: "w-null-bal",
          vffBalance: null as any,
          updatedAt: new Date(1000),
          createdAt: new Date(1000),
        }),
      ).rejects.toThrow();
    });

    it("should NOT allow NULL on required updatedAt column", async () => {
      await expect(
        ctx.db.insert(schema.wallets).values({
          uid: "w-null-upd",
          updatedAt: null as any,
          createdAt: new Date(1000),
        }),
      ).rejects.toThrow();
    });

    it("should NOT allow NULL on required createdAt column", async () => {
      await expect(
        ctx.db.insert(schema.wallets).values({
          uid: "w-null-created",
          updatedAt: new Date(1000),
          createdAt: null as any,
        }),
      ).rejects.toThrow();
    });
  });

  // ---------------------------------------------------------------------------
  // Timestamp handling
  // ---------------------------------------------------------------------------
  describe("Timestamp handling", () => {
    it("should store and retrieve Date objects as integers", async () => {
      await createTestUser(ctx.db, { uid: "w-ts", email: "wts@test.com" });

      const now = Date.now();
      await ctx.db.insert(schema.wallets).values({
        uid: "w-ts",
        updatedAt: new Date(now),
        createdAt: new Date(now),
      });

      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-ts"));

      // drizzle-orm maps timestamp_ms columns to Date objects
      expect(rows[0].updatedAt).toBeInstanceOf(Date);
      expect(rows[0].createdAt).toBeInstanceOf(Date);
      expect(rows[0].updatedAt.getTime()).toBe(now);
      expect(rows[0].createdAt.getTime()).toBe(now);
    });

    it("should store different timestamps for createdAt and updatedAt", async () => {
      await createTestUser(ctx.db, {
        uid: "w-ts-diff",
        email: "wtsdiff@test.com",
      });

      const created = new Date("2026-01-01T00:00:00.000Z");
      const updated = new Date("2026-06-14T12:00:00.000Z");

      await ctx.db.insert(schema.wallets).values({
        uid: "w-ts-diff",
        createdAt: created,
        updatedAt: updated,
      });

      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-ts-diff"));

      expect(rows[0].createdAt.getTime()).toBe(created.getTime());
      expect(rows[0].updatedAt.getTime()).toBe(updated.getTime());
    });
  });

  // ---------------------------------------------------------------------------
  // Balance management scenarios
  // ---------------------------------------------------------------------------
  describe("Balance management scenarios", () => {
    it("should simulate full credit-debit cycle", async () => {
      await createTestUser(ctx.db, {
        uid: "w-cycle",
        email: "wcycle@test.com",
      });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-cycle",
        vffBalance: 0,
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      // Credit 1000
      await ctx.db
        .update(schema.wallets)
        .set({ vffBalance: 1000, updatedAt: new Date(2000) })
        .where(eq(schema.wallets.uid, "w-cycle"));

      // Debit 300
      await ctx.db
        .update(schema.wallets)
        .set({ vffBalance: 700, updatedAt: new Date(3000) })
        .where(eq(schema.wallets.uid, "w-cycle"));

      // Credit 200
      await ctx.db
        .update(schema.wallets)
        .set({ vffBalance: 900, updatedAt: new Date(4000) })
        .where(eq(schema.wallets.uid, "w-cycle"));

      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-cycle"));
      expect(rows[0].vffBalance).toBe(900);
    });

    it("should simulate paid balance top-up and usage", async () => {
      await createTestUser(ctx.db, { uid: "w-paid", email: "wpaid@test.com" });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-paid",
        paidVfBalance: 0,
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      // User purchases credits
      await ctx.db
        .update(schema.wallets)
        .set({ paidVfBalance: 5000, updatedAt: new Date(2000) })
        .where(eq(schema.wallets.uid, "w-paid"));

      // User consumes 1500
      await ctx.db
        .update(schema.wallets)
        .set({ paidVfBalance: 3500, updatedAt: new Date(3000) })
        .where(eq(schema.wallets.uid, "w-paid"));

      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-paid"));
      expect(rows[0].paidVfBalance).toBe(3500);
    });

    it("should handle vcFreeBalance and vcPaidBalance independently", async () => {
      await createTestUser(ctx.db, { uid: "w-vc", email: "wvc@test.com" });
      await ctx.db.insert(schema.wallets).values({
        uid: "w-vc",
        vcFreeBalance: 5,
        vcPaidBalance: 10,
        updatedAt: new Date(1000),
        createdAt: new Date(1000),
      });

      // Consume a free VC credit
      await ctx.db
        .update(schema.wallets)
        .set({ vcFreeBalance: 4 })
        .where(eq(schema.wallets.uid, "w-vc"));

      const rows = await ctx.db
        .select()
        .from(schema.wallets)
        .where(eq(schema.wallets.uid, "w-vc"));
      expect(rows[0].vcFreeBalance).toBe(4);
      expect(rows[0].vcPaidBalance).toBe(10); // unchanged
    });
  });
});
