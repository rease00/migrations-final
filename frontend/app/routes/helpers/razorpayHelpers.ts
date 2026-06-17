import { asString, asLower, currentIso } from "./billingHelpers";

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

/**
 * Get the env bindings object, preferring the explicit `env` parameter over
 * `process.env` (which is NOT available in Cloudflare Workers).
 * All secret readers MUST use this helper so they work in both
 * Workers (via ctx.env bindings) and Node.js (via process.env for tests).
 */
function resolveEnv(env?: Record<string, string | undefined>): Record<string, string | undefined> {
  return env || (typeof process !== 'undefined' ? (process.env as Record<string, string | undefined>) : {});
}

export function razorpayKeyId(env?: Record<string, string | undefined>): string {
  const e = resolveEnv(env);
  const k = String(e.RAZORPAY_KEY_ID || '').trim();
  if (!k) throw new Error("RAZORPAY_KEY_ID is missing. Set RAZORPAY_KEY_ID in your environment.");
  return k;
}

export function razorpayKeySecret(env?: Record<string, string | undefined>): string {
  const e = resolveEnv(env);
  const k = String(e.RAZORPAY_KEY_SECRET || '').trim();
  if (!k) throw new Error("RAZORPAY_KEY_SECRET is missing");
  return k;
}

export function razorpayWebhookSecret(env?: Record<string, string | undefined>): string {
  const e = resolveEnv(env);
  return String(e.RAZORPAY_WEBHOOK_SECRET || '').trim();
}

/** Razorpay API call with basic auth */
export async function razorpayReq<T>(
  method: string,
  path: string,
  body?: Record<string, unknown>,
  env?: Record<string, string | undefined>,
): Promise<T> {
  const key = razorpayKeyId(env);
  const secret = razorpayKeySecret(env);
  const auth = btoa(`${key}:${secret}`);

  const headers: Record<string, string> = {
    Authorization: `Basic ${auth}`,
    "Content-Type": "application/json",
  };

  const res = await fetch(`${RAZORPAY_API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      asString((data as { error?: { description?: string } })?.error?.description) ||
        `Razorpay API error (${res.status})`
    );
  }
  return data as T;
}

/** Verify Razorpay webhook signature */
export async function verifyRazorpaySignature(
  body: string,
  signature: string,
  secret: string
): Promise<boolean> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const sigBin = hexToBytes(signature);
  return crypto.subtle.verify("HMAC", key, sigBin, enc.encode(body));
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
  }
  return bytes;
}
