import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mock: @/shared/db/client ──────────────────────────────────────────
const mockExecute = vi.fn();
const mockDb = {
  execute: mockExecute,
};
vi.mock('@/shared/db/client', () => ({
  getTursoClient: vi.fn(() => mockDb),
}));

// ─── Mock: @/shared/db/queries ─────────────────────────────────────────
vi.mock('@/shared/db/queries', () => ({
  queryRow: vi.fn(),
  queryRows: vi.fn(),
  execute: vi.fn(),
}));

// ─── Mock: better-auth ──────────────────────────────────────────────────────
const mockGetSession = vi.fn();
const mockSignUpEmail = vi.fn();
vi.mock('../../src/server/auth/better-auth', () => ({
  auth: {
    api: {
      getSession: (...args: any[]) => mockGetSession(...args),
      signUpEmail: (...args: any[]) => mockSignUpEmail(...args),
    },
    handler: vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  },
}));

// ─── Mock: env utils ────────────────────────────────────────────────────────
vi.mock('../../src/server/utils/env', () => ({
  getEnv: vi.fn((key: string) => {
    const map: Record<string, string> = {
      NODE_ENV: 'development',
      ADMIN_EMAILS: 'admin@example.com',
    };
    return map[key] || '';
  }),
}));

// ─── Mock: response helpers ─────────────────────────────────────────────────
vi.mock('../../src/server/middleware/response', () => ({
  respondError: vi.fn(
    (message: string, status: number) =>
      new Response(JSON.stringify({ ok: false, error: message }), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
  ),
}));

// ─── Imports ────────────────────────────────────────────────────────────────
import { queryRow } from '@/shared/db/queries';

const mockedQueryRow = vi.mocked(queryRow);

// ─── Helper: build a minimal Request with auth header ───────────────────────
function authRequest(
  url: string,
  opts: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Request {
  return new Request(url, {
    method: opts.method ?? 'GET',
    headers: {
      'content-type': 'application/json',
      ...opts.headers,
    },
    body: opts.body,
  });
}

// ─── Tests ──────────────────────────────────────────────────────────────────
describe('api.auth route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: no session
    mockGetSession.mockResolvedValue(null);
    mockSignUpEmail.mockResolvedValue({ user: { id: 'new-uid' } });
  });

  afterEach(() => {
    vi.resetModules();
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  GET /api/auth/me
  // ══════════════════════════════════════════════════════════════════════════
  describe('GET /api/auth/me', () => {
    it('returns user profile when session is valid', async () => {
      mockGetSession.mockResolvedValueOnce({
        user: { id: 'uid-1', email: 'a@b.com' },
        session: { id: 'sess-1' },
      });
      mockedQueryRow.mockResolvedValueOnce({
        uid: 'uid-1',
        email: 'a@b.com',
        display_name: 'Alice',
        photo_url: 'https://img/a.png',
        is_admin: 1,
        role: 'admin',
        status: 'active',
        plan: 'pro',
      });

      const { loader } = await import('../../app/routes/api.auth');
      const res = await loader({
        request: authRequest('http://localhost/api/auth/me'),
        params: {},
        context: {},
      } as any);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.data.user.uid).toBe('uid-1');
      expect(body.data.user.email).toBe('a@b.com');
      expect(body.data.user.displayName).toBe('Alice');
      expect(body.data.user.isAdmin).toBe(1);
      expect(body.data.user.plan).toBe('pro');
    });

    it('returns 401 when no session', async () => {
      mockGetSession.mockResolvedValueOnce(null);

      const { loader } = await import('../../app/routes/api.auth');
      const res = await loader({
        request: authRequest('http://localhost/api/auth/me'),
        params: {},
        context: {},
      } as any);
      const body = await res.json();

      expect(res.status).toBe(401);
      expect(body.ok).toBe(false);
      expect(body.error).toBe('Not authenticated');
    });

    it('returns 404 when profile not found', async () => {
      mockGetSession.mockResolvedValueOnce({
        user: { id: 'uid-orphan', email: 'orphan@b.com' },
        session: { id: 'sess-2' },
      });
      mockedQueryRow.mockResolvedValueOnce(undefined);

      const { loader } = await import('../../app/routes/api.auth');
      const res = await loader({
        request: authRequest('http://localhost/api/auth/me'),
        params: {},
        context: {},
      } as any);
      const body = await res.json();

      expect(res.status).toBe(404);
      expect(body.ok).toBe(false);
      expect(body.error).toBe('User profile not found');
    });

    it('does not hit /me path for non-/me URLs', async () => {
      // URL doesn't end in /me — should delegate to auth.handler
      mockGetSession.mockResolvedValueOnce(null);

      const { loader } = await import('../../app/routes/api.auth');
      const res = await loader({
        request: authRequest('http://localhost/api/auth/sessions'),
        params: {},
        context: {},
      } as any);

      // auth.handler is mocked to return 200
      expect(res.status).toBe(200);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  POST /api/auth (sign-in / sign-up)
  // ══════════════════════════════════════════════════════════════════════════
  describe('POST /api/auth (action)', () => {
    it('forwards to auth.handler for sign-in', async () => {
      const { action } = await import('../../app/routes/api.auth');
      const res = await action({
        request: authRequest('http://localhost/api/auth/sign-in', {
          method: 'POST',
          body: JSON.stringify({
            email: 'user@test.com',
            password: 'password123',
          }),
        }),
        params: {},
        context: {},
      } as any);

      // auth.handler is mocked to return 200
      expect(res.status).toBe(200);
    });

    it('auto-creates user profile in dev mode for new user', async () => {
      // No existing auth user, no existing profile
      mockedQueryRow
        .mockResolvedValueOnce(null) // existingAuthUser
        .mockResolvedValueOnce(null); // existingProfile

      mockExecute.mockResolvedValue({ rowsAffected: 1 });

      const { action } = await import('../../app/routes/api.auth');
      await action({
        request: authRequest('http://localhost/api/auth/sign-in', {
          method: 'POST',
          body: JSON.stringify({
            email: 'new@test.com',
            password: 'password123',
          }),
        }),
        params: {},
        context: {},
      } as any);

      // signUpEmail should be called for new user
      expect(mockSignUpEmail).toHaveBeenCalledWith({
        body: {
          email: 'new@test.com',
          password: 'password123',
          name: 'Local Dev User',
        },
      });

      // user_profiles INSERT should be called
      expect(mockExecute).toHaveBeenCalled();
      const insertCall = mockExecute.mock.calls.find(
        (call: any[]) =>
          typeof call[0] === 'object' &&
          call[0]?.sql?.includes('INSERT INTO user_profiles'),
      );
      expect(insertCall).toBeDefined();
    });

    it('promotes to admin when email matches ADMIN_EMAILS', async () => {
      mockedQueryRow
        .mockResolvedValueOnce(null) // existingAuthUser
        .mockResolvedValueOnce(null); // existingProfile

      mockExecute.mockResolvedValue({ rowsAffected: 1 });

      const { action } = await import('../../app/routes/api.auth');
      await action({
        request: authRequest('http://localhost/api/auth/sign-in', {
          method: 'POST',
          body: JSON.stringify({
            email: 'admin@example.com',
            password: 'password123',
          }),
        }),
        params: {},
        context: {},
      } as any);

      expect(mockSignUpEmail).toHaveBeenCalledWith({
        body: {
          email: 'admin@example.com',
          password: 'password123',
          name: 'Super Admin',
        },
      });

      // Check the INSERT has admin role
      const insertCall = mockExecute.mock.calls.find(
        (call: any[]) =>
          typeof call[0] === 'object' &&
          call[0]?.sql?.includes('INSERT INTO user_profiles'),
      );
      expect(insertCall).toBeDefined();
      const args = (insertCall as any[])[0].args;
      // role = "admin", is_admin = 1
      expect(args[6]).toBe('admin');
      expect(args[8]).toBe(1);
    });

    it('does not auto-create in production mode', async () => {
      // Override env to production
      const envModule = await import('../../src/server/utils/env');
      vi.mocked(envModule.getEnv).mockImplementation((key: string) => {
        if (key === 'NODE_ENV') return 'production';
        return '';
      });

      const { action } = await import('../../app/routes/api.auth');
      await action({
        request: authRequest('http://localhost/api/auth/sign-in', {
          method: 'POST',
          body: JSON.stringify({
            email: 'user@test.com',
            password: 'password123',
          }),
        }),
        params: {},
        context: {},
      } as any);

      // signUpEmail should NOT be called in production
      expect(mockSignUpEmail).not.toHaveBeenCalled();
    });

    it('creates profile for existing auth user without profile', async () => {
      // existingAuthUser exists, but no profile
      mockedQueryRow
        .mockResolvedValueOnce({ id: 'existing-uid', email: 'old@test.com' }) // existingAuthUser
        .mockResolvedValueOnce(null); // existingProfile

      mockExecute.mockResolvedValue({ rowsAffected: 1 });

      const { action } = await import('../../app/routes/api.auth');
      await action({
        request: authRequest('http://localhost/api/auth/sign-in', {
          method: 'POST',
          body: JSON.stringify({
            email: 'old@test.com',
            password: 'password123',
          }),
        }),
        params: {},
        context: {},
      } as any);

      // Should NOT call signUpEmail (user already exists)
      expect(mockSignUpEmail).not.toHaveBeenCalled();

      // Should INSERT profile with existing auth uid
      const insertCall = mockExecute.mock.calls.find(
        (call: any[]) =>
          typeof call[0] === 'object' &&
          call[0]?.sql?.includes('INSERT INTO user_profiles'),
      );
      expect(insertCall).toBeDefined();
      const args = (insertCall as any[])[0].args;
      expect(args[0]).toBe('existing-uid');
    });

    it('validates password length in dev mode (logs warning, does not block)', async () => {
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      mockedQueryRow
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      mockExecute.mockResolvedValue({ rowsAffected: 1 });

      const { action } = await import('../../app/routes/api.auth');
      await action({
        request: authRequest('http://localhost/api/auth/sign-in', {
          method: 'POST',
          body: JSON.stringify({
            email: 'short@test.com',
            password: 'short',
          }),
        }),
        params: {},
        context: {},
      } as any);

      // Should still proceed (better-auth handles final validation)
      expect(mockSignUpEmail).toHaveBeenCalled();
      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  Turnstile verification
  // ══════════════════════════════════════════════════════════════════════════
  describe('Turnstile token verification', () => {
    it('rejects request when turnstile token is invalid', async () => {
      // Mock fetch to return failure for Cloudflare verification
      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: false }),
      });

      // Also set TURNstile_SECRET_KEY in env
      const envModule = await import('../../src/server/utils/env');
      vi.mocked(envModule.getEnv).mockImplementation((key: string) => {
        if (key === 'NODE_ENV') return 'development';
        if (key === 'TURNSTILE_SECRET_KEY') return 'test-secret-key';
        return '';
      });

      const { action } = await import('../../app/routes/api.auth');
      const res = await action({
        request: authRequest('http://localhost/api/auth/sign-in', {
          method: 'POST',
          body: JSON.stringify({
            email: 'user@test.com',
            password: 'password123',
            turnstileToken: 'invalid-token',
          }),
        }),
        params: {},
        context: {},
      } as any);
      const body = await res.json();

      expect(res.status).toBe(403);
      expect(body.error).toContain('Bot verification failed');

      globalThis.fetch = originalFetch;
    });

    it('passes through when TURNSTILE_SECRET_KEY is not configured', async () => {
      const envModule = await import('../../src/server/utils/env');
      vi.mocked(envModule.getEnv).mockImplementation((key: string) => {
        if (key === 'NODE_ENV') return 'development';
        if (key === 'TURNSTILE_SECRET_KEY') return '';
        return '';
      });

      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const { action } = await import('../../app/routes/api.auth');
      const res = await action({
        request: authRequest('http://localhost/api/auth/sign-in', {
          method: 'POST',
          body: JSON.stringify({
            email: 'user@test.com',
            password: 'password123',
            turnstileToken: 'some-token',
          }),
        }),
        params: {},
        context: {},
      } as any);

      // Should NOT return 403 — falls through to auth.handler
      expect(res.status).not.toBe(403);
      consoleSpy.mockRestore();
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  Edge cases
  // ══════════════════════════════════════════════════════════════════════════
  describe('Edge cases', () => {
    it('handles malformed JSON body in action gracefully', async () => {
      const { action } = await import('../../app/routes/api.auth');
      const res = await action({
        request: authRequest('http://localhost/api/auth/sign-in', {
          method: 'POST',
          body: 'not-json{{{',
        }),
        params: {},
        context: {},
      } as any);

      // Should not crash — auth.handler returns 200 in our mock
      expect(res.status).toBe(200);
    });

    it('handles empty body in action', async () => {
      const { action } = await import('../../app/routes/api.auth');
      const res = await action({
        request: authRequest('http://localhost/api/auth/sign-in', {
          method: 'POST',
        }),
        params: {},
        context: {},
      } as any);

      expect(res.status).toBe(200);
    });
  });
});
