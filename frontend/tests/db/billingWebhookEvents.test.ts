import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createTestDb, schema, eq, type TestDbContext } from '../helpers/testDb';

describe('billing_webhook_events table', () => {
  let ctx: TestDbContext;

  beforeAll(async () => {
    ctx = await createTestDb();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  beforeEach(async () => {
    await ctx.db.delete(schema.billingWebhookEvents);
  });

  // ---------------------------------------------------------------------------
  // INSERT
  // ---------------------------------------------------------------------------
  describe('INSERT', () => {
    it('should create a webhook event with required fields', async () => {
      const now = Date.now();
      await ctx.db.insert(schema.billingWebhookEvents).values({
        id: 'evt-001',
        type: 'invoice.paid',
        status: 'received',
        createdAt: now,
      });

      const rows = await ctx.db.select().from(schema.billingWebhookEvents)
        .where(eq(schema.billingWebhookEvents.id, 'evt-001'));

      expect(rows).toHaveLength(1);
      expect(rows[0].id).toBe('evt-001');
      expect(rows[0].type).toBe('invoice.paid');
      expect(rows[0].status).toBe('received');
      expect(rows[0].payloadJson).toBe('{}');
    });

    it('should create a webhook event with all fields', async () => {
      const now = Date.now();
      await ctx.db.insert(schema.billingWebhookEvents).values({
        id: 'evt-002',
        stripeEventId: 'stri_abc123',
        type: 'checkout.session.completed',
        status: 'processed',
        payloadJson: '{"object":{"id":"stri_abc123"}}',
        processedAt: now + 1000,
        createdAt: now,
      });

      const rows = await ctx.db.select().from(schema.billingWebhookEvents)
        .where(eq(schema.billingWebhookEvents.id, 'evt-002'));

      expect(rows[0].stripeEventId).toBe('stri_abc123');
      expect(rows[0].type).toBe('checkout.session.completed');
      expect(rows[0].status).toBe('processed');
      expect(rows[0].processedAt).toBe(now + 1000);
      expect(rows[0].payloadJson).toBe('{"object":{"id":"stri_abc123"}}');
    });

    it('should allow NULL stripeEventId', async () => {
      const now = Date.now();
      await ctx.db.insert(schema.billingWebhookEvents).values({
        id: 'evt-003',
        type: 'test.event',
        status: 'received',
        createdAt: now,
      });

      const rows = await ctx.db.select().from(schema.billingWebhookEvents)
        .where(eq(schema.billingWebhookEvents.id, 'evt-003'));
      expect(rows[0].stripeEventId).toBeNull();
    });

    it('should allow NULL processedAt', async () => {
      const now = Date.now();
      await ctx.db.insert(schema.billingWebhookEvents).values({
        id: 'evt-004',
        type: 'pending.event',
        status: 'received',
        processedAt: null,
        createdAt: now,
      });

      const rows = await ctx.db.select().from(schema.billingWebhookEvents)
        .where(eq(schema.billingWebhookEvents.id, 'evt-004'));
      expect(rows[0].processedAt).toBeNull();
    });
  });

  // ---------------------------------------------------------------------------
  // SELECT
  // ---------------------------------------------------------------------------
  describe('SELECT', () => {
    it('should read back a webhook event by id', async () => {
      const now = Date.now();
      await ctx.db.insert(schema.billingWebhookEvents).values({
        id: 'evt-sel',
        type: 'invoice.payment_failed',
        status: 'failed',
        createdAt: now,
      });

      const rows = await ctx.db.select().from(schema.billingWebhookEvents)
        .where(eq(schema.billingWebhookEvents.id, 'evt-sel'));

      expect(rows).toHaveLength(1);
      expect(rows[0].status).toBe('failed');
    });

    it('should return empty for non-existent event', async () => {
      const rows = await ctx.db.select().from(schema.billingWebhookEvents)
        .where(eq(schema.billingWebhookEvents.id, 'nonexistent'));
      expect(rows).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  // UPDATE
  // ---------------------------------------------------------------------------
  describe('UPDATE', () => {
    it('should update status and processedAt', async () => {
      const now = Date.now();
      await ctx.db.insert(schema.billingWebhookEvents).values({
        id: 'evt-upd',
        type: 'invoice.paid',
        status: 'received',
        createdAt: now,
      });

      await ctx.db.update(schema.billingWebhookEvents)
        .set({ status: 'processed', processedAt: now + 5000 })
        .where(eq(schema.billingWebhookEvents.id, 'evt-upd'));

      const rows = await ctx.db.select().from(schema.billingWebhookEvents)
        .where(eq(schema.billingWebhookEvents.id, 'evt-upd'));

      expect(rows[0].status).toBe('processed');
      expect(rows[0].processedAt).toBe(now + 5000);
    });

    it('should update payloadJson', async () => {
      const now = Date.now();
      await ctx.db.insert(schema.billingWebhookEvents).values({
        id: 'evt-upj',
        type: 'test',
        status: 'received',
        createdAt: now,
      });

      const newPayload = JSON.stringify({ updated: true, retries: 3 });
      await ctx.db.update(schema.billingWebhookEvents)
        .set({ payloadJson: newPayload })
        .where(eq(schema.billingWebhookEvents.id, 'evt-upj'));

      const rows = await ctx.db.select().from(schema.billingWebhookEvents)
        .where(eq(schema.billingWebhookEvents.id, 'evt-upj'));
      expect(rows[0].payloadJson).toBe(newPayload);
    });
  });

  // ---------------------------------------------------------------------------
  // DELETE
  // ---------------------------------------------------------------------------
  describe('DELETE', () => {
    it('should delete a webhook event', async () => {
      const now = Date.now();
      await ctx.db.insert(schema.billingWebhookEvents).values({
        id: 'evt-del',
        type: 'test',
        status: 'received',
        createdAt: now,
      });

      await ctx.db.delete(schema.billingWebhookEvents)
        .where(eq(schema.billingWebhookEvents.id, 'evt-del'));

      const rows = await ctx.db.select().from(schema.billingWebhookEvents)
        .where(eq(schema.billingWebhookEvents.id, 'evt-del'));
      expect(rows).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  // UNIQUE constraint (PK deduplication)
  // ---------------------------------------------------------------------------
  describe('UNIQUE constraint violations (webhook deduplication)', () => {
    it('should reject duplicate event id (deduplication guard)', async () => {
      const now = Date.now();
      await ctx.db.insert(schema.billingWebhookEvents).values({
        id: 'evt-dedup',
        type: 'invoice.paid',
        status: 'received',
        createdAt: now,
      });

      // Same id = duplicate — must be rejected
      await expect(
        ctx.db.insert(schema.billingWebhookEvents).values({
          id: 'evt-dedup',
          type: 'invoice.paid',
          status: 'received',
          createdAt: now,
        }),
      ).rejects.toThrow();
    });

    it('should allow different ids with same stripeEventId', async () => {
      const now = Date.now();
      await ctx.db.insert(schema.billingWebhookEvents).values({
        id: 'evt-1',
        stripeEventId: 'stri_same',
        type: 'invoice.paid',
        status: 'received',
        createdAt: now,
      });

      // Different primary key — allowed even if stripeEventId matches
      await expect(
        ctx.db.insert(schema.billingWebhookEvents).values({
          id: 'evt-2',
          stripeEventId: 'stri_same',
          type: 'invoice.paid',
          status: 'received',
          createdAt: now,
        }),
      ).resolves.toBeDefined();
    });
  });

  // ---------------------------------------------------------------------------
  // DEFAULT values
  // ---------------------------------------------------------------------------
  describe('DEFAULT values', () => {
    it('should default status to "received" and payloadJson to "{}"', async () => {
      const now = Date.now();
      await ctx.db.insert(schema.billingWebhookEvents).values({
        id: 'evt-def',
        type: 'test',
        createdAt: now,
      });

      const rows = await ctx.db.select().from(schema.billingWebhookEvents)
        .where(eq(schema.billingWebhookEvents.id, 'evt-def'));
      expect(rows[0].status).toBe('received');
      expect(rows[0].payloadJson).toBe('{}');
    });
  });

  // ---------------------------------------------------------------------------
  // NULL handling
  // ---------------------------------------------------------------------------
  describe('NULL handling', () => {
    it('should accept NULL for optional columns', async () => {
      const now = Date.now();
      await ctx.db.insert(schema.billingWebhookEvents).values({
        id: 'evt-null',
        stripeEventId: null,
        type: 'test',
        status: 'received',
        payloadJson: '{}',
        processedAt: null,
        createdAt: now,
      });

      const rows = await ctx.db.select().from(schema.billingWebhookEvents)
        .where(eq(schema.billingWebhookEvents.id, 'evt-null'));
      expect(rows[0].stripeEventId).toBeNull();
      expect(rows[0].processedAt).toBeNull();
    });
  });
});
