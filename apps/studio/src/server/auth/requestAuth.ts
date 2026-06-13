export interface DecodedIdToken {
  uid: string;
  email: string;
  name?: string | null;
  picture?: string | null;
  email_verified: boolean;
  admin: boolean;
  role: string;
  roles: string[];
  [key: string]: unknown;
}

/** Augmented better-auth User with additionalFields (role) from config. */
interface AuthedUser {
  id: string;
  email: string;
  emailVerified: boolean;
  name: string;
  image?: string | null;
  role?: string;
  createdAt: Date;
  updatedAt: Date;
  [key: string]: unknown;
}

import { readEnvBoolean } from '../../shared/runtime/env.ts';
import { auth } from './better-auth';

// SECURITY AUDIT 2026-06-10: No auto-creation during sign-in was found.
// All auth verification functions (verifySession, verifyHeaders,
// requireServerUser) call auth.api.getSession() which validates the
// session token — they never auto-create accounts. The lazy profile sync
// in apiWrapper.ts inserts a userProfiles row via onConflictDoNothing(),
// which is a profile sync, not account creation. No signIn hooks are
// configured in better-auth.ts that could auto-create accounts.
//
// FIXED 2026-06-11: requireEmailVerification is now ENABLED in better-auth config.
// Email verification flow is configured with sendOnSignUp, autoSignInAfterVerification,
// and a 24-hour expiry. See better-auth.ts for details.

export interface ServerAuthedUserContext {
  uid: string;
  decodedToken: DecodedIdToken;
  userRef: Record<string, unknown>;
  userData: Record<string, unknown> | null;
  userExists: boolean;
}

type HeaderSource = Pick<Headers, 'get'> | Record<string, string | string[] | undefined>;

export const SESSION_COOKIE_NAME = '__session';

const readHeaderValue = (headers: HeaderSource, name: string): string => {
  if (typeof (headers as Pick<Headers, 'get'>).get === 'function') {
    return String((headers as Pick<Headers, 'get'>).get(name) || '').trim();
  }
  const rawValue = (headers as Record<string, string | string[] | undefined>)[name.toLowerCase()];
  if (Array.isArray(rawValue)) {
    return String(rawValue[0] || '').trim();
  }
  return String(rawValue || '').trim();
};

export const readCookieValueFromHeader = (cookieHeader: string, cookieName: string): string => {
  const safeHeader = String(cookieHeader || '').trim();
  if (!safeHeader) return '';
  for (const entry of safeHeader.split(';')) {
    const [name, ...rawValue] = entry.split('=');
    if (String(name || '').trim() !== cookieName) continue;
    return decodeURIComponent(rawValue.join('=').trim());
  }
  return '';
};

export const extractBearerToken = (authorizationHeader: string): string => {
  const authHeader = String(authorizationHeader || '').trim();
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    throw new Error('Missing authorization');
  }
  return authHeader.slice(7).trim();
};

export const readBearerToken = (request: Request): string => extractBearerToken(readHeaderValue(request.headers, 'authorization'));

/**
 * SECURITY: Dev header auth bypass is only ever allowed in explicitly non-production
 * environments. Uses an allow-list approach to prevent accidental enablement if
 * NODE_ENV is unset, misspelled, or a new environment is introduced.
 * Hard-fail in production regardless of env var configuration.
 */
/**
 * SECURITY: Dev header auth bypass (x-dev-uid) has been REMOVED.
 * Was previously used for local development but presented a security risk:
 * header injection in any env could bypass auth. Use real sessions only.
 * @deprecated Dev auth bypass headers are permanently removed.
 */
const resolveDevContext = (_headers: HeaderSource): DecodedIdToken | null => {
  return null; // Dev auth bypass permanently disabled
};

const toRequest = (headers: HeaderSource): Request => {
  const normalizedHeaders = new Headers();
  if (typeof (headers as Pick<Headers, 'get'>).get === 'function') {
    const headerNames = ['authorization', 'cookie'];
    for (const headerName of headerNames) {
      const value = readHeaderValue(headers, headerName);
      if (value) normalizedHeaders.set(headerName, value);
    }
    return new Request('http://localhost/api/auth/resolve', { headers: normalizedHeaders });
  }

  for (const [key, value] of Object.entries(headers as Record<string, string | string[] | undefined>)) {
    if (Array.isArray(value)) {
      if (value.length > 0) normalizedHeaders.set(key, String(value[0] || ''));
      continue;
    }
    if (typeof value === 'string' && value.trim()) {
      normalizedHeaders.set(key, value.trim());
    }
  }

  return new Request('http://localhost/api/auth/resolve', { headers: normalizedHeaders });
};

export const verifySessionCookie = async (sessionCookie: string): Promise<DecodedIdToken> => {
  const headers = new Headers();
  headers.set('Cookie', `better-auth.session_token=${sessionCookie}`);
  const session = await auth.api.getSession({ headers });
  if (!session || !session.user) {
    throw new Error('Invalid session token');
  }
  const user = session.user as AuthedUser;
  return {
    uid: user.id,
    email: user.email,
    name: user.name,
    picture: user.image,
    email_verified: user.emailVerified,
    admin: user.role === 'admin',
    role: user.role,
    roles: [user.role],
  };
};

export const verifyHeaders = async (headers: HeaderSource): Promise<DecodedIdToken> => {
  const req = toRequest(headers);
  const session = await auth.api.getSession({ headers: req.headers });
  if (session && session.user) {
    const user = session.user as AuthedUser;
    return {
      uid: user.id,
      email: user.email,
      name: user.name,
      picture: user.image,
      email_verified: user.emailVerified,
      admin: user.role === 'admin',
      role: user.role,
      roles: [user.role],
    };
  }

  const devContext = resolveDevContext(headers);
  if (devContext) return devContext;
  throw new Error('Missing authorization');
};

export const verifySession = async (request: Request): Promise<DecodedIdToken> => {
  const session = await auth.api.getSession({ headers: request.headers });
  if (session && session.user) {
    const user = session.user as AuthedUser;
    return {
      uid: user.id,
      email: user.email,
      name: user.name,
      picture: user.image,
      email_verified: user.emailVerified,
      admin: user.role === 'admin',
      role: user.role,
      roles: [user.role],
    };
  }

  const devContext = resolveDevContext(request.headers);
  if (devContext) return devContext;

  throw new Error('Missing authorization');
};

export const requireServerUser = async (request: Request): Promise<ServerAuthedUserContext> => {
  const session = await auth.api.getSession({ headers: request.headers });
  if (session && session.user) {
    const user = session.user as AuthedUser;
    return {
      uid: user.id,
      decodedToken: {
        uid: user.id,
        email: user.email,
        name: user.name,
        picture: user.image,
        email_verified: user.emailVerified,
        admin: user.role === 'admin',
        role: user.role,
        roles: [user.role],
      },
      userRef: {} as Record<string, unknown>,
      userData: {
        email: user.email,
        display_name: user.name,
        photo_url: user.image,
        role: user.role,
        is_admin: user.role === 'admin',
      },
      userExists: true,
    };
  }

  const devContext = resolveDevContext(request.headers);
  if (devContext) {
    return {
      uid: devContext.uid,
      decodedToken: devContext,
      userRef: {} as Record<string, unknown>,
      userData: {
        email: devContext.email,
        display_name: devContext.name,
        role: devContext.role,
        is_admin: devContext.admin,
      },
      userExists: true,
    };
  }

  throw new Error('Missing authorization');
};
