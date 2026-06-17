/**
 * V-Flow AI — Document Templates Barrel Export
 *
 * All document render functions exported from a single entry point.
 * Import anywhere in the server:
 *   import { renderInvoiceDocument } from '@/server/documents';
 */

export { renderBrandedDocument } from './brandLayout';
export type { BrandedDocumentOptions } from './brandLayout';

export {
  renderTermsOfService,
  renderPrivacyPolicy,
  renderAcceptableUsePolicy,
  renderCookiePolicy,
  renderBillingRefundPolicy,
  renderCopyrightPolicy,
  renderAllLegalDocuments,
} from './legalDocuments';

export { renderConsentDocument } from './consentDocument';
export type { ConsentDocumentData } from './consentDocument';

export { renderInvoiceDocument } from './invoiceDocument';
export type { InvoiceData, InvoiceLineItem } from './invoiceDocument';

export { renderWelcomeDocument } from './welcomeDocument';
export type { WelcomeDocumentData } from './welcomeDocument';
