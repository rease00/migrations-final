import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Builder mock for Drizzle client
const mockDb = {
  select: vi.fn().mockReturnThis(),
  from: vi.fn().mockReturnThis(),
  where: vi.fn().mockReturnThis(),
  orderBy: vi.fn().mockReturnThis(),
  limit: vi.fn().mockReturnThis(),
  get: vi.fn().mockImplementation(() => Promise.resolve(null)),
  all: vi.fn().mockImplementation(() => Promise.resolve([])),
  insert: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(),
  set: vi.fn().mockReturnThis(),
  run: vi.fn().mockImplementation(() => Promise.resolve({ success: true })),
  onConflictDoUpdate: vi.fn().mockReturnThis(),
  onConflictDoNothing: vi.fn().mockReturnThis(),
  transaction: vi.fn(),
  // Make it thenable for await
  then: (onFullfilled: any) => Promise.resolve(mockDb).then(onFullfilled),
};

vi.mock('../src/server/db/drizzleClient', () => ({
  db: mockDb,
  getDrizzleDb: () => mockDb,
}));

vi.mock('../src/server/auth/better-auth', () => ({
  getBetterAuth: vi.fn(),
  auth: {
    api: {
      getSession: vi.fn().mockImplementation(async ({ headers }) => {
        const authHeader = typeof headers.get === 'function' ? headers.get('authorization') : headers?.authorization;
        if (authHeader === 'Bearer valid-token') {
          return {
            user: {
              id: 'test-user-id',
              email: 'test@example.com',
              name: 'Test User',
              role: 'user',
            },
            session: {
              id: 'test-session-id',
            },
          };
        }
        return null;
      }),
    },
  },
}));

vi.mock('../src/server/middleware/entitlements', () => ({
  getCachedEntitlements: vi.fn().mockResolvedValue({
    isAdmin: false,
    role: 'user',
    monthlyTextLimit: 100000,
  }),
  buildEntitlements: vi.fn(),
}));

describe('/api/v2/billing route handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.transaction.mockImplementation(async (cb) => cb(mockDb));
    // Default rate limit and other internal checks to success
    mockDb.get.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.resetModules();
  });

  it('POST /api/v2/billing/coupons/redeem prevents exceeding max_uses', async () => {
    // 1. Rate limit check (consumed by apiHandler)
    mockDb.get.mockResolvedValueOnce(null);
    
    // 2. Coupon lookup
    mockDb.get.mockResolvedValueOnce({
      payloadJson: JSON.stringify({
        code: 'MAXED_OUT',
        creditVf: 1000,
        active: true,
        maxUses: 1,
        usageCount: 1,
      }),
    });

    const { action } = await import('../app/routes/api.v2.billing');
    const response = await action({
      request: new Request('http://localhost/api/v2/billing/coupons/redeem', {
        method: 'POST',
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          code: 'MAXED_OUT',
        }),
      }),
      params: {},
    });

    const body = await response.json();
    expect(response.status).toBe(400);
    expect(body.error).toContain('usage limit reached');
  });

  it('POST /api/v2/billing/coupons/redeem succeeds when under max_uses', async () => {
    // 1. Rate limit check (consumed by apiHandler)
    mockDb.get.mockResolvedValueOnce(null);

    // 2. Coupon lookup
    mockDb.get.mockResolvedValueOnce({
      payloadJson: JSON.stringify({
        code: 'GOOD_COUPON',
        creditVf: 1000,
        active: true,
        maxUses: 10,
        usageCount: 5,
      }),
    });

    // 3. Redemption check (not redeemed yet)
    mockDb.get.mockResolvedValueOnce(null);

    // 4. Current entitlements lookup
    mockDb.get.mockResolvedValueOnce({
      payloadJson: JSON.stringify({
        paidVfBalance: 0,
      }),
    });

    // 5. Final entitlements lookup
    mockDb.get.mockResolvedValueOnce({
      payloadJson: JSON.stringify({
        paidVfBalance: 1000,
      }),
    });

    const { action } = await import('../app/routes/api.v2.billing');
    const response = await action({
      request: new Request('http://localhost/api/v2/billing/coupons/redeem', {
        method: 'POST',
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          code: 'GOOD_COUPON',
        }),
      }),
      params: {},
    });

    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.creditedVf).toBe(1000);
    
    // Verify usage count was updated
    expect(mockDb.update).toHaveBeenCalled();
    const updateCall = vi.mocked(mockDb.set).mock.calls[0]![0] as any;
    const updatedPayload = JSON.parse(updateCall.payloadJson);
    expect(updatedPayload.usageCount).toBe(6);
  });
});
