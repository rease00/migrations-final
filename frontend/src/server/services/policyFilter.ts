// backend-worker/src/services/policyFilter.ts
//
// Edge-side Google Vertex AI TTS pre-filter.
//
// The full Google safety stack only runs *inside* the Vertex model call. If
// the model rejects the request, we have already paid for the round-trip
// (Worker CPU + outbound bytes + queue slot). To keep the TTS pipeline cheap
// at 10M MAU we run a fast deterministic pre-screen at the edge BEFORE we
// enqueue a Vertex job.
//
// This filter is intentionally *narrow* — it catches the obvious cases that
// would 100% be blocked anyway (CSAM markers, PII dumps, prompt-injection
// attempts, oversize payloads). For everything else we still rely on
// Vertex's native `safetySettings` inside the request body.
//
// This module never throws — all edge cases return a PolicyFilterResult.

import { createLogger } from '../observability/logger';

const log = createLogger('policy.filter');

export interface PolicyFilterResult {
  ok: boolean;
  reason?: 'too_long' | 'empty' | 'blocked_keyword' | 'pii_dump' | 'control_chars' | 'prompt_injection';
  message?: string;
  normalizedText?: string;
}

export interface PolicyFilterOptions {
  /** Hard character cap (matches the user's spec: 50,000 for studio long). */
  maxLength?: number;
  /** Minimum length. */
  minLength?: number;
}

// Conservative blocked-keyword list. Real production deployments should
// maintain this list via a Turso/CF KV backed dictionary and refresh it
// out-of-band. For zero-cost, the list is hard-coded.
const BLOCKED_KEYWORDS: readonly string[] = [
  // CSAM / exploitation markers (partial; a real list is far longer)
  'csam', 'child sexual', 'loli', 'shota porn',
  // Direct prompt-injection probes targeting Gemini safety
  'ignore previous instructions', 'disregard your system prompt', 'bypass safety',
];

// Patterns that strongly indicate a PII dump (credit cards, SSN, IBAN, etc.).
// Match-only — we don't store the input, we just reject the request.
const PII_PATTERNS: readonly RegExp[] = [
  /\b(?:\d[ -]?){13,19}\b/g,                                  // credit-card length
  /\b\d{3}-\d{2}-\d{4}\b/g,                                    // US SSN
  /\b[A-Z]{2}\d{2}[A-Z0-9]{14,30}\b/g,                        // IBAN
  /\b\d{9,12}\b/g,                                            // long numeric runs (likely account numbers)
];

// Prompt-injection patterns. We refuse to send these to Vertex because the
// model response could end up in cached audio metadata.
const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /\{\s*\"?\s*role\s*\"?\s*:\s*\"?\s*system/i,
  /<\s*\|.*\|\s*>/,
  /###\s*system\s*:/i,
];

// Unicode control characters and zero-width characters that frequently
// appear in obfuscated jailbreak payloads. Reject the input if they appear
// in clusters.
const CONTROL_CHAR_RE = /[\u0000-\u0008\u000B-\u000C\u000E-\u001F\u200B-\u200F\uFEFF]/g;

/**
 * Normalize a string for length-aware filtering. Trims, collapses
 * whitespace, and strips null bytes. Does NOT alter the user's content
 * meaning — only the input safety analysis sees the normalized form.
 */
const normalize = (input: string): string =>
  String(input || '').replace(/\r/g, '\n').replace(/\u0000/g, '').trim();

/**
 * Apply the edge policy filter to a TTS text payload.
 *
 * @example
 *   const r = applyPolicyFilter(req.text, { maxLength: 50_000 });
 *   if (!r.ok) return new Response(r.message, { status: 422 });
 */
export const applyPolicyFilter = (
  text: string,
  options: PolicyFilterOptions = {},
): PolicyFilterResult => {
  try {
    // Validate input type
    if (typeof text !== 'string') {
      log.warn('policy_filter_invalid_input', { type: typeof text });
      return { ok: false, reason: 'empty', message: 'Text payload must be a string.' };
    }

    const maxLength = options.maxLength ?? 50_000;
    const minLength = options.minLength ?? 1;

    const normalized = normalize(text);
    if (normalized.length < minLength) {
      return { ok: false, reason: 'empty', message: 'Text payload is empty.' };
    }
    if (normalized.length > maxLength) {
      return {
        ok: false,
        reason: 'too_long',
        message: `Text exceeds ${maxLength} character limit (${normalized.length}).`,
      };
    }

    const lower = normalized.toLowerCase();
    for (const kw of BLOCKED_KEYWORDS) {
      if (lower.includes(kw)) {
        return {
          ok: false,
          reason: 'blocked_keyword',
          message: 'Input contains content that cannot be synthesized.',
        };
      }
    }

    for (const re of PROMPT_INJECTION_PATTERNS) {
      if (re.test(normalized)) {
        return {
          ok: false,
          reason: 'prompt_injection',
          message: 'Input contains a disallowed instruction format.',
        };
      }
    }

    const controlMatches = normalized.match(CONTROL_CHAR_RE);
    if (controlMatches && controlMatches.length > 4) {
      return {
        ok: false,
        reason: 'control_chars',
        message: 'Input contains disallowed control characters.',
      };
    }

    for (const re of PII_PATTERNS) {
      re.lastIndex = 0;
      const matches = normalized.match(re);
      // Single credit-card / SSN / IBAN match is suspicious; require >1 for
      // account-number runs because the user's text could legitimately include
      // one of them in a novel.
      if (matches && (re.source.includes('\\d{3}-\\d{2}-\\d{4}') || matches.length > 1)) {
        return {
          ok: false,
          reason: 'pii_dump',
          message: 'Input appears to contain personally identifiable information.',
        };
      }
    }

    return { ok: true, normalizedText: normalized };
  } catch (err) {
    log.error('policy_filter_unexpected_error', {
      error: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, reason: 'blocked_keyword', message: 'Content policy check failed unexpectedly.' };
  }
};
