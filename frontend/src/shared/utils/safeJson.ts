/**
 * Safely parse a JSON string with a fallback value.
 * Prevents Worker crashes from malformed KV data, localStorage, or API responses.
 *
 * Supports optional Zod schema validation — pass a Zod schema as the third
 * argument to validate the parsed shape before returning. If validation fails,
 * logs the error and returns the fallback.
 *
 * @example
 *   // Basic usage
 *   const val = safeJsonParse(raw, { x: 0 });
 *
 *   // With Zod validation
 *   const profile = safeJsonParse(raw, defaultProfile, profileSchema);
 *
 *   // With type assertion (T | null)
 *   const data = safeJsonParse<T | null>(raw, null);
 */
export function safeJsonParse<T>(
  json: string | null | undefined,
  fallback: T,
  schema?: { parse: (data: unknown) => T },
): T {
  if (!json) return fallback;
  try {
    const parsed: unknown = JSON.parse(json);
    if (schema) {
      return schema.parse(parsed);
    }
    return parsed as T;
  } catch (err) {
    const msg = `[safeJsonParse] Failed to parse JSON: ${err instanceof Error ? err.message : String(err)}`;
    if (typeof console !== 'undefined' && console.warn) {
      console.warn(msg);
    }
    return fallback;
  }
}
