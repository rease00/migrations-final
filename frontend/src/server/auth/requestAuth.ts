export type DecodedIdToken = any;
export type DocumentData = any;
export type DocumentReference<T = any> = any;

import { readEnvBoolean } from '../../shared/runtime/env.ts';
import { auth } from './better-auth';

export interface ServerAuthedUserContext {
  uid: string;
  decodedToken: DecodedIdToken;
  userRef: DocumentReference<DocumentData>;
  userData: DocumentData | null;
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
 * SECURITY: Dev header auth bypass is only ever allowed in non-production environments.
 * Hard-fail in production regardless of env var configuration to prevent impersonation
 * if VF_DEV_UID_HEADER_ENABLED is accidentally set in a prod deploy.
 */
const isDevUidHeaderEnabled = (): boolean => {
  const nodeEnv = String(process.env.NODE_ENV || '').trim().toLowerCase();
  if (nodeEnv === 'production' || nodeEnv === 'prod') return false;
  if (typeof process !== 'undefined' && (process as any).env?.CF_PAGES === '1') return false;
  const configured = readEnvBoolean(
    process.env.VF_DEV_UID_HEADER_ENABLED,
  );
  return configured === true;
};

const resolveDevContext = (headers: HeaderSource): DecodedIdToken | null => {
  if (!isDevUidHeaderEnabled()) return null;
  const uid = readHeaderValue(headers, 'x-dev-uid');
  if (!uid) return null;
  // SECURITY: Dev context is never granted admin role even if x-dev-admin is true.
  // Admin operations must use a real session, never a dev header.
  const isAdmin = false;
  const devEmail = readHeaderValue(headers, 'x-dev-email') || undefined;
  return {
    uid,
    email: devEmail,
    name: undefined,
    picture: undefined,
    email_verified: true,
    admin: isAdmin,
    role: 'dev',
    roles: ['dev'],
  } as unknown as DecodedIdToken;
};

const toRequest = (headers: HeaderSource): Request => {
  const normalizedHeaders = new Headers();
  if (typeof (headers as Pick<Headers, 'get'>).get === 'function') {
    const headerNames = ['authorization', 'cookie', 'x-dev-uid', 'x-dev-email', 'x-dev-admin', 'x-dev-role'];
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

export const verifyFirebaseSessionCookie = async (sessionCookie: string): Promise<DecodedIdToken> => {
  const headers = new Headers();
  headers.set('Cookie', `better-auth.session_token=${sessionCookie}`);
  const session = await auth.api.getSession({ headers });
  if (!session || !session.user) {
    throw new Error('Invalid session token');
  }
  const user = session.user;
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

export const verifyFirebaseHeaders = async (headers: HeaderSource): Promise<DecodedIdToken> => {
  const req = toRequest(headers);
  const session = await auth.api.getSession({ headers: req.headers });
  if (session && session.user) {
    const user = session.user;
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

export const verifyFirebaseRequest = async (request: Request): Promise<DecodedIdToken> => {
  const session = await auth.api.getSession({ headers: request.headers });
  if (session && session.user) {
    const user = session.user;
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
    const user = session.user;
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
      userRef: {} as any,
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
      userRef: {} as any,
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
