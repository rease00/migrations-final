/**
 * Rate Limit Configuration — Single Source of Truth (SSOT)
 *
 * This file centralizes all rate limit definitions for the V-Flow AI platform.
 * It is used to generate the `rate_limiting` sections in `wrangler.jsonc` files
 * and to enforce limits in the Cloudflare Workers middleware (apiWrapper.ts).
 *
 * CANONICAL SOURCE: shared/rateLimitConfig.ts
 * Last Updated: 2026-06-14
 */

export interface RateLimitConfig {
  name: string;
  limit: number;
  period: number; // in seconds
  action: "block" | "challenge";
  description: string;
}

export const RATE_LIMITS: Record<string, RateLimitConfig> = {
  TTS_LIMITER: {
    name: "TTS_LIMITER",
    limit: 10,
    period: 60,
    action: "block",
    description: "Per-user rate limit for TTS generation (15 requests per minute). Keyed on userId in handler code.",
  },
  VOICE_CLONE_LIMITER: {
    name: "VOICE_CLONE_LIMITER",
    limit: 15,
    period: 60,
    action: "block",
    description: "Per-user rate limit for voice cloning (15 requests per minute). Keyed on userId in handler code.",
  },
  API_LIMITER: {
    name: "API_LIMITER",
    limit: 60,
    period: 60,
    action: "block",
    description: "Global API rate limiter for non-TTS/VC endpoints.",
  },
  ADMIN_LIMITER: {
    name: "ADMIN_LIMITER",
    limit: 30,
    period: 60,
    action: "block",
    description: "Admin API rate limiter — stricter to protect admin endpoints.",
  },
  AUTH_LIMITER: {
    name: "AUTH_LIMITER",
    limit: 5, // Standardized to 5 req/min across all apps (most restrictive)
    period: 60,
    action: "block",
    description: "Auth endpoints rate limiter (login, signup, password reset) — 5 req/min to prevent brute force.",
  },
  PUBLIC_LIMITER: {
    name: "PUBLIC_LIMITER",
    limit: 30,
    period: 60,
    action: "block",
    description: "Public (unauthenticated) endpoints rate limiter — prevents anonymous abuse.",
  },
};

/**
 * Helper to generate the wrangler.jsonc compatible JSON array
 */
export function getWranglerRateLimitingJson(): object[] {
  return Object.values(RATE_LIMITS).map((rl) => ({
    name: rl.name,
    type: "fixed_window",
    limit: rl.limit,
    period: rl.period,
    action: rl.action,
    description: rl.description,
  }));
}
