/**
 * Credit Consumption Tests — VF deduction & wallet balance
 *
 * Tests the core VF credit consumption logic in vf-service.ts.
 * Covers deduction from plan allowance, paid balance, engine rate
 * calculation, insufficient balance, and monthly period rollover.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Client } from '@libsql/client/web';

// ── Mock libsql client ──────────────────────────────────────────────
const mockExecute = vi.fn();
const mockTransaction = vi.fn();

const createMockDb = (): Client => {
  mockExecute.mockReset();
  mockTransaction.mockReset();
  return {
    execute: mockExecute,
    transaction: mockTransaction,
    // Minimal Client interface — only what vf-service uses
  } as unknown as Client;
};

// Helper to build a mock entitlements JSON payload
const buildEntitlementsPayload = (overrides: Record<string, unknown> = {}) => ({
  uid: 'test-user',
  plan: 'pro',
  status: 'active',
  monthlyVfLimit: 500_000,
  monthlyVfUsed: 0,
  paidVfBalance: 100_000,
  vffBalance: 0,
  periodKey: '2026-07',
  ttsRpm: 10,
  maxCharsPerGeneration: 20000,
  ...overrides,
});

describe('credit consumption — deductVfFromBalance', () => {
  let db: Client;

  beforeEach(() => {
    db = createMockDb();
  });

  it('deducts from monthly plan allowance when sufficient', async () => {
    const payload = buildEntitlementsPayload({ monthlyVfUsed: 0 });
    mockExecute.mockResolvedValue({
      rows: [{ payload_json: JSON.stringify(payload) }],
    });

    const { deductVfFromBalance } = await import('../src/server/services/vf-service');
    const result = await deductVfFromBalance(db as any, 'test-user', 1000, 'VECTOR');

    expect(result.success).toBe(true);
    expect(result.vfCost).toBe(1000); // VECTOR = 1x
    expect(result.source).toBe('plan');
    // monthlyVfUsed should be 1000, remaining = 500000 - 1000 + 100000 = 599000
    expect(result.remainingVf).toBe(599000);
  });

  it('applies engine rate multiplier (PRIME = 1.5x)', async () => {
    const payload = buildEntitlementsPayload({ monthlyVfUsed: 0 });
    mockExecute.mockResolvedValue({
      rows: [{ payload_json: JSON.stringify(payload) }],
    });

    const { deductVfFromBalance } = await import('../src/server/services/vf-service');
    const result = await deductVfFromBalance(db as any, 'test-user', 1000, 'PRIME');

    expect(result.success).toBe(true);
    expect(result.vfCost).toBe(1500); // 1000 * 1.5
  });

  it('applies NOVA engine rate (2x)', async () => {
    const payload = buildEntitlementsPayload({ monthlyVfUsed: 0 });
    mockExecute.mockResolvedValue({
      rows: [{ payload_json: JSON.stringify(payload) }],
    });

    const { deductVfFromBalance } = await import('../src/server/services/vf-service');
    const result = await deductVfFromBalance(db as any, 'test-user', 1000, 'NOVA');

    expect(result.success).toBe(true);
    expect(result.vfCost).toBe(2000); // 1000 * 2
  });

  it('overflows into paid balance when plan allowance exhausted', async () => {
    // monthlyVfUsed = 499000, only 1000 left in plan. Cost = 1500 (PRIME)
    // → 1000 from plan + 500 from paid
    const payload = buildEntitlementsPayload({
      monthlyVfUsed: 499_000,
      paidVfBalance: 100_000,
    });
    mockExecute.mockResolvedValue({
      rows: [{ payload_json: JSON.stringify(payload) }],
    });

    const { deductVfFromBalance } = await import('../src/server/services/vf-service');
    const result = await deductVfFromBalance(db as any, 'test-user', 1000, 'PRIME');

    expect(result.success).toBe(true);
    // vfCost = 1500, plan covers 1000, paid covers 500
    expect(result.vfCost).toBe(1500);
    expect(result.source).toBe('split');
    // remaining = (500000 - 500000) + (100000 - 500) = 99500
    expect(result.remainingVf).toBe(99500);
  });

  it('deducts fully from paid balance when plan completely exhausted', async () => {
    const payload = buildEntitlementsPayload({
      monthlyVfUsed: 500_000, // plan fully exhausted
      paidVfBalance: 50_000,
    });
    mockExecute.mockResolvedValue({
      rows: [{ payload_json: JSON.stringify(payload) }],
    });

    const { deductVfFromBalance } = await import('../src/server/services/vf-service');
    const result = await deductVfFromBalance(db as any, 'test-user', 1000, 'VECTOR');

    expect(result.success).toBe(true);
    expect(result.vfCost).toBe(1000);
    expect(result.source).toBe('paid');
    // remaining = (500000 - 500000) + (50000 - 1000) = 49000
    expect(result.remainingVf).toBe(49000);
  });

  it('returns success: false when insufficient balance', async () => {
    const payload = buildEntitlementsPayload({
      monthlyVfUsed: 500_000,
      paidVfBalance: 100, // only 100 left, cost is 1000
    });
    mockExecute.mockResolvedValue({
      rows: [{ payload_json: JSON.stringify(payload) }],
    });

    const { deductVfFromBalance } = await import('../src/server/services/vf-service');
    const result = await deductVfFromBalance(db as any, 'test-user', 1000, 'VECTOR');

    expect(result.success).toBe(false);
    expect(result.vfCost).toBe(1000);
  });

  it('resets monthlyVfUsed when month changes', async () => {
    // Current periodKey is '2026-06' (old month)
    const payload = buildEntitlementsPayload({
      monthlyVfUsed: 400_000,
      periodKey: '2026-06',
      paidVfBalance: 50_000,
    });
    mockExecute.mockResolvedValue({
      rows: [{ payload_json: JSON.stringify(payload) }],
    });

    const { deductVfFromBalance } = await import('../src/server/services/vf-service');
    const result = await deductVfFromBalance(db as any, 'test-user', 1000, 'VECTOR');

    // Should reset monthlyVfUsed to 0 then deduct → 1000 used
    expect(result.success).toBe(true);
    // remaining = (500000 - 1000) + 50000 = 549000
    expect(result.remainingVf).toBe(549000);
  });

  it('handles zero charCount without errors', async () => {
    const payload = buildEntitlementsPayload({ monthlyVfUsed: 0 });
    mockExecute.mockResolvedValue({
      rows: [{ payload_json: JSON.stringify(payload) }],
    });

    const { deductVfFromBalance } = await import('../src/server/services/vf-service');
    const result = await deductVfFromBalance(db as any, 'test-user', 0, 'VECTOR');

    // Zero chars should cost 0 VF
    expect(result.success).toBe(true);
    expect(result.vfCost).toBe(0);
  });

  it('deducts rounded-up VF for partial characters', async () => {
    const payload = buildEntitlementsPayload({ monthlyVfUsed: 0 });
    mockExecute.mockResolvedValue({
      rows: [{ payload_json: JSON.stringify(payload) }],
    });

    const { deductVfFromBalance } = await import('../src/server/services/vf-service');
    // 1 char with PRIME = 1.5 → Math.ceil(1 * 1.5) = 2
    const result = await deductVfFromBalance(db as any, 'test-user', 1, 'PRIME');

    expect(result.success).toBe(true);
    expect(result.vfCost).toBe(2);
  });

  it('uses BEGIN IMMEDIATE transaction for atomicity', async () => {
    const payload = buildEntitlementsPayload({ monthlyVfUsed: 0 });
    mockExecute.mockResolvedValue({
      rows: [{ payload_json: JSON.stringify(payload) }],
    });

    const { deductVfFromBalance } = await import('../src/server/services/vf-service');
    await deductVfFromBalance(db as any, 'test-user', 100, 'VECTOR');

    // Check that transaction was started with BEGIN IMMEDIATE
    const calls = mockExecute.mock.calls;
    const hasBeginImmediate = calls.some((call: any) =>
      String(call[0]).toUpperCase().includes('BEGIN IMMEDIATE')
    );
    expect(hasBeginImmediate).toBe(true);
  });

  it('uses COMMIT after successful deduction', async () => {
    const payload = buildEntitlementsPayload({ monthlyVfUsed: 0 });
    mockExecute.mockResolvedValue({
      rows: [{ payload_json: JSON.stringify(payload) }],
    });

    const { deductVfFromBalance } = await import('../src/server/services/vf-service');
    await deductVfFromBalance(db as any, 'test-user', 100, 'VECTOR');

    const calls = mockExecute.mock.calls;
    const hasCommit = calls.some((call: any) =>
      String(call[0]).toUpperCase().trim() === 'COMMIT'
    );
    expect(hasCommit).toBe(true);
  });

  it('rolls back transaction on error', async () => {
    mockExecute.mockRejectedValue(new Error('DB error'));

    const { deductVfFromBalance } = await import('../src/server/services/vf-service');
    await expect(
      deductVfFromBalance(db as any, 'test-user', 100, 'VECTOR')
    ).rejects.toThrow();

    const calls = mockExecute.mock.calls;
    const hasRollback = calls.some((call: any) =>
      String(call[0]).toUpperCase().trim() === 'ROLLBACK'
    );
    expect(hasRollback).toBe(true);
  });
});
