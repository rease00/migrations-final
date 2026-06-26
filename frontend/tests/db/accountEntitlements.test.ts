import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import {
  createTestDb,
  createTestUser,
  schema,
  eq,
  type TestDbContext,
} from "../helpers/testDb";

describe("account_entitlements table", () => {
  let ctx: TestDbContext;

  beforeAll(async () => {
    ctx = await createTestDb();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  beforeEach(async () => {
    await ctx.db.delete(schema.accountEntitlements);
    await ctx.db.delete(schema.users);
  });

  // ---------------------------------------------------------------------------
  // INSERT
  // ---------------------------------------------------------------------------
  describe("INSERT", () => {
    it("should create an entitlement with required fields only", async () => {
      await createTestUser(ctx.db, { uid: "e-001", email: "e1@test.com" });

      const now = "2026-06-14T00:00:00.000Z";
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-001",
        updatedAt: now,
      });

      const rows = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-001"));

      expect(rows).toHaveLength(1);
      expect(rows[0].uid).toBe("e-001");
      expect(rows[0].plan).toBe("free");
      expect(rows[0].status).toBe("active");
      expect(rows[0].monthlyVfLimit).toBe(0);
      expect(rows[0].monthlyTextLimit).toBe(100000);
      expect(rows[0].ttsRpm).toBe(10);
      expect(rows[0].payloadJson).toBe("{}");
    });

    it("should create an entitlement with all fields", async () => {
      await createTestUser(ctx.db, { uid: "e-002", email: "e2@test.com" });

      const now = "2026-06-14T00:00:00.000Z";
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-002",
        plan: "pro",
        status: "active",
        monthlyVfLimit: 10000,
        monthlyTextLimit: 500000,
        ttsRpm: 60,
        payloadJson: '{"features":["tts","cloning"]}',
        createdAt: now,
        updatedAt: now,
      });

      const rows = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-002"));

      expect(rows[0].plan).toBe("pro");
      expect(rows[0].monthlyVfLimit).toBe(10000);
      expect(rows[0].monthlyTextLimit).toBe(500000);
      expect(rows[0].ttsRpm).toBe(60);
      expect(rows[0].payloadJson).toBe('{"features":["tts","cloning"]}');
    });

    it("should create entitlement for different plans", async () => {
      const plans = ["free", "starter", "pro", "enterprise"];
      for (const plan of plans) {
        await createTestUser(ctx.db, {
          uid: `e-plan-${plan}`,
          email: `${plan}@test.com`,
        });
        await ctx.db.insert(schema.accountEntitlements).values({
          uid: `e-plan-${plan}`,
          plan,
          updatedAt: "2026-06-14T00:00:00.000Z",
        });
      }

      const rows = await ctx.db.select().from(schema.accountEntitlements);
      expect(rows).toHaveLength(4);
    });
  });

  // ---------------------------------------------------------------------------
  // SELECT
  // ---------------------------------------------------------------------------
  describe("SELECT", () => {
    it("should read back an entitlement by uid", async () => {
      await createTestUser(ctx.db, { uid: "e-sel", email: "esel@test.com" });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-sel",
        plan: "enterprise",
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      const rows = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-sel"));

      expect(rows).toHaveLength(1);
      expect(rows[0].plan).toBe("enterprise");
    });

    it("should return empty for non-existent uid", async () => {
      const rows = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "ghost"));
      expect(rows).toHaveLength(0);
    });

    it("should return all entitlements when no filter is applied", async () => {
      await createTestUser(ctx.db, { uid: "e-all-a", email: "ea@test.com" });
      await createTestUser(ctx.db, { uid: "e-all-b", email: "eb@test.com" });

      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-all-a",
        plan: "free",
        updatedAt: "2026-06-14T00:00:00.000Z",
      });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-all-b",
        plan: "pro",
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      const rows = await ctx.db.select().from(schema.accountEntitlements);
      expect(rows).toHaveLength(2);
    });
  });

  // ---------------------------------------------------------------------------
  // UPDATE
  // ---------------------------------------------------------------------------
  describe("UPDATE", () => {
    it("should update plan and limits", async () => {
      await createTestUser(ctx.db, { uid: "e-upd", email: "eupd@test.com" });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-upd",
        plan: "free",
        monthlyVfLimit: 0,
        ttsRpm: 10,
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      await ctx.db
        .update(schema.accountEntitlements)
        .set({ plan: "pro", monthlyVfLimit: 5000, ttsRpm: 30 })
        .where(eq(schema.accountEntitlements.uid, "e-upd"));

      const rows = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-upd"));

      expect(rows[0].plan).toBe("pro");
      expect(rows[0].monthlyVfLimit).toBe(5000);
      expect(rows[0].ttsRpm).toBe(30);
    });

    it("should update payload_json", async () => {
      await createTestUser(ctx.db, { uid: "e-upj", email: "eupj@test.com" });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-upj",
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      await ctx.db
        .update(schema.accountEntitlements)
        .set({ payloadJson: '{"custom":"data"}' })
        .where(eq(schema.accountEntitlements.uid, "e-upj"));

      const rows = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-upj"));

      expect(rows[0].payloadJson).toBe('{"custom":"data"}');
    });

    it("should update status field", async () => {
      await createTestUser(ctx.db, { uid: "e-stat", email: "estat@test.com" });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-stat",
        status: "active",
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      await ctx.db
        .update(schema.accountEntitlements)
        .set({ status: "suspended" })
        .where(eq(schema.accountEntitlements.uid, "e-stat"));

      const rows = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-stat"));
      expect(rows[0].status).toBe("suspended");
    });

    it("should update only targeted row", async () => {
      await createTestUser(ctx.db, { uid: "e-upd-a", email: "eupda@test.com" });
      await createTestUser(ctx.db, { uid: "e-upd-b", email: "eupdb@test.com" });

      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-upd-a",
        plan: "free",
        updatedAt: "2026-06-14T00:00:00.000Z",
      });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-upd-b",
        plan: "free",
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      await ctx.db
        .update(schema.accountEntitlements)
        .set({ plan: "pro" })
        .where(eq(schema.accountEntitlements.uid, "e-upd-a"));

      const rowA = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-upd-a"));
      const rowB = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-upd-b"));

      expect(rowA[0].plan).toBe("pro");
      expect(rowB[0].plan).toBe("free");
    });
  });

  // ---------------------------------------------------------------------------
  // DELETE
  // ---------------------------------------------------------------------------
  describe("DELETE", () => {
    it("should delete an entitlement", async () => {
      await createTestUser(ctx.db, { uid: "e-del", email: "edel@test.com" });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-del",
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      await ctx.db
        .delete(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-del"));

      const rows = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-del"));
      expect(rows).toHaveLength(0);
    });

    it("should not affect other rows when deleting one", async () => {
      await createTestUser(ctx.db, { uid: "e-del-a", email: "edela@test.com" });
      await createTestUser(ctx.db, { uid: "e-del-b", email: "edelb@test.com" });

      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-del-a",
        plan: "free",
        updatedAt: "2026-06-14T00:00:00.000Z",
      });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-del-b",
        plan: "pro",
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      await ctx.db
        .delete(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-del-a"));

      const rows = await ctx.db.select().from(schema.accountEntitlements);
      expect(rows).toHaveLength(1);
      expect(rows[0].uid).toBe("e-del-b");
    });

    it("should handle delete on non-existent record gracefully", async () => {
      await ctx.db
        .delete(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "ghost"));
      const rows = await ctx.db.select().from(schema.accountEntitlements);
      expect(rows).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  // UNIQUE constraint violations
  // ---------------------------------------------------------------------------
  describe("UNIQUE constraint violations", () => {
    it("should reject duplicate primary key (uid)", async () => {
      await createTestUser(ctx.db, { uid: "e-pk", email: "epk@test.com" });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-pk",
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      await expect(
        ctx.db.insert(schema.accountEntitlements).values({
          uid: "e-pk",
          updatedAt: "2026-06-14T00:00:00.000Z",
        }),
      ).rejects.toThrow();
    });

    it("should allow different uids for different entitlements", async () => {
      await createTestUser(ctx.db, { uid: "e-ok-1", email: "eok1@test.com" });
      await createTestUser(ctx.db, { uid: "e-ok-2", email: "eok2@test.com" });

      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-ok-1",
        updatedAt: "2026-06-14T00:00:00.000Z",
      });
      await expect(
        ctx.db.insert(schema.accountEntitlements).values({
          uid: "e-ok-2",
          updatedAt: "2026-06-14T00:00:00.000Z",
        }),
      ).resolves.toBeDefined();
    });
  });

  // ---------------------------------------------------------------------------
  // DEFAULT values
  // ---------------------------------------------------------------------------
  describe("DEFAULT values", () => {
    it("should apply all defaults when omitted", async () => {
      await createTestUser(ctx.db, { uid: "e-def", email: "edef@test.com" });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-def",
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      const rows = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-def"));

      expect(rows[0].plan).toBe("free");
      expect(rows[0].status).toBe("active");
      expect(rows[0].monthlyVfLimit).toBe(0);
      expect(rows[0].monthlyTextLimit).toBe(100000);
      expect(rows[0].ttsRpm).toBe(10);
      expect(rows[0].payloadJson).toBe("{}");
    });
  });

  // ---------------------------------------------------------------------------
  // NULL handling
  // ---------------------------------------------------------------------------
  describe("NULL handling", () => {
    it("should allow NULL on created_at", async () => {
      await createTestUser(ctx.db, { uid: "e-nul", email: "enul@test.com" });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-nul",
        createdAt: null,
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      const rows = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-nul"));
      expect(rows[0].createdAt).toBeNull();
    });

    it("should NOT allow NULL on required uid column", async () => {
      await expect(
        ctx.db.insert(schema.accountEntitlements).values({
          uid: null as any,
          updatedAt: "2026-06-14T00:00:00.000Z",
        }),
      ).rejects.toThrow();
    });

    it("should NOT allow NULL on required updatedAt column", async () => {
      await expect(
        ctx.db.insert(schema.accountEntitlements).values({
          uid: "e-null-upd",
          updatedAt: null as any,
        }),
      ).rejects.toThrow();
    });
  });

  // ---------------------------------------------------------------------------
  // Plan/feature gating scenarios
  // ---------------------------------------------------------------------------
  describe("Plan/feature gating", () => {
    it("should allow updating plan from free to pro", async () => {
      await createTestUser(ctx.db, { uid: "e-gate", email: "egate@test.com" });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-gate",
        plan: "free",
        monthlyVfLimit: 0,
        ttsRpm: 10,
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      // Simulate plan upgrade
      await ctx.db
        .update(schema.accountEntitlements)
        .set({ plan: "pro", monthlyVfLimit: 5000, ttsRpm: 30 })
        .where(eq(schema.accountEntitlements.uid, "e-gate"));

      const rows = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-gate"));
      expect(rows[0].plan).toBe("pro");
      expect(rows[0].monthlyVfLimit).toBe(5000);
      expect(rows[0].ttsRpm).toBe(30);
    });

    it("should allow downgrading plan with reduced limits", async () => {
      await createTestUser(ctx.db, { uid: "e-down", email: "edown@test.com" });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-down",
        plan: "enterprise",
        monthlyVfLimit: 50000,
        ttsRpm: 120,
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      await ctx.db
        .update(schema.accountEntitlements)
        .set({ plan: "free", monthlyVfLimit: 0, ttsRpm: 15 })
        .where(eq(schema.accountEntitlements.uid, "e-down"));

      const rows = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-down"));
      expect(rows[0].plan).toBe("free");
      expect(rows[0].monthlyVfLimit).toBe(0);
      expect(rows[0].ttsRpm).toBe(15);
    });

    it("should support payloadJson feature flags", async () => {
      await createTestUser(ctx.db, {
        uid: "e-flags",
        email: "eflags@test.com",
      });
      await ctx.db.insert(schema.accountEntitlements).values({
        uid: "e-flags",
        payloadJson: JSON.stringify({
          features: ["tts", "cloning", "watermark"],
          maxProjects: 10,
        }),
        updatedAt: "2026-06-14T00:00:00.000Z",
      });

      const rows = await ctx.db
        .select()
        .from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid, "e-flags"));
      const payload = JSON.parse(rows[0].payloadJson);
      expect(payload.features).toContain("tts");
      expect(payload.features).toContain("cloning");
      expect(payload.maxProjects).toBe(10);
    });
  });
});
