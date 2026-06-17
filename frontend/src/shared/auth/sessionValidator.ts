/**
 * Client-side session validation — decodes and validates session tokens
 * without a server round-trip. Reduces server CPU by short-circuiting
 * expired sessions locally.
 *
 * The session cookie is set by better-auth as an HTTP-only cookie.
 * We check via a lightweight companion cookie (vf_session_meta) that
 * carries the userId and expiry timestamp, set by the server alongside
 * the HTTP-only session cookie.
 *
 * Fallback: if the companion cookie is absent, the auth store state
 * is consulted as a secondary signal.
 */
import { useAuthStore } from '@/features/auth/stores/useAuthStore';

export interface ClientSessionInfo {
  valid: boolean;
  expiresAt: number | null;
  userId: string | null;
  reason?: 'valid' | 'expired' | 'no-cookie' | 'parse-error' | 'no-session';
}

/**
 * Parse the better-auth companion cookie and validate expiry client-side.
 * This avoids a server round-trip for expired sessions.
 *
 * The companion cookie vf_session_meta is a non-HTTP-only cookie set by
 * the server alongside the HTTP-only vf.session_token. It contains
 * JSON: { uid: string, exp: number (ms) }.
 *
 * Fallback: if the companion cookie is absent (server hasn't been updated
 * to set it yet), consults the auth store for session state.
 */
export function validateSessionClient(): ClientSessionInfo {
  try {
    // Attempt 1: read the companion cookie
    const cookies = document.cookie.split(';').reduce<Record<string, string>>((acc, c) => {
      const parts = c.trim().split('=');
      const key = parts[0];
      if (!key) return acc;
      acc[key] = parts.slice(1).join('=');
      return acc;
    }, {});

    const sessionMeta = cookies['vf_session_meta'];
    if (!sessionMeta) {
      // Attempt 2: fall back to auth store
      return validateFromStore();
    }

    // Parse the metadata JSON (set by server as a non-HTTP-only cookie)
    let meta: { uid: string; exp: number } | null = null;
    try {
      meta = JSON.parse(decodeURIComponent(sessionMeta));
    } catch {
      return { valid: false, expiresAt: null, userId: null, reason: 'parse-error' };
    }

    if (!meta || !meta.exp) {
      return { valid: false, expiresAt: null, userId: null, reason: 'parse-error' };
    }

    // Check expiry client-side
    const now = Date.now();
    if (meta.exp < now) {
      return { valid: false, expiresAt: meta.exp, userId: meta.uid, reason: 'expired' };
    }

    return { valid: true, expiresAt: meta.exp, userId: meta.uid };
  } catch {
    return { valid: false, expiresAt: null, userId: null, reason: 'parse-error' };
  }
}

/**
 * Fallback: validate using the auth store's session state.
 * Used when the companion cookie is not available.
 */
function validateFromStore(): ClientSessionInfo {
  const { user, authReady, sessionCookieReady } = useAuthStore.getState();

  if (!authReady) {
    // Auth hasn't bootstrapped yet — can't determine validity
    return { valid: false, expiresAt: null, userId: null, reason: 'no-cookie' };
  }

  if (!sessionCookieReady || !user.uid) {
    return { valid: false, expiresAt: null, userId: null, reason: 'no-session' };
  }

  // Auth store reports an active session — treat as valid
  // (exact expiry is tracked in the companion cookie or server-side)
  return { valid: true, expiresAt: null, userId: user.uid };
}

/**
 * How long until the session expires (in ms).
 * Returns 0 if already expired or no session.
 */
export function msUntilSessionExpiry(): number {
  const info = validateSessionClient();
  if (!info.valid || !info.expiresAt) return 0;
  return Math.max(0, info.expiresAt - Date.now());
}

/**
 * Pre-warn the user N minutes before session expiry.
 * Returns the number of minutes until expiry, or null if no session.
 */
export function minutesUntilSessionExpiry(): number | null {
  const info = validateSessionClient();
  if (!info.valid || !info.expiresAt) return null;
  return Math.max(0, Math.round((info.expiresAt - Date.now()) / 60000));
}
