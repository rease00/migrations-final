/**
 * Email Service Configuration
 *
 * Single source of truth for email sending configuration.
 * All values read from environment variables with sensible defaults.
 */

export interface EmailConfig {
  /** Resend API key — required for sending. */
  resendApiKey: string;
  /** "From" email address shown to recipients. */
  fromEmail: string;
  /** "From" display name. */
  fromName: string;
  /** Reply-to address. */
  replyTo: string;
  /** Admin notification email (your inbox for alerts). */
  adminEmail: string;
  /** Whether email sending is enabled (disable for dev/testing). */
  enabled: boolean;
  /** Whether to log emails instead of sending (dev mode). */
  dryRun: boolean;
}

/**
 * Read email configuration from environment.
 * All config can be overridden via env vars for different deployments.
 */
export function getEmailConfig(env?: Record<string, string | undefined>): EmailConfig {
  const e = env || (typeof process !== 'undefined' ? process.env : {}) as Record<string, string | undefined>;

  return {
    resendApiKey: String(e.RESEND_API_KEY || '').trim(),
    fromEmail: String(e.EMAIL_FROM || 'noreply@v-flow-ai.com').trim(),
    fromName: String(e.EMAIL_FROM_NAME || 'V-Flow AI').trim(),
    replyTo: String(e.EMAIL_REPLY_TO || 'support@v-flow-ai.com').trim(),
    adminEmail: String(e.EMAIL_ADMIN || 'admin@v-flow-ai.com').trim(),
    enabled: e.EMAIL_ENABLED !== 'false' && e.NODE_ENV !== 'test',
    dryRun: e.EMAIL_DRY_RUN === 'true' || e.NODE_ENV === 'test',
  };
}

/**
 * Build the canonical "From" header string.
 * Example: "V-Flow AI <noreply@v-flow-ai.com>"
 */
export function buildFromHeader(config: EmailConfig): string {
  return `${config.fromName} <${config.fromEmail}>`;
}
