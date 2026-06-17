/**
 * Standardized API response envelope.
 *
 * Before this module, every handler built its own Response object with
 * ad-hoc shapes: some returned `{ ok: true, data }`, others returned
 * `{ error }` with no `ok` field, and error status codes were
 * inconsistent. This module provides a single set of response helpers
 * that enforce a consistent envelope across all API routes.
 *
 * Usage:
 *   import { respond, respondError } from '~/server/middleware/response';
 *
 *   // Success
 *   return respond({ items: [...] });
 *   return respondCreated({ id: 'abc' });
 *   return respondNoContent();
 *
 *   // Error
 *   return respondError('Not found', 404);
 *   return respondError('Validation failed', 400, { field: 'email', issue: 'invalid' });
 */

export enum ErrorCode {
  VALIDATION_ERROR = "VALIDATION_ERROR",
  AUTH_ERROR = "AUTH_ERROR",
  RATE_LIMIT = "RATE_LIMIT",
  TTS_PROVIDER_ERROR = "TTS_PROVIDER_ERROR",
  NOT_FOUND = "NOT_FOUND",
  INTERNAL_ERROR = "INTERNAL_ERROR",
  PAYMENT_REQUIRED = "PAYMENT_REQUIRED",
  CONFLICT = "CONFLICT",
  CONTENT_TOO_LARGE = "CONTENT_TOO_LARGE",
  UNSUPPORTED_MEDIA_TYPE = "UNSUPPORTED_MEDIA_TYPE",
  ACCESS_DENIED = "ACCESS_DENIED",
}

export interface ApiResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
  errorCode?: ErrorCode;
  details?: Record<string, unknown>;
  meta?: { page?: number; pageSize?: number; total?: number };
}

/**
 * 200 OK — Standard success response.
 */
export function respond<T>(data: T, status = 200): Response {
  return Response.json({ ok: true, data } satisfies ApiResponse<T>, { status });
}

/**
 * 4xx/5xx — Standard error response.
 */
export function respondError(
  error: string,
  status = 400,
  details?: Record<string, unknown>,
  errorCode?: ErrorCode,
): Response {
  return Response.json({ ok: false, error, details, errorCode } satisfies ApiResponse, { status });
}

/**
 * 201 Created — Resource created successfully.
 */
export function respondCreated<T>(data: T): Response {
  return respond(data, 201);
}

/**
 * 204 No Content — Success with no response body.
 */
export function respondNoContent(): Response {
  return new Response(null, { status: 204 });
}
