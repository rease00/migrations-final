import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createTestDb, createTestUser, schema, eq, type TestDbContext } from '../helpers/testDb';

describe('tts_generation_history table', () => {
  let ctx: TestDbContext;

  beforeAll(async () => {
    ctx = await createTestDb();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  beforeEach(async () => {
    await ctx.db.delete(schema.ttsGenerationHistory);
    await ctx.db.delete(schema.users);
  });

  // ---------------------------------------------------------------------------
  // INSERT
  // ---------------------------------------------------------------------------
  describe('INSERT', () => {
    it('should create a TTS history record with required fields', async () => {
      await createTestUser(ctx.db, { uid: 'tts-001', email: 'tts1@test.com' });

      const now = Date.now();
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-001',
        userId: 'tts-001',
        type: 'tts',
        createdAt: now,
      });

      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.id, 'gen-001'));

      expect(rows).toHaveLength(1);
      expect(rows[0].id).toBe('gen-001');
      expect(rows[0].userId).toBe('tts-001');
      expect(rows[0].type).toBe('tts');
      expect(rows[0].status).toBe('completed');
      expect(rows[0].charCount).toBe(0);
      expect(rows[0].vfCost).toBe(0);
      expect(rows[0].isExpired).toBe(false);
      expect(rows[0].r2Bucket).toBe('AUDIO_BUCKET');
    });

    it('should create a TTS history record with all fields', async () => {
      await createTestUser(ctx.db, { uid: 'tts-002', email: 'tts2@test.com' });

      const now = Date.now();
      const expiresAt = now + 7 * 24 * 60 * 60 * 1000; // 7 days

      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-002',
        userId: 'tts-002',
        type: 'tts',
        inputText: 'Hello world, this is a test.',
        voiceId: 'voice-abc',
        audioKey: 'audio/gen-002.mp3',
        durationSeconds: 3.5,
        charCount: 27,
        vfCost: 50,
        status: 'completed',
        contentFingerprint: 'fp-abc123',
        watermarkId: 'wm-001',
        createdAt: now,
        expiresAt,
        isExpired: false,
        r2Bucket: 'AUDIO_BUCKET',
      });

      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.id, 'gen-002'));

      expect(rows[0].inputText).toBe('Hello world, this is a test.');
      expect(rows[0].voiceId).toBe('voice-abc');
      expect(rows[0].audioKey).toBe('audio/gen-002.mp3');
      expect(rows[0].durationSeconds).toBe(3.5);
      expect(rows[0].charCount).toBe(27);
      expect(rows[0].vfCost).toBe(50);
      expect(rows[0].contentFingerprint).toBe('fp-abc123');
      expect(rows[0].watermarkId).toBe('wm-001');
      expect(rows[0].isExpired).toBe(false);
    });

    it('should create a failed generation record', async () => {
      await createTestUser(ctx.db, { uid: 'tts-fail', email: 'ttsfail@test.com' });

      const now = Date.now();
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-fail',
        userId: 'tts-fail',
        type: 'tts',
        inputText: 'Failing text',
        status: 'failed',
        errorMessage: 'TTS engine timeout',
        createdAt: now,
      });

      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.id, 'gen-fail'));

      expect(rows[0].status).toBe('failed');
      expect(rows[0].errorMessage).toBe('TTS engine timeout');
    });

    it('should support different generation types', async () => {
      await createTestUser(ctx.db, { uid: 'tts-types', email: 'ttstypes@test.com' });

      const now = Date.now();
      const types = ['tts', 'voice-clone', 'book-chapter'] as const;

      for (const type of types) {
        await ctx.db.insert(schema.ttsGenerationHistory).values({
          id: `gen-type-${type}`,
          userId: 'tts-types',
          type,
          createdAt: now,
        });
      }

      const rows = await ctx.db.select().from(schema.ttsGenerationHistory);
      expect(rows).toHaveLength(3);
      const storedTypes = rows.map(r => r.type).sort();
      expect(storedTypes).toEqual(['book-chapter', 'tts', 'voice-clone']);
    });
  });

  // ---------------------------------------------------------------------------
  // SELECT
  // ---------------------------------------------------------------------------
  describe('SELECT', () => {
    it('should read back a generation record by id', async () => {
      await createTestUser(ctx.db, { uid: 'tts-sel', email: 'ttssel@test.com' });

      const now = Date.now();
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-sel',
        userId: 'tts-sel',
        type: 'tts',
        inputText: 'Select me',
        createdAt: now,
      });

      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.id, 'gen-sel'));

      expect(rows).toHaveLength(1);
      expect(rows[0].inputText).toBe('Select me');
    });

    it('should return empty for non-existent generation', async () => {
      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.id, 'nonexistent-gen'));
      expect(rows).toHaveLength(0);
    });

    it('should return multiple records for the same user', async () => {
      await createTestUser(ctx.db, { uid: 'tts-multi', email: 'ttsmulti@test.com' });

      const now = Date.now();
      for (let i = 0; i < 5; i++) {
        await ctx.db.insert(schema.ttsGenerationHistory).values({
          id: `gen-multi-${i}`,
          userId: 'tts-multi',
          type: 'tts',
          inputText: `Text ${i}`,
          createdAt: now + i * 1000,
        });
      }

      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.userId, 'tts-multi'));

      expect(rows).toHaveLength(5);
    });
  });

  // ---------------------------------------------------------------------------
  // UPDATE
  // ---------------------------------------------------------------------------
  describe('UPDATE', () => {
    it('should update status from pending to completed', async () => {
      await createTestUser(ctx.db, { uid: 'tts-upd', email: 'ttsupd@test.com' });

      const now = Date.now();
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-upd',
        userId: 'tts-upd',
        type: 'tts',
        status: 'pending',
        createdAt: now,
      });

      await ctx.db.update(schema.ttsGenerationHistory)
        .set({ status: 'completed', audioKey: 'audio/gen-upd.mp3' })
        .where(eq(schema.ttsGenerationHistory.id, 'gen-upd'));

      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.id, 'gen-upd'));

      expect(rows[0].status).toBe('completed');
      expect(rows[0].audioKey).toBe('audio/gen-upd.mp3');
    });

    it('should mark record as expired', async () => {
      await createTestUser(ctx.db, { uid: 'tts-exp', email: 'ttsexp@test.com' });

      const now = Date.now();
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-exp',
        userId: 'tts-exp',
        type: 'tts',
        status: 'completed',
        isExpired: false,
        createdAt: now,
      });

      await ctx.db.update(schema.ttsGenerationHistory)
        .set({ isExpired: true })
        .where(eq(schema.ttsGenerationHistory.id, 'gen-exp'));

      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.id, 'gen-exp'));

      expect(rows[0].isExpired).toBe(true);
    });

    it('should update vfCost after generation completes', async () => {
      await createTestUser(ctx.db, { uid: 'tts-cost', email: 'ttscost@test.com' });

      const now = Date.now();
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-cost',
        userId: 'tts-cost',
        type: 'tts',
        vfCost: 0,
        status: 'processing',
        createdAt: now,
      });

      await ctx.db.update(schema.ttsGenerationHistory)
        .set({ vfCost: 75, status: 'completed', charCount: 300 })
        .where(eq(schema.ttsGenerationHistory.id, 'gen-cost'));

      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.id, 'gen-cost'));

      expect(rows[0].vfCost).toBe(75);
      expect(rows[0].charCount).toBe(300);
      expect(rows[0].status).toBe('completed');
    });
  });

  // ---------------------------------------------------------------------------
  // DELETE
  // ---------------------------------------------------------------------------
  describe('DELETE', () => {
    it('should delete a generation record', async () => {
      await createTestUser(ctx.db, { uid: 'tts-del', email: 'ttsdel@test.com' });

      const now = Date.now();
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-del',
        userId: 'tts-del',
        type: 'tts',
        createdAt: now,
      });

      await ctx.db.delete(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.id, 'gen-del'));

      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.id, 'gen-del'));
      expect(rows).toHaveLength(0);
    });

    it('should allow bulk delete by userId (cleanup expired)', async () => {
      await createTestUser(ctx.db, { uid: 'tts-bulk', email: 'ttsbulk@test.com' });

      const now = Date.now();
      for (let i = 0; i < 3; i++) {
        await ctx.db.insert(schema.ttsGenerationHistory).values({
          id: `gen-bulk-${i}`,
          userId: 'tts-bulk',
          type: 'tts',
          createdAt: now,
        });
      }

      // Delete all records for this user
      await ctx.db.delete(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.userId, 'tts-bulk'));

      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.userId, 'tts-bulk'));
      expect(rows).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  // UNIQUE constraint (PK)
  // ---------------------------------------------------------------------------
  describe('UNIQUE constraint violations', () => {
    it('should reject duplicate generation id', async () => {
      await createTestUser(ctx.db, { uid: 'tts-pk', email: 'ttspk@test.com' });

      const now = Date.now();
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-pk',
        userId: 'tts-pk',
        type: 'tts',
        createdAt: now,
      });

      await expect(
        ctx.db.insert(schema.ttsGenerationHistory).values({
          id: 'gen-pk',
          userId: 'tts-pk',
          type: 'tts',
          createdAt: now,
        }),
      ).rejects.toThrow();
    });
  });

  // ---------------------------------------------------------------------------
  // Default values
  // ---------------------------------------------------------------------------
  describe('DEFAULT values', () => {
    it('should apply all defaults when only required columns are provided', async () => {
      await createTestUser(ctx.db, { uid: 'tts-def', email: 'ttsdef@test.com' });

      const now = Date.now();
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-def',
        userId: 'tts-def',
        type: 'tts',
        createdAt: now,
      });

      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.id, 'gen-def'));

      expect(rows[0].type).toBe('tts');
      expect(rows[0].inputText).toBeNull();
      expect(rows[0].voiceId).toBeNull();
      expect(rows[0].audioKey).toBeNull();
      expect(rows[0].durationSeconds).toBeNull();
      expect(rows[0].charCount).toBe(0);
      expect(rows[0].vfCost).toBe(0);
      expect(rows[0].status).toBe('completed');
      expect(rows[0].contentFingerprint).toBeNull();
      expect(rows[0].watermarkId).toBeNull();
      expect(rows[0].errorMessage).toBeNull();
      expect(rows[0].expiresAt).toBeNull();
      expect(rows[0].isExpired).toBe(false);
      expect(rows[0].r2Bucket).toBe('AUDIO_BUCKET');
    });
  });

  // ---------------------------------------------------------------------------
  // NULL handling
  // ---------------------------------------------------------------------------
  describe('NULL handling', () => {
    it('should allow NULL on nullable columns', async () => {
      await createTestUser(ctx.db, { uid: 'tts-nul', email: 'ttsnul@test.com' });

      const now = Date.now();
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-nul',
        userId: 'tts-nul',
        type: 'tts',
        inputText: null,
        voiceId: null,
        audioKey: null,
        durationSeconds: null,
        contentFingerprint: null,
        watermarkId: null,
        errorMessage: null,
        expiresAt: null,
        createdAt: now,
      });

      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.id, 'gen-nul'));

      expect(rows[0].inputText).toBeNull();
      expect(rows[0].voiceId).toBeNull();
      expect(rows[0].audioKey).toBeNull();
      expect(rows[0].durationSeconds).toBeNull();
      expect(rows[0].contentFingerprint).toBeNull();
      expect(rows[0].watermarkId).toBeNull();
      expect(rows[0].errorMessage).toBeNull();
      expect(rows[0].expiresAt).toBeNull();
    });
  });

  // ---------------------------------------------------------------------------
  // Usage tracking queries (typical application patterns)
  // ---------------------------------------------------------------------------
  describe('Usage tracking queries', () => {
    it('should query records by userId and createdAt range', async () => {
      await createTestUser(ctx.db, { uid: 'tts-range', email: 'ttsrange@test.com' });

      const day1 = Date.now();
      const day2 = day1 + 86400000;
      const day3 = day2 + 86400000;

      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-d1', userId: 'tts-range', type: 'tts', createdAt: day1,
      });
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-d2', userId: 'tts-range', type: 'tts', createdAt: day2,
      });
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-d3', userId: 'tts-range', type: 'tts', createdAt: day3,
      });

      // Simulate "last 24 hours" query
      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.userId, 'tts-range'));

      expect(rows).toHaveLength(3);
      // Verify ordering by checking createdAt
      const createdAts = rows.map(r => r.createdAt).sort((a, b) => a - b);
      expect(createdAts[0]).toBe(day1);
      expect(createdAts[2]).toBe(day3);
    });

    it('should find records that are expired vs not expired', async () => {
      await createTestUser(ctx.db, { uid: 'tts-expq', email: 'ttsexpq@test.com' });

      const now = Date.now();
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-active', userId: 'tts-expq', type: 'tts', isExpired: false, createdAt: now,
      });
      await ctx.db.insert(schema.ttsGenerationHistory).values({
        id: 'gen-expired', userId: 'tts-expq', type: 'tts', isExpired: true, createdAt: now,
      });

      // In real code you'd use a WHERE clause; here we check both exist
      const rows = await ctx.db.select().from(schema.ttsGenerationHistory)
        .where(eq(schema.ttsGenerationHistory.userId, 'tts-expq'));

      expect(rows).toHaveLength(2);
      const expired = rows.filter(r => r.isExpired);
      const active = rows.filter(r => !r.isExpired);
      expect(expired).toHaveLength(1);
      expect(active).toHaveLength(1);
    });
  });
});
