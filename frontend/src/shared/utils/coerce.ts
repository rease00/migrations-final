/**
 * Shared type coercion helpers — SINGLE SOURCE OF TRUTH.
 *
 * Previously duplicated across 4-8 files with inconsistent signatures.
 * All consumers should import from here.
 */

/** Coerce to string with optional fallback. */
export function asString(value: unknown, fallback = ""): string {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

/** Coerce to lowercase string. */
export function asLower(value: unknown, fallback = ""): string {
  return asString(value, fallback).toLowerCase();
}

/** Coerce to uppercase string. */
export function asUpper(value: unknown, fallback = ""): string {
  return asString(value, fallback).toUpperCase();
}

/** Coerce to number with optional fallback. Returns fallback for NaN/Infinity. */
export function asNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Coerce to positive integer. */
export function asPositiveInt(value: unknown, fallback = 0): number {
  const n = asNumber(value, fallback);
  return Math.max(0, Math.round(n));
}

/** Coerce to positive number (floats allowed). */
export function asPositiveNumber(value: unknown, fallback = 0): number {
  const n = asNumber(value, fallback);
  return Math.max(0, n);
}

/** Coerce to boolean. */
export function asBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    return ["1", "true", "yes", "on", "y"].includes(value.toLowerCase());
  }
  if (typeof value === "number") return value !== 0;
  return fallback;
}

/** Current ISO timestamp string. */
export function currentIso(): string {
  return new Date().toISOString();
}

/** Current timestamp in ms. */
export function nowMs(): number {
  return Date.now();
}

/** Random ID (crypto-safe). */
export function randomId(length = 16): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < length; i++) {
    result += chars[bytes[i]! % chars.length];
  }
  return result;
}
