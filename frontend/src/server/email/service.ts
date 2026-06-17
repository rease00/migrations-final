/**
 * Email Service — Resend API Wrapper
 *
 * Sends transactional emails via Resend (resend.com).
 * Works in Cloudflare Workers, Node.js, and edge runtimes.
 *
 * Usage:
 *   const result = await sendEmail({
 *     to: 'user@example.com',
 *     subject: 'Your Receipt',
 *     html: '<h1>Receipt</h1>...',
 *     category: 'billing:receipt',
 *     uid: 'user_abc123',
 *   });
 *
 * Never throws — always returns a result. Failed sends are logged and
 * returned gracefully.
 *
 * Environment variables:
 *   RESEND_API_KEY      — Required. Get from https://resend.com/api-keys
 *   EMAIL_FROM          — "From" address (default: noreply@v-flow-ai.com)
 *   EMAIL_FROM_NAME     — Display name (default: V-Flow AI)
 *   EMAIL_REPLY_TO      — Reply-to address
 *   EMAIL_ADMIN         — Admin alert recipient (your inbox)
 *   EMAIL_ENABLED       — Set to "false" to disable (default: true)
 *   EMAIL_DRY_RUN       — Set to "true" to log without sending
 */

import type { EmailPayload, EmailResult } from './types';
import { getEmailConfig, buildFromHeader } from './config';
import { createLogger } from '../observability/logger';

const log = createLogger('email.service');
const RESEND_API_URL = 'https://api.resend.com/emails';
const EMAIL_MAX_RETRIES = 2;

/**
 * Send a single email via Resend API with retry support.
 * Returns a result object with success status and error details.
 * Never throws — always returns a result.
 */
export async function sendEmail(
  payload: EmailPayload,
  env?: Record<string, string | undefined>,
): Promise<EmailResult> {
  const config = getEmailConfig(env);

  // If not enabled, log and return
  if (!config.enabled) {
    log.info('email_disabled', { category: payload.category, to: payload.to, subject: payload.subject });
    return { success: false, error: 'Email disabled', category: payload.category, to: payload.to };
  }

  // Dry run mode
  if (config.dryRun) {
    log.info('email_dry_run', { category: payload.category, to: payload.to, subject: payload.subject });
    return { success: true, id: 'dry_run', category: payload.category, to: payload.to };
  }

  // If no Resend key, fall back to Gmail API (free — uses Google Workspace)
  if (!config.resendApiKey) {
    const { sendViaGmail } = await import('./gmail');
    return sendViaGmail(payload);
  }

  // Attempt with retries
  let lastError: string | undefined;
  for (let attempt = 1; attempt <= EMAIL_MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(RESEND_API_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: buildFromHeader(config),
          to: [payload.to],
          reply_to: config.replyTo,
          subject: payload.subject,
          html: payload.html,
          text: payload.text || undefined,
          tags: [
            { name: 'category', value: payload.category },
            ...(payload.uid ? [{ name: 'uid', value: payload.uid }] : []),
          ],
        }),
      });

      const body = await response.json().catch(() => ({})) as { id?: string; error?: string; message?: string };
      const errorMsg = (body as Record<string, unknown>)?.error || (body as Record<string, unknown>)?.message || '';

      if (!response.ok) {
        lastError = `Resend API error (${response.status}): ${errorMsg}`;
        log.warn('email_failed_attempt', {
          category: payload.category,
          to: payload.to,
          attempt,
          maxRetries: EMAIL_MAX_RETRIES,
          error: lastError,
        });
        if (attempt < EMAIL_MAX_RETRIES) {
          // Brief delay before retry
          await new Promise((r) => setTimeout(r, 500 * attempt));
        }
        continue;
      }

      log.info('email_sent', {
        category: payload.category,
        to: payload.to,
        emailId: body.id || 'unknown',
      });
      return {
        success: true,
        id: body.id,
        category: payload.category,
        to: payload.to,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      log.warn('email_failed_attempt', {
        category: payload.category,
        to: payload.to,
        attempt,
        maxRetries: EMAIL_MAX_RETRIES,
        error: lastError,
      });
      if (attempt < EMAIL_MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, 500 * attempt));
      }
    }
  }

  log.error('email_failed_exhausted', {
    category: payload.category,
    to: payload.to,
    error: lastError,
  });
  return { success: false, error: lastError || 'Unknown email error', category: payload.category, to: payload.to };
}

/**
 * Send multiple emails sequentially.
 * All send attempts are independent — one failure doesn't affect others.
 */
export async function sendEmails(
  payloads: EmailPayload[],
  env?: Record<string, string | undefined>,
): Promise<EmailResult[]> {
  return Promise.all(payloads.map((p) => sendEmail(p, env)));
}

/**
 * Send an admin alert to the configured admin email.
 * Use for abuse detections, system errors, payment anomalies.
 */
export async function sendAdminAlert(
  subject: string,
  html: string,
  env?: Record<string, string | undefined>,
): Promise<EmailResult> {
  const config = getEmailConfig(env);
  return sendEmail({
    to: config.adminEmail,
    subject: `[V-Flow Alert] ${subject}`,
    html,
    category: 'security:email_changed', // Admin alert — uses security category for routing
    text: html.replace(/<[^>]*>/g, ''),
  }, env);
}
