/**
 * Email Service Types
 *
 * Central type definitions for the automated email notification system.
 * All email sending flows through a single Gmail API wrapper (Google Workspace).
 */

/** Supported email categories — used for routing, preferences, and logging. */
export type EmailCategory =
  | 'billing:receipt'
  | 'billing:payment_confirmation'
  | 'billing:payment_failed'
  | 'billing:subscription_cancelled'
  | 'billing:refund_notification'
  | 'consent:voice_clone'
  | 'consent:voice_clone_withdrawn'
  | 'legal:tos_accepted'
  | 'legal:tos_updated'
  | 'account:suspended'
  | 'account:unsuspended'
  | 'account:deleted'
  | 'account:password_changed'
  | 'security:email_changed'
  | 'notification:monthly_usage';

/** A single email to be sent. */
export interface EmailPayload {
  /** Recipient email address. */
  to: string;
  /** Email subject line. */
  subject: string;
  /** HTML body content (fully rendered template). */
  html: string;
  /** Category for filtering and logging. */
  category: EmailCategory;
  /** Optional user ID for audit trail. */
  uid?: string;
  /** Optional — plain text fallback. Auto-generated if not provided. */
  text?: string;
}

/** Result of an email send attempt. */
export interface EmailResult {
  success: boolean;
  id?: string;
  error?: string;
  category: EmailCategory;
  to: string;
}

/** Receipt data for HTML template rendering. */
export interface ReceiptData {
  receiptId: string;
  uid: string;
  userEmail: string;
  userName: string;
  planName: string;
  amount: number;
  currency: string;
  amountFormatted: string;
  paymentMethod: string;
  paymentGateway: string;
  status: 'completed' | 'pending' | 'failed' | 'refunded';
  createdAt: string;
  createdAtFormatted: string;
  /** Line items if available. */
  items?: Array<{ description: string; amount: number; quantity?: number }>;
  /** Billing period for subscriptions. */
  periodStart?: string;
  periodEnd?: string;
  /** Company info for the receipt header. */
  companyName?: string;
  companyAddress?: string;
  companyEmail?: string;
  companyGst?: string;
  /** Download URL for the receipt in the app. */
  receiptUrl?: string;
}

/** Voice clone consent data for HTML template. */
export interface ConsentData {
  consentId: string;
  uid: string;
  userEmail: string;
  userName: string;
  consentText: string;
  consentVersion: string;
  audioContentType: string;
  audioSampleHash: string;
  consentedAt: string;
  consentedAtFormatted: string;
  ipAddress: string;
  /** URL to withdraw consent. */
  withdrawUrl: string;
  /** URL to view/download consent record. */
  consentUrl: string;
}

/** ToS acceptance data for HTML template. */
export interface TosAcceptanceData {
  uid: string;
  userEmail: string;
  userName: string;
  tosVersion: string;
  privacyVersion: string;
  acceptedAt: string;
  acceptedAtFormatted: string;
  ipAddress: string;
  /** URL to view current terms. */
  termsUrl: string;
  /** URL to view privacy policy. */
  privacyUrl: string;
}

/** Payment confirmation data for HTML template. */
export interface PaymentConfirmationData {
  transactionId: string;
  uid: string;
  userEmail: string;
  userName: string;
  amount: number;
  currency: string;
  amountFormatted: string;
  paymentMethod: string;
  paymentGateway: string;
  status: 'completed' | 'pending' | 'failed' | 'refunded';
  createdAt: string;
  createdAtFormatted: string;
  /** What was purchased (e.g., "Pro Monthly", "10,000 VF Token Pack"). */
  description: string;
  /** New wallet balance after transaction. */
  newBalance?: number;
  /** Download URL for receipt in app. */
  receiptUrl?: string;
}

/** Suspension/security alert data. */
export interface SecurityAlertData {
  uid: string;
  userEmail: string;
  userName: string;
  alertType: 'auto_suspended' | 'auto_unsuspended' | 'password_changed' | 'email_changed' | 'account_deleted' | 'consent_withdrawn';
  reason: string;
  details?: string;
  timestamp: string;
  timestampFormatted: string;
  /** Support/contact URL. */
  supportUrl: string;
}
