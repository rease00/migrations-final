import { authFetch } from '@services/authHttpClient';
import { resolveApiUrl } from './config';
import { fetchWithRequestDedup } from './requestDeduper';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';

export class HttpError extends Error {
  status: number;
  statusText: string;
  detail: string;

  constructor(status: number, statusText: string, detail: string) {
    super(detail || `${status} ${statusText}`);
    this.status = status;
    this.statusText = statusText;
    this.detail = detail || `${status} ${statusText}`;
  }
}

/**
 * Dispatch a custom event when a 401 Unauthorized response is received.
 * A React component (e.g., AuthGuard) can listen for this and redirect to login.
 */
const UNAUTHORIZED_EVENT = 'vf:auth:unauthorized';
const dispatchUnauthorizedEvent = (): void => {
  try {
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: { timestamp: Date.now() } }));
    }
  } catch {
    // Ignore in non-browser environments
  }
};

/**
 * Handle 401 globally: clear auth state and redirect to login.
 * Called from the request pipeline on 401 responses.
 */
const handleGlobalUnauthorized = (): void => {
  // Avoid redirect loop: if we're already on the login page, don't redirect again
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/app/login')) {
    return;
  }
  // Clear auth state
  const { clearAuthState } = useAuthStore.getState();
  clearAuthState();
  // Dispatch event for React listeners
  dispatchUnauthorizedEvent();
  // Hard redirect to login as fallback
  if (typeof window !== 'undefined' && window.location) {
    const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.href = `/app/login?redirect=${returnUrl}`;
  }
};

const SENSITIVE_INFRA_DETAIL_PATTERNS = [
  'service_disabled',
  'firestore.googleapis.com',
  'googleapis.com',
  'metadata { key:',
  'activationurl',
  'traceback',
];

const toSafeHttpErrorDetail = (rawDetail: string, status: number, statusText: string): string => {
  const detail = String(rawDetail || '').trim();
  const lowered = detail.toLowerCase();
  if (!detail) {
    return `${status} ${statusText}`.trim();
  }
  if (
    lowered.includes('failed to save user profile') ||
    SENSITIVE_INFRA_DETAIL_PATTERNS.some((token) => lowered.includes(token))
  ) {
    return 'Profile service is temporarily unavailable. Please try again in a few minutes.';
  }
  return detail;
};

const normalizeApiErrorFragment = (value: unknown): string => String(value || '').replace(/\s+/g, ' ').trim();

const extractApiErrorDetail = (payload: unknown): string => {
  if (!payload || typeof payload !== 'object') return '';
  const source = payload as Record<string, unknown>;
  const detail = source.detail;
  if (typeof detail === 'string') {
    const token = normalizeApiErrorFragment(detail);
    if (token) return token;
  }
  if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
    const nested = extractApiErrorDetail(detail);
    if (nested) return nested;
  }
  const message = normalizeApiErrorFragment(source.message);
  const summary = normalizeApiErrorFragment(source.summary);
  const error = normalizeApiErrorFragment(source.error);
  const reason = normalizeApiErrorFragment(source.reason);
  const errorCode = normalizeApiErrorFragment(source.errorCode);
  const primary = summary || error || message;
  const tags = [errorCode, reason].filter(Boolean);
  if (primary && tags.length > 0) return `${primary} (${tags.join(': ')})`;
  if (primary) return primary;
  if (tags.length > 0) return tags.join(': ');
  return '';
};

export const parseResponseError = async (response: Response): Promise<HttpError> => {
  let detail = `${response.status} ${response.statusText}`;
  try {
    const payload = await response.json();
    const apiDetail = extractApiErrorDetail(payload);
    if (apiDetail) detail = apiDetail;
  } catch {
    // no-op
  }
  return new HttpError(
    response.status,
    response.statusText,
    toSafeHttpErrorDetail(detail, response.status, response.statusText)
  );
};

export const readJsonOrThrow = async <T>(response: Response): Promise<T> => {
  if (!response.ok) {
    throw await parseResponseError(response);
  }
  return response.json() as Promise<T>;
};

export interface ApiRequestOptions {
  baseUrl?: string;
  requireAuth?: boolean;
  /** AbortSignal for request cancellation (e.g., on component unmount). */
  signal?: AbortSignal;
}

const request = async (
  pathOrUrl: string,
  init: RequestInit | undefined,
  options: ApiRequestOptions | undefined
): Promise<Response> => {
  const url = resolveApiUrl(pathOrUrl, options?.baseUrl);
  const requireAuth = Boolean(options?.requireAuth);
  const dedupeKeyUrl = `${url}${url.includes('?') ? '&' : '?'}__vf_dedupe_auth=${requireAuth ? '1' : '0'}`;
  const mergedInit: RequestInit = { ...init };
  // Pass AbortSignal for request cancellation
  if (options?.signal) {
    mergedInit.signal = options.signal;
  }
  const response = await fetchWithRequestDedup(
    dedupeKeyUrl,
    mergedInit,
    (_input, requestInit) => authFetch(url, requestInit, { requireAuth, signal: options?.signal })
  );
  // Global 401 handler: on unauthorized, clear auth and redirect to login
  if (response.status === 401) {
    // Don't redirect for auth endpoints (e.g., sign-in, sign-up) to avoid loops
    const path = pathOrUrl.toLowerCase();
    if (!path.includes('/auth/') && !path.includes('/login') && !path.includes('/sign')) {
      handleGlobalUnauthorized();
    }
  }
  return response;
};

const requestPublic = async (
  pathOrUrl: string,
  init: RequestInit | undefined,
  options: ApiRequestOptions | undefined
): Promise<Response> => {
  const url = resolveApiUrl(pathOrUrl, options?.baseUrl);
  const mergedInit: RequestInit = { ...init };
  if (options?.signal) {
    mergedInit.signal = options.signal;
  }
  return fetchWithRequestDedup(url, mergedInit);
};

export const requestJson = async <T>(
  pathOrUrl: string,
  init?: RequestInit,
  options?: ApiRequestOptions
): Promise<T> => {
  const response = await request(pathOrUrl, init, options);
  return readJsonOrThrow<T>(response);
};

export const requestPublicJson = async <T>(
  pathOrUrl: string,
  init?: RequestInit,
  options?: ApiRequestOptions
): Promise<T> => {
  const response = await requestPublic(pathOrUrl, init, options);
  return readJsonOrThrow<T>(response);
};

export const requestBlob = async (
  pathOrUrl: string,
  init?: RequestInit,
  options?: ApiRequestOptions
): Promise<Blob> => {
  const response = await request(pathOrUrl, init, options);
  if (!response.ok) {
    throw await parseResponseError(response);
  }
  return response.blob();
};
