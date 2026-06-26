/**
 * Email Service — Gmail API Wrapper
 *
 * Sends transactional emails via the Gmail API using a Google Cloud
 * service account with domain-wide delegation (free with Google Workspace).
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
 *   EMAIL_FROM              — "From" address (default: noreply@v-flow-ai.com)
 *   EMAIL_FROM_NAME         — Display name (default: V-Flow AI)
 *   EMAIL_REPLY_TO          — Reply-to address
 *   EMAIL_ADMIN             — Admin alert recipient (your inbox)
 *   EMAIL_ENABLED           — Set to "false" to disable (default: true)
 *   EMAIL_DRY_RUN           — Set to "true" to log without sending
 *   GOOGLE_SERVICE_ACCOUNT_EMAIL       — Required for Gmail API
 *   GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY — Required for Gmail API
 */

import type { EmailPayload, EmailResult } from './types';
import { getEmailConfig } from './config';
import { createLogger } from '../observability/logger';

const log = createLogger('email.service');

/**
 * Send a single email via Gmail API.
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

  // Send via Gmail API (free — uses Google Workspace service account)
  const { sendViaGmail } = await import('./gmail');
  return sendViaGmail(payload);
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
