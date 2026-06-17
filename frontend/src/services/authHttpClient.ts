import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { resolveAuthHeaders } from '@/shared/auth/tokenPolicy';
import { fetchWithRequestDedup } from '@/shared/api/requestDeduper';
import { validateSessionClient } from '@/shared/auth/sessionValidator';
import { refreshSession } from '@/services/sessionRefreshService';

export interface AuthFetchOptions {
  requireAuth?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

interface StoredSession {
  token: string;
  uid: string;
  authenticated: boolean;
}

const NETWORK_FAILURE_HINTS = [
  'failed to fetch',
  'fetch failed',
  'networkerror',
  'network error',
  'load failed',
  'econnrefused',
  'err_connection_refused',
];

const isLikelyNetworkFetchFailure = (error: unknown): boolean => {
  const message = String((error as { message?: string })?.message || error || '').trim().toLowerCase();
  if (!message) return false;
  return NETWORK_FAILURE_HINTS.some((hint) => message.includes(hint));
};

const resolveRequestTarget = (input: RequestInfo | URL): string => {
  let raw = '';
  if (typeof input === 'string') {
    raw = input;
  } else if (input instanceof URL) {
    raw = input.toString();
  } else if (typeof Request !== 'undefined' && input instanceof Request) {
    raw = String(input.url || '');
  } else {
    raw = String((input as { url?: string })?.url || '');
  }

  const safeRaw = raw.trim();
  if (!safeRaw) return 'configured backend';

  try {
    const base = typeof window !== 'undefined' && window.location ? window.location.origin : undefined;
    const target = new URL(safeRaw, base);
    const pathname = String(target.pathname || '').replace(/\/+$/, '');
    return `${target.origin}${pathname}${target.search || ''}` || safeRaw;
  } catch {
    if (safeRaw.startsWith('/')) return safeRaw;
    return safeRaw;
  }
};

const isLocalRequestHostname = (hostname: string): boolean => {
  const safeHostname = String(hostname || '').trim().toLowerCase();
  return safeHostname === 'localhost' || safeHostname === '127.0.0.1' || safeHostname === '::1';
};

const isTrustedAuthTarget = (input: RequestInfo | URL): boolean => {
  let raw = '';
  if (typeof input === 'string') {
    raw = input;
  } else if (input instanceof URL) {
    raw = input.toString();
  } else if (typeof Request !== 'undefined' && input instanceof Request) {
    raw = String(input.url || '');
  } else {
    raw = String((input as { url?: string })?.url || '');
  }

  const safeRaw = raw.trim();
  if (!safeRaw) return true;
  if (safeRaw.startsWith('/') && !safeRaw.startsWith('//')) return true;

  try {
    const browserOrigin = typeof window !== 'undefined' && window.location ? window.location.origin : undefined;
    const parsed = new URL(safeRaw, browserOrigin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (!browserOrigin) {
      return isLocalRequestHostname(parsed.hostname);
    }
    if (parsed.origin === browserOrigin) {
      return true;
    }
    const browserHostname = String(window.location.hostname || '').trim().toLowerCase();
    const localBrowser = isLocalRequestHostname(browserHostname);
    return localBrowser && isLocalRequestHostname(parsed.hostname);
  } catch {
    return false;
  }
};

const formatRequestTimeoutMessage = (input: RequestInfo | URL, timeoutMs: number): string => {
  const target = resolveRequestTarget(input);
  const timeoutSeconds = Math.max(1, Math.round(timeoutMs / 1000));
  return `Request to ${target} timed out after ${timeoutSeconds}s. Verify backend availability and retry.`;
};

export const getCurrentIdToken = async (): Promise<string> => {
  // REAL FIX: Instead of returning a hardcoded placeholder, try to read
  // the better-auth session token from the __session cookie. If the
  // cookie is httpOnly (production), return the store's uid as a
  // session marker — the backend validates via cookie, not Bearer token.
  try {
    const cookies = typeof document !== 'undefined' ? document.cookie : '';
    const match = cookies.match(/(?:^|;\s*)vf\.session_token=([^;]+)/);
    if (match) {
      const sessionToken = decodeURIComponent(match[1]!);
      if (sessionToken) return sessionToken;
    }
    // The cookie may be httpOnly — that's fine, the cookie is sent automatically
  } catch {
    // document.cookie may not be available (SSR, workers)
  }
  const { user, authReady } = useAuthStore.getState();
  if (authReady && user?.uid) {
    // Return uid as session marker; backend validates via cookie
    return user.uid;
  }
  return '';
};

const readStoredSessionToken = (): StoredSession => {
  const { user, authReady } = useAuthStore.getState();
  // REAL FIX: Remove hardcoded 'session-active' placeholder.
  // For same-origin requests, the __session cookie (set by better-auth)
  // is automatically sent with credentials: 'same-origin'. The backend
  // validates via auth.api.getSession({ headers: request.headers }),
  // NOT via the Authorization header. So no Bearer token is needed.
  // hasAuth is determined by whether the user store shows a logged-in
  // session, not by the presence of a fake token string.
  const isAuthenticated = authReady && Boolean(user?.uid);
  return {
    token: '', // Empty — real auth comes via the __session cookie
    uid: user?.uid || '',
    authenticated: isAuthenticated,
  };
};

export const authFetch = async (
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: AuthFetchOptions = {}
): Promise<Response> => {
  const trustedAuthTarget = isTrustedAuthTarget(input);

  // Client-side session check — short-circuit expired sessions
  // before any server round-trip.
  const shouldCheckSession = options.requireAuth !== false && trustedAuthTarget;
  if (shouldCheckSession) {
    const sessionInfo = validateSessionClient();
    if (sessionInfo.reason === 'expired' && !sessionInfo.valid) {
      // Session expired client-side — try silent refresh first
      try {
        const refreshed = await refreshSession();
        if (!refreshed) {
          // Session expired and refresh failed — redirect to login
          window.location.href = '/app/login?expired=1';
          throw new Error('Session expired');
        }
      } catch (err) {
        if ((err as Error)?.message === 'Session expired') throw err;
        window.location.href = '/app/login?expired=1';
        throw new Error('Session expired');
      }
    }
  }

  const resolveRequestHeaders = async () => {
    if (!trustedAuthTarget) {
      if (options.requireAuth) {
        throw new Error('Authentication headers are blocked for untrusted backend origins. Use the default backend proxy or a localhost backend.');
      }
      return {
        headers: new Headers(init.headers || {}),
      };
    }
    const storedSession = readStoredSessionToken();
    const token = storedSession.token;
    const { headers, hasAuth } = resolveAuthHeaders(init.headers, {
      idToken: token,
    });

    // REAL FIX: For same-origin requests, the __session cookie handles
    // authentication automatically. The backend calls
    // auth.api.getSession({ headers: request.headers }) which reads the
    // Cookie header. So even without a Bearer token, the request is
    // authenticated as long as the user store reports a valid session.
    const isEffectiveAuth = hasAuth || storedSession.authenticated;

    if (!isEffectiveAuth && options.requireAuth) {
      throw new Error('Authentication required.');
    }

    return {
      headers,
    };
  };

  const runAttempt = async (): Promise<Response> => {
    const attempt = await resolveRequestHeaders();
    const timeoutMs = Number(options.timeoutMs || 0);
    const shouldApplyTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0;
    const callerSignals = [init.signal, options.signal].filter(Boolean) as AbortSignal[];
    const controller = shouldApplyTimeout || callerSignals.length > 0 ? new AbortController() : null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const forwardAbort = () => controller?.abort();

    if (controller) {
      for (const signal of callerSignals) {
        if (signal.aborted) {
          controller.abort();
        } else {
          signal.addEventListener('abort', forwardAbort, { once: true });
        }
      }
    }

    if (controller && shouldApplyTimeout) {
      timeoutId = setTimeout(() => {
        controller.abort();
      }, timeoutMs);
    }

    try {
      const fetchInit: RequestInit = {
        ...init,
        headers: attempt.headers,
        credentials: init.credentials || 'same-origin',
      };
      if (controller?.signal) {
        fetchInit.signal = controller.signal;
      }
      return await fetchWithRequestDedup(input, fetchInit);
    } catch (error: unknown) {
      if (controller && shouldApplyTimeout && !callerSignals.some((signal) => signal.aborted) && controller.signal.aborted) {
        throw new Error(formatRequestTimeoutMessage(input, timeoutMs));
      }
      throw error;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      if (controller) {
        for (const signal of callerSignals) {
          signal.removeEventListener('abort', forwardAbort);
        }
      }
    }
  };

  try {
    return await runAttempt();
  } catch (error: unknown) {
    if (isLikelyNetworkFetchFailure(error)) {
      const target = resolveRequestTarget(input);
      throw new Error(
        `Cannot reach service endpoint at ${target}. Verify your app configuration and ensure the target runtime is available.`
      );
    }
    throw error instanceof Error ? error : new Error(String(error || 'Request failed.'));
  }
};
