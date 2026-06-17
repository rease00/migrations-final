/**
 * Account Suspension & Security Alert HTML Email Templates
 *
 * Sent automatically when:
 * - Account is auto-suspended due to abuse score
 * - Account is auto-unsuspended after score decay
 * - Password is changed
 * - Email is changed
 * - Account is deleted
 */

import type { SecurityAlertData } from '../types';

const alertIcons: Record<string, string> = {
  auto_suspended: '🚫',
  auto_unsuspended: '✅',
  password_changed: '🔑',
  email_changed: '📧',
  account_deleted: '🗑️',
  consent_withdrawn: '🗣️',
};

const alertColors: Record<string, string> = {
  auto_suspended: '#dc2626',
  auto_unsuspended: '#059669',
  password_changed: '#d97706',
  email_changed: '#d97706',
  account_deleted: '#dc2626',
  consent_withdrawn: '#d97706',
};

const alertTitles: Record<string, string> = {
  auto_suspended: 'Account Suspended',
  auto_unsuspended: 'Account Reinstated',
  password_changed: 'Password Changed',
  email_changed: 'Email Address Changed',
  account_deleted: 'Account Deletion Confirmed',
  consent_withdrawn: 'Voice Clone Consent Withdrawn',
};

export function renderSecurityAlertEmail(data: SecurityAlertData): { subject: string; html: string } {
  const icon = alertIcons[data.alertType] || '🔔';
  const color = alertColors[data.alertType] || '#64748b';
  const title = alertTitles[data.alertType] || 'Security Alert';

  const subject = `[Security] ${title} — V-Flow AI`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Security Alert</title>
</head>
<body style="margin:0;padding:0;background-color:#0f1117;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Oxygen,Ubuntu,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0f1117;padding:24px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:#1a1d27;border-radius:12px;overflow:hidden;border:1px solid #2a2d3a;">
          <!-- Header -->
          <tr>
            <td style="padding:32px 32px 0 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td><span style="font-size:22px;font-weight:700;color:#e2e8f0;">V-Flow AI</span></td>
                  <td align="right"><span style="font-size:12px;color:#94a3b8;text-transform:uppercase;letter-spacing:1px;">Security</span></td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Alert Banner -->
          <tr>
            <td style="padding:16px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0f1117;border-radius:8px;padding:20px;border:1px solid ${color};">
                <tr>
                  <td align="center">
                    <span style="font-size:36px;">${icon}</span>
                    <h1 style="margin:10px 0 4px 0;font-size:20px;font-weight:600;color:${color};">${title}</h1>
                    <p style="margin:0;font-size:14px;color:#94a3b8;">${data.reason}</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Details -->
          <tr>
            <td style="padding:8px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:6px 0;"><span style="font-size:13px;color:#64748b;">Account</span></td>
                  <td align="right"><span style="font-size:13px;color:#e2e8f0;">${data.userEmail}</span></td>
                </tr>
                <tr>
                  <td style="padding:6px 0;"><span style="font-size:13px;color:#64748b;">Time</span></td>
                  <td align="right"><span style="font-size:13px;color:#e2e8f0;">${data.timestampFormatted}</span></td>
                </tr>
                ${data.details ? `
                <tr>
                  <td style="padding:6px 0;"><span style="font-size:13px;color:#64748b;">Details</span></td>
                  <td align="right"><span style="font-size:13px;color:#e2e8f0;">${data.details}</span></td>
                </tr>` : ''}
              </table>
            </td>
          </tr>

          <!-- What To Do -->
          <tr>
            <td style="padding:16px 32px 32px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0f1117;border-radius:8px;padding:16px 20px;border:1px solid #2a2d3a;">
                <tr>
                  <td>
                    <span style="font-size:13px;color:#fbbf24;font-weight:500;">
                      ${data.alertType === 'auto_suspended' ? '⚠️ What happened' :
                        data.alertType === 'password_changed' ? '🔒 Did you do this?' :
                        data.alertType === 'account_deleted' ? 'ℹ️ What to expect' :
                        'ℹ️ What this means'}
                    </span>
                    <p style="margin:6px 0 0 0;font-size:12px;color:#64748b;line-height:1.5;">
                      ${data.alertType === 'auto_suspended'
                        ? 'Your account was automatically suspended due to unusual activity detected by our security systems. If you believe this was a mistake, please contact us.'
                        : data.alertType === 'auto_unsuspended'
                        ? 'Your account has been automatically reinstated after the review period. All features should now be available.'
                        : data.alertType === 'password_changed'
                        ? 'If you did not change your password, please contact support immediately and secure your account.'
                        : data.alertType === 'email_changed'
                        ? 'If you did not change your email address, please contact support immediately.'
                        : data.alertType === 'account_deleted'
                        ? 'Your account deletion request has been processed. Your data will be fully removed within 30 days as required by law.'
                        : ''}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Action -->
          <tr>
            <td style="padding:8px 32px 32px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <table cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="background-color:#2563eb;border-radius:6px;padding:10px 24px;">
                          <a href="${data.supportUrl}" target="_blank" style="color:#ffffff;font-size:14px;font-weight:500;text-decoration:none;display:inline-block;">
                            Contact Support →
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Fine Print -->
          <tr>
            <td style="padding:0 32px 32px 32px;">
              <p style="margin:0;font-size:11px;color:#475569;text-align:center;line-height:1.6;">
                This is an automated security notification. For help, contact support@v-flow-ai.com.
              </p>
            </td>
          </tr>
        </table>

        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;padding:16px 0;">
          <tr>
            <td align="center" style="font-size:11px;color:#475569;">
              © ${new Date().getFullYear()} V-Flow AI. All rights reserved.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html };
}
