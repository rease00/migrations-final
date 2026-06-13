/**
 * Safely parse a JSON string with a fallback value.
 * Prevents Worker crashes from malformed KV data, localStorage, or API responses.
 */
export function safeJsonParse<T>(json: string | null | undefined, fallback: T): T {
  if (!json) return fallback;
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}
