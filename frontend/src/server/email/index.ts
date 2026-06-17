/**
 * Email System Barrel Export
 */
export { sendEmail, sendEmails, sendAdminAlert } from './service';
export { sendViaGmail } from './gmail';
export { getEmailConfig } from './config';
export * from './types';
export * from './templates';
