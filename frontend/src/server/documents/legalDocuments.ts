/**
 * V-Flow AI — Legal Document Templates
 *
 * Renders all 6 legal documents (Terms, Privacy, Acceptable Use, Cookies,
 * Billing & Refunds, Copyright) as branded standalone HTML documents using
 * the shared `renderBrandedDocument` layout.
 *
 * Each function returns { subject, html } for direct email sending or
 * browser rendering.
 */

import {
  getLegalDocuments,
  type LegalDocument,
} from '../../features/legal/legalContent';
import { renderBrandedDocument } from './brandLayout';

// ── Shared section renderer ──────────────────────────────────────────────
function renderSections(sections: LegalDocument['sections']): string {
  return sections
    .map(
      (s) => `
<h2>${escapeHtml(s.heading)}</h2>
${s.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')}`,
    )
    .join('\n');
}

/** Find a legal document by its `id`. Throws if missing. */
function findDoc(id: LegalDocument['id']): LegalDocument {
  const doc = getLegalDocuments().find((d) => d.id === id);
  if (!doc) throw new Error(`Legal document "${id}" not found`);
  return doc;
}

// ── Individual document renders ──────────────────────────────────────────

export function renderTermsOfService(): { subject: string; html: string } {
  const doc = findDoc('terms');
  const body = `
<p><strong>Last updated:</strong> ${escapeHtml(doc.lastUpdated)}</p>
${renderSections(doc.sections)}
<hr />
<p style="font-size:13px;color:#64748b;">
  For questions about these terms, contact
  <a href="mailto:support@v-flow-ai.com">support@v-flow-ai.com</a>.
</p>`;

  return {
    subject: 'Terms of Service — V-Flow AI',
    html: renderBrandedDocument({
      title: doc.title,
      subtitle: doc.description,
      body,
    }),
  };
}

export function renderPrivacyPolicy(): { subject: string; html: string } {
  const doc = findDoc('privacy');
  const body = `
<p><strong>Last updated:</strong> ${escapeHtml(doc.lastUpdated)}</p>
${renderSections(doc.sections)}
<hr />
<p style="font-size:13px;color:#64748b;">
  For privacy-related requests:
  <a href="mailto:support@v-flow-ai.com">support@v-flow-ai.com</a>
  &nbsp;|&nbsp;
  Legal escalation:
  <a href="mailto:support@v-flow-ai.com">support@v-flow-ai.com</a>
</p>`;

  return {
    subject: 'Privacy Policy — V-Flow AI',
    html: renderBrandedDocument({
      title: doc.title,
      subtitle: doc.description,
      body,
    }),
  };
}

export function renderAcceptableUsePolicy(): { subject: string; html: string } {
  const doc = findDoc('acceptable-use');
  const body = `
<p><strong>Last updated:</strong> ${escapeHtml(doc.lastUpdated)}</p>
${renderSections(doc.sections)}
<hr />
<p style="font-size:13px;color:#64748b;">
  To report a violation: <a href="mailto:support@v-flow-ai.com">support@v-flow-ai.com</a>
</p>`;

  return {
    subject: 'Acceptable Use Policy — V-Flow AI',
    html: renderBrandedDocument({
      title: doc.title,
      subtitle: doc.description,
      body,
    }),
  };
}

export function renderCookiePolicy(): { subject: string; html: string } {
  const doc = findDoc('cookies');
  const body = `
<p><strong>Last updated:</strong> ${escapeHtml(doc.lastUpdated)}</p>
${renderSections(doc.sections)}
<hr />
<p style="font-size:13px;color:#64748b;">
  For cookie and tracking questions:
  <a href="mailto:support@v-flow-ai.com">support@v-flow-ai.com</a>
</p>`;

  return {
    subject: 'Cookie Policy — V-Flow AI',
    html: renderBrandedDocument({
      title: doc.title,
      subtitle: doc.description,
      body,
    }),
  };
}

export function renderBillingRefundPolicy(): { subject: string; html: string } {
  const doc = findDoc('billing-refunds');
  const body = `
<p><strong>Last updated:</strong> ${escapeHtml(doc.lastUpdated)}</p>
${renderSections(doc.sections)}
<hr />
<p style="font-size:13px;color:#64748b;">
  Billing support: <a href="mailto:support@v-flow-ai.com">support@v-flow-ai.com</a>
  &nbsp;|&nbsp;
  Billing escalations: <a href="mailto:support@v-flow-ai.com">support@v-flow-ai.com</a>
</p>`;

  return {
    subject: 'Billing & Refund Policy — V-Flow AI',
    html: renderBrandedDocument({
      title: doc.title,
      subtitle: doc.description,
      body,
    }),
  };
}

export function renderCopyrightPolicy(): { subject: string; html: string } {
  const doc = findDoc('copyright');
  const body = `
<p><strong>Last updated:</strong> ${escapeHtml(doc.lastUpdated)}</p>
${renderSections(doc.sections)}
<hr />
<p style="font-size:13px;color:#64748b;">
  DMCA / takedown requests: <a href="mailto:support@v-flow-ai.com">support@v-flow-ai.com</a>
</p>`;

  return {
    subject: 'Copyright & IP Notice — V-Flow AI',
    html: renderBrandedDocument({
      title: doc.title,
      subtitle: doc.description,
      body,
    }),
  };
}

// ── Bulk render ──────────────────────────────────────────────────────────

export function renderAllLegalDocuments(): { subject: string; html: string } {
  const all = getLegalDocuments();

  const body = all
    .map(
      (doc) => `
<h2>${escapeHtml(doc.title)}</h2>
<p><em>${escapeHtml(doc.description)}</em></p>
<p style="font-size:13px;color:#64748b;">Last updated: ${escapeHtml(doc.lastUpdated)}</p>
${renderSections(doc.sections)}
<hr />`,
    )
    .join('\n');

  return {
    subject: 'V-Flow AI — All Legal Documents',
    html: renderBrandedDocument({
      title: 'Legal Documents',
      subtitle: 'Complete collection of V-Flow AI legal policies and notices.',
      body,
      showDownloadButton: true,
    }),
  };
}

// ── Helper (local; no ambiguity with brandLayout's version) ──────────────
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
