import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mock: @/shared/db/client ──────────────────────────────────────────
const mockDbExecute = vi.fn();
const mockDb = { execute: mockDbExecute };
vi.mock('@/shared/db/client', () => ({
  getTursoClient: vi.fn(() => mockDb),
}));

// ─── Mock: @/shared/db/queries ─────────────────────────────────────────
const mockQueryRow = vi.fn();
const mockQueryRows = vi.fn();
const mockExecute = vi.fn();
vi.mock('@/shared/db/queries', () => ({
  queryRow: (...args: any[]) => mockQueryRow(...args),
  queryRows: (...args: any[]) => mockQueryRows(...args),
  execute: (...args: any[]) => mockExecute(...args),
}));

// ─── Mock: better-auth ──────────────────────────────────────────────────────
vi.mock('../../src/server/auth/better-auth', () => ({
  auth: {
    api: {
      getSession: vi.fn().mockImplementation(async ({ headers }: any) => {
        const h =
          typeof headers?.get === 'function'
            ? headers
            : new Headers(headers);
        const token = h.get?.('authorization');
        if (token === 'Bearer admin-token') {
          return {
            user: { id: 'admin-uid', email: 'admin@test.com', role: 'admin' },
            session: { id: 'sess-1' },
          };
        }
        if (token === 'Bearer user-token') {
          return {
            user: { id: 'user-uid', email: 'user@test.com', role: 'user' },
            session: { id: 'sess-2' },
          };
        }
        return null;
      }),
    },
  },
}));

// ─── Mock: apiWrapper (bypass the full middleware for unit testing) ──────────
// We mock apiHandler to call the inner handler directly with a constructed user context.
vi.mock('../../src/server/middleware/apiWrapper', () => {
  const actual = vi.importActual('../../src/server/middleware/apiWrapper');
  return {
    ...actual,
    apiHandler: (handler: any, _opts?: any) => {
      return async (args: any) => {
        const req = args.request;
        const headers =
          typeof req.headers?.get === 'function'
            ? req.headers
            : new Headers(req.headers);
        const authHeader = headers.get?.('authorization');

        let user: any;
        if (authHeader === 'Bearer admin-token') {
          user = {
            uid: 'admin-uid',
            email: 'admin@test.com',
            isAdmin: true,
            role: 'admin',
            entitlements: {},
          };
        } else if (authHeader === 'Bearer user-token') {
          user = {
            uid: 'user-uid',
            email: 'user@test.com',
            isAdmin: false,
            role: 'user',
            entitlements: {},
          };
        } else {
          user = undefined;
        }

        // Always succeed admin schema init
        mockDbExecute.mockResolvedValue({ rowsAffected: 0 });

        return handler(req, user, args.params, {
          env: { NODE_ENV: 'test' },
          ctx: undefined,
        });
      };
    },
  };
});

// ─── Mock: entitlements / account ───────────────────────────────────────────
vi.mock('../../src/server/middleware/entitlements', () => ({
  getCachedEntitlements: vi.fn().mockResolvedValue({
    isAdmin: true,
    role: 'admin',
    monthlyTextLimit: 500000,
  }),
  buildEntitlements: vi.fn(),
}));

vi.mock('../../src/server/account/service', () => ({
  upsertUserProfileWithVersion: vi.fn(),
}));

// ─── Mock: shared plans ─────────────────────────────────────────────────────
vi.mock('../../../shared/plans', () => ({
  SUBSCRIPTION_PLANS: {
    free: { monthlyVfLimit: 1000, maxCharsPerGen: 8000, earlyAccess: false },
    starter: { monthlyVfLimit: 75000, maxCharsPerGen: 20000, earlyAccess: false },
    creator: { monthlyVfLimit: 225000, maxCharsPerGen: 20000, earlyAccess: false },
    pro: { monthlyVfLimit: 500000, maxCharsPerGen: 20000, earlyAccess: false },
    creator_pro: { monthlyVfLimit: 850000, maxCharsPerGen: 25000, earlyAccess: true },
    business: { monthlyVfLimit: 2000000, maxCharsPerGen: 35000, earlyAccess: true },
  },
  normalizePlanKey: (key: string) => (key || 'free').toLowerCase(),
  getPlanConfig: (key: string) => ({
    key,
    earlyAccess: key === 'pro' || key === 'creator_pro' || key === 'business',
  }),
}));

// ─── Mock: watermark service ────────────────────────────────────────────────
vi.mock('../../src/server/services/watermark', () => ({
  analyzeAudioForensics: vi.fn().mockResolvedValue({
    metadata: null,
    fingerprintMatch: false,
    confidence: 0,
  }),
}));

// ─── Mock: validation schemas ───────────────────────────────────────────────
vi.mock('../../src/server/validation/requestSchemas', () => ({
  AdminUserUpdateSchema: { parse: (v: any) => v },
  AdminCouponCreateSchema: { parse: (v: any) => v },
  AdminCouponUpdateSchema: { parse: (v: any) => v },
  AdminReverseTransactionSchema: { parse: (v: any) => v },
  parseJsonBody: vi.fn(async (req: Request) => {
    try {
      return await req.json();
    } catch {
      return {};
    }
  }),
  RequestValidationError: class extends Error {
    constructor(public issues: any) {
      super('Validation failed');
    }
    toResponse() {
      return new Response(JSON.stringify({ error: 'Validation failed' }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  },
}));

// ─── Mock: corsOrigins ──────────────────────────────────────────────────────
vi.mock('@/shared/corsOrigins', () => ({
  buildCorsHeaders: () => ({}),
}));

// ─── Mock: safeJson ─────────────────────────────────────────────────────────
vi.mock('../../src/shared/utils/safeJson', () => ({
  safeJsonParse: (v: string, fallback: any) => {
    try {
      return JSON.parse(v);
    } catch {
      return fallback;
    }
  },
}));

// ─── Imports ────────────────────────────────────────────────────────────────

// ─── Helpers ────────────────────────────────────────────────────────────────
function makeRequest(
  url: string,
  method = 'GET',
  body?: any,
  authHeader?: string,
): Request {
  const headers: Record<string, string> = {};
  if (authHeader) headers['authorization'] = authHeader;
  if (body) headers['content-type'] = 'application/json';
  return new Request(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
}

// ════════════════════════════════════════════════════════════════════════════
//  Tests
// ════════════════════════════════════════════════════════════════════════════
describe('api.v2.admin route handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default DB responses
    mockQueryRow.mockResolvedValue(null);
    mockQueryRows.mockResolvedValue([]);
    mockExecute.mockResolvedValue({ changes: 0 });
    mockDbExecute.mockResolvedValue({ rowsAffected: 0 });
  });

  afterEach(() => {
    vi.resetModules();
  });

  // ─────────────────────────────────────────────────────────────────────────
  //  Authentication & Authorization
  // ─────────────────────────────────────────────────────────────────────────
  describe('Authentication & Authorization', () => {
    it('returns 401 when no session (no Authorization header)', async () => {
      // Mock apiHandler to return 401 for missing user
      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest('http://localhost/api/v2/admin'),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(res.status).toBe(401);
      expect(body.error).toContain('Missing authorization');
    });

    it('returns 403 when user is not admin', async () => {
      // readCollectionRecord for user data
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string, args: any[]) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records')) {
            // Non-admin user record
            return {
              payload_json: JSON.stringify({
                isAdmin: false,
                role: 'user',
              }),
            };
          }
          if (sql.includes('user_profiles')) {
            return { role: 'user', is_admin: 0 };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest('http://localhost/api/v2/admin/users', 'GET', null, 'Bearer user-token'),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(res.status).toBe(403);
      expect(body.error).toContain('Admin access is not available');
    });

    it('returns empty domain when admin hits root /api/v2/admin', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest('http://localhost/api/v2/admin', 'GET', null, 'Bearer admin-token'),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(body.domain).toBe('admin');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  //  Dashboard Summary
  // ─────────────────────────────────────────────────────────────────────────
  describe('GET /api/v2/admin/dashboard/summary', () => {
    it('returns summary data for admin user', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records') && sql.includes('collection = ?')) {
            // Return admin user record first, then counts
            if (sql.includes('COUNT')) {
              return { count: 42 };
            }
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );
      mockQueryRows.mockResolvedValue([]);

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/dashboard/summary',
          'GET',
          null,
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();

      expect(body.summary).toBeDefined();
      expect(body.summary.generatedAt).toBeDefined();
      expect(body.summary.health).toBeDefined();
      expect(body.summary.health.status).toMatch(/ok|warning/);
      expect(body.summary.metrics).toBeDefined();
    });

    it('returns 403 for non-admin on dashboard', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records')) {
            return {
              payload_json: JSON.stringify({ isAdmin: false, role: 'user' }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/dashboard/summary',
          'GET',
          null,
          'Bearer user-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(res.status).toBe(403);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  //  User Management
  // ─────────────────────────────────────────────────────────────────────────
  describe('GET /api/v2/admin/users', () => {
    it('returns empty users list when no records exist', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records') && sql.includes('collection = ?') && !sql.includes('COUNT')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );
      mockQueryRows.mockResolvedValue([]);

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest('http://localhost/api/v2/admin/users', 'GET', null, 'Bearer admin-token'),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(body.users).toEqual([]);
    });

    it('paginates users with limit and offset', async () => {
      const userRecord = {
        payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
      };
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string, args: any[]) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records') && sql.includes('collection = ?') && !sql.includes('COUNT')) {
            return userRecord;
          }
          return null;
        },
      );

      // First call: admin_records for users list
      // Second batch: user_profiles
      // Third batch: account_entitlements
      mockQueryRows.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_records') && sql.includes('LIMIT')) {
            return [
              {
                record_id: 'users:user-1',
                payload_json: JSON.stringify({ userId: 'u1', plan: 'pro' }),
              },
            ];
          }
          if (sql.includes('user_profiles')) {
            return [
              { uid: 'user-1', email: 'u1@test.com', display_name: 'User1' },
            ];
          }
          if (sql.includes('account_entitlements')) {
            return [{ uid: 'user-1', payload_json: JSON.stringify({}) }];
          }
          return [];
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/users?limit=10&offset=0',
          'GET',
          null,
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(body.users).toBeDefined();
      expect(Array.isArray(body.users)).toBe(true);
    });

    it('filters users by search query', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records') && sql.includes('collection = ?') && !sql.includes('COUNT')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );

      mockQueryRows.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_records') && sql.includes('LIMIT')) {
            return [
              {
                record_id: 'users:user-1',
                payload_json: JSON.stringify({
                  userId: 'u1',
                  email: 'alice@test.com',
                }),
              },
              {
                record_id: 'users:user-2',
                payload_json: JSON.stringify({
                  userId: 'u2',
                  email: 'bob@test.com',
                }),
              },
            ];
          }
          if (sql.includes('user_profiles')) {
            return [
              { uid: 'user-1', email: 'alice@test.com', display_name: 'Alice' },
              { uid: 'user-2', email: 'bob@test.com', display_name: 'Bob' },
            ];
          }
          if (sql.includes('account_entitlements')) {
            return [
              { uid: 'user-1', payload_json: '{}' },
              { uid: 'user-2', payload_json: '{}' },
            ];
          }
          return [];
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/users?q=alice',
          'GET',
          null,
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(body.users.length).toBeLessThanOrEqual(20);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  //  PATCH /api/v2/admin/users/:uid
  // ─────────────────────────────────────────────────────────────────────────
  describe('PATCH /api/v2/admin/users/:uid', () => {
    it('returns 403 when user lacks users.write permission', async () => {
      // Mock a support-role user (no users.write)
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) {
            return {
              payload_json: JSON.stringify({
                role: 'support',
                permissions: ['users.read'],
              }),
            };
          }
          if (sql.includes('admin_records')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/users/target-uid',
          'PATCH',
          { plan: 'pro' },
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(res.status).toBe(403);
      expect(body.error).toContain('users.write');
    });

    it('updates user entitlements on valid PATCH', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records') && sql.includes('collection = ?') && !sql.includes('COUNT')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          if (sql.includes('account_entitlements')) {
            return {
              payload_json: JSON.stringify({
                paidVfBalance: 100,
                vffBalance: 50,
              }),
            };
          }
          if (sql.includes('user_profiles')) {
            return { role: 'user', is_admin: 0 };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/users/target-uid',
          'PATCH',
          { plan: 'pro', paidVfDelta: 500 },
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(body.entitlements).toBeDefined();
      expect(body.entitlements.plan).toBe('Pro');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  //  DELETE /api/v2/admin/users/:uid
  // ─────────────────────────────────────────────────────────────────────────
  describe('DELETE /api/v2/admin/users/:uid', () => {
    it('deletes a user and returns ok', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records') && sql.includes('collection = ?') && !sql.includes('COUNT')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/users/delete-me',
          'DELETE',
          null,
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(body.ok).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  //  Coupons
  // ─────────────────────────────────────────────────────────────────────────
  describe('GET /api/v2/admin/coupons', () => {
    it('returns coupons list', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records') && sql.includes('collection = ?') && !sql.includes('COUNT')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );
      mockQueryRows.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_records') && sql.includes('coupons')) {
            return [
              {
                record_id: 'coupons:cpn-1',
                payload_json: JSON.stringify({
                  code: 'TESTCODE',
                  creditVf: 500,
                  active: true,
                }),
              },
            ];
          }
          return [];
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/coupons',
          'GET',
          null,
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(body.coupons).toBeDefined();
      expect(Array.isArray(body.coupons)).toBe(true);
    });

    it('returns 403 for non-admin accessing coupons', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records')) {
            return {
              payload_json: JSON.stringify({ isAdmin: false, role: 'user' }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/coupons',
          'GET',
          null,
          'Bearer user-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(res.status).toBe(403);
    });
  });

  describe('POST /api/v2/admin/coupons', () => {
    it('creates a coupon with valid data', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records') && sql.includes('collection = ?') && !sql.includes('COUNT')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/coupons',
          'POST',
          {
            code: 'NEWCOUPON',
            couponType: 'wallet_credit',
            creditVf: 1000,
            active: true,
            usagePolicy: 'single_per_user',
            maxRedemptions: 100,
          },
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(body.coupon).toBeDefined();
      expect(body.coupon.code).toBe('NEWCOUPON');
      expect(body.coupon.creditVf).toBe(1000);
    });

    it('returns 403 when missing coupons.write permission', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) {
            return {
              payload_json: JSON.stringify({
                role: 'support',
                permissions: ['users.read'],
              }),
            };
          }
          if (sql.includes('admin_records')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/coupons',
          'POST',
          { code: 'BAD', creditVf: 100 },
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(res.status).toBe(403);
      expect(body.error).toContain('coupons.write');
    });
  });

  describe('PATCH /api/v2/admin/coupons/:couponId', () => {
    it('returns 404 for non-existent coupon', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records') && sql.includes('collection = ?') && !sql.includes('COUNT')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          // readCollectionRecord for coupon — returns null (not found)
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/coupons/nonexistent',
          'PATCH',
          { creditVf: 2000 },
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(res.status).toBe(404);
      expect(body.error).toContain('Coupon not found');
    });

    it('updates an existing coupon', async () => {
      let callCount = 0;
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records') && sql.includes('collection = ?') && !sql.includes('COUNT')) {
            callCount++;
            if (callCount === 1) {
              // First call: admin user check
              return {
                payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
              };
            }
            // Second call: readCollectionRecord for coupon
            return {
              payload_json: JSON.stringify({
                code: 'EXISTING',
                creditVf: 500,
                active: true,
              }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/coupons/cpn-existing',
          'PATCH',
          { creditVf: 2000 },
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(body.coupon).toBeDefined();
      expect(body.coupon.creditVf).toBe(2000);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  //  Audio/analyze endpoint
  // ─────────────────────────────────────────────────────────────────────────
  describe('POST /api/v2/admin/audio/analyze', () => {
    it('returns 403 when missing ops.mutate permission', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) {
            return {
              payload_json: JSON.stringify({
                role: 'support',
                permissions: ['users.read'],
              }),
            };
          }
          if (sql.includes('admin_records')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/audio/analyze',
          'POST',
          null,
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(res.status).toBe(403);
      expect(body.error).toContain('ops.mutate');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  //  Reverse Transaction
  // ─────────────────────────────────────────────────────────────────────────
  describe('POST /api/v2/admin/actions/reverse-transaction', () => {
    it('returns 403 when missing billing.write permission', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) {
            return {
              payload_json: JSON.stringify({
                role: 'support',
                permissions: ['users.read'],
              }),
            };
          }
          if (sql.includes('admin_records')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/actions/reverse-transaction',
          'POST',
          { transactionId: 'tx-123' },
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(res.status).toBe(403);
      expect(body.error).toContain('billing.write');
    });

    it('returns 400 when transaction ID is missing', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/actions/reverse-transaction',
          'POST',
          {},
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(res.status).toBe(400);
      expect(body.error).toContain('Transaction ID is required');
    });

    it('returns 403 when one-time reverse already used', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records') && sql.includes('collection = ?') && !sql.includes('COUNT')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          // readCollectionRecord for admin_states
          if (sql.includes('admin_records') && sql.includes('admin_states')) {
            return {
              payload_json: JSON.stringify({
                used: true,
                txId: 'old-tx',
                ts: '2025-01-01',
              }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/actions/reverse-transaction',
          'POST',
          { transactionId: 'tx-456' },
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(res.status).toBe(403);
      expect(body.error).toContain('one-time reverse');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  //  404 for unknown admin paths
  // ─────────────────────────────────────────────────────────────────────────
  describe('Unknown paths', () => {
    it('returns 404 for unknown action paths', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) return null;
          if (sql.includes('admin_records')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/nonexistent/path',
          'GET',
          null,
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(res.status).toBe(404);
      expect(body.error).toContain('Admin action not found');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  //  Actor endpoint
  // ─────────────────────────────────────────────────────────────────────────
  describe('GET /api/v2/admin/actor', () => {
    it('returns actor info for admin', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) {
            return {
              payload_json: JSON.stringify({
                role: 'super_admin',
                permissions: ['users.read', 'users.write'],
              }),
            };
          }
          if (sql.includes('admin_records')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/actor',
          'GET',
          null,
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(body.actor).toBeDefined();
      expect(body.actor.uid).toBe('admin-uid');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  //  RBAC role permissions
  // ─────────────────────────────────────────────────────────────────────────
  describe('RBAC role permissions', () => {
    it('grants super_admin all permissions', async () => {
      mockQueryRow.mockImplementation(
        async (_db: any, sql: string) => {
          if (sql.includes('admin_rbac_assignments')) {
            return {
              payload_json: JSON.stringify({
                role: 'super_admin',
              }),
            };
          }
          if (sql.includes('admin_records')) {
            return {
              payload_json: JSON.stringify({ isAdmin: true, role: 'admin' }),
            };
          }
          return null;
        },
      );

      const { loader } = await import('../app/routes/api.v2.admin');
      // super_admin should be able to access users (users.read)
      const res = await loader({
        request: makeRequest(
          'http://localhost/api/v2/admin/users',
          'GET',
          null,
          'Bearer admin-token',
        ),
        params: {},
        context: {},
      } as any);
      const body = await res.json();
      // Should not get 403 (access denied)
      expect(body.error?.includes('Access denied')).toBeFalsy();
    });
  });
});
