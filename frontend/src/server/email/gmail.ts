/**
 * Gmail API Email Transport
 *
 * Sends transactional emails via the Gmail API using a Google Cloud
 * service account with domain-wide delegation.
 *
 * This is a FREE alternative to Resend/SendGrid — since you already
 * pay for Google Workspace, the Gmail API costs nothing extra.
 *
 * Setup:
 *  1. Google Cloud Console → Enable Gmail API
 *  2. Create Service Account → Enable domain-wide delegation
 *  3. Google Admin Console → Authorize service account client ID
 *  4. Add secrets: GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
 *
 * Environment variables:
 *   GOOGLE_SERVICE_ACCOUNT_EMAIL       — Service account email (e.g., sa@project.iam.gserviceaccount.com)
 *   GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY — Private key in PEM format
 */

import type { EmailPayload, EmailResult } from './types';
import { createLogger } from '../observability/logger';

const log = createLogger('email.gmail');
const GMAIL_API_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPES = 'https://www.googleapis.com/auth/gmail.send';

/** Base64-urlencode without padding. */
function b64Url(s: string): string {
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Get a Gmail API access token using a service account JWT grant.
 * Uses crypto.subtle (available in Cloudflare Workers).
 */
async function getGmailAccessToken(): Promise<string> {
  const saEmail = String(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '').trim();
  const saKeyRaw = String(process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || '').trim();
  const saKey = saKeyRaw.replace(/\\n/g, '\n');

  if (!saEmail || !saKey) {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY must be set');
  }

  // Build JWT assertion
  const header = { alg: 'RS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const claim = {
    iss: saEmail,
    scope: SCOPES,
    aud: TOKEN_URL,
    exp: now + 3600,
    iat: now,
  };

  const payload = `${b64Url(JSON.stringify(header))}.${b64Url(JSON.stringify(claim))}`;

  // Sign with RSA-SHA256 using Web Crypto API
  // PEM must be converted to DER binary (strip header/footer, base64-decode)
  const pemBody = saKey
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const derBytes = Uint8Array.from(atob(pemBody), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    'pkcs8',
    derBytes,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const enc = new TextEncoder();
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(payload));
  const sigArr = new Uint8Array(sig);
  const sigStr = String.fromCharCode(...sigArr);
  const jwt = `${payload}.${b64Url(sigStr)}`;

  // Exchange JWT for access token
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Gmail token error (${res.status}): ${body}`);
  }

  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Gmail token response missing access_token');
  }

  return data.access_token;
}

/**
 * Send an email via the Gmail API.
 * Returns a result with success status — never throws.
 */
export async function sendViaGmail(payload: EmailPayload): Promise<EmailResult> {
  try {
    const token = await getGmailAccessToken();

    // Build RFC 2822 email message
    const emailLines = [
      `From: V-Flow AI <noreply@v-flow-ai.com>`,
      `To: ${payload.to}`,
      `Subject: ${payload.subject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=utf-8',
      '',
      payload.html,
    ];
    const email = emailLines.join('\r\n');
    const raw = b64Url(email);

    const res = await fetch(GMAIL_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Gmail API error (${res.status}): ${errBody}`);
    }

    const body = (await res.json()) as { id?: string };
    return {
      success: true,
      id: body.id || 'gmail_sent',
      category: payload.category,
      to: payload.to,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log.error('gmail_failed', {
      category: payload.category,
      to: payload.to,
      error: msg,
    });
    return {
      success: false,
      error: msg,
      category: payload.category,
      to: payload.to,
    };
  }
}
