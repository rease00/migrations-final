/**
 * Single source of truth for all legacy URL redirects.
 * All apps import from here. Update this file to add/remove redirects.
 */
export interface RedirectRule {
  from: string;
  to: string;
  type: 'prefix' | 'exact' | 'wildcard';
  status: 301 | 302;
}

/**
 * Legacy application redirects — routes that have been removed or moved.
 * Points users to /upcoming-soon (which explains the feature is coming back).
 */
export const LEGACY_REDIRECTS: RedirectRule[] = [
  { from: '/library',          to: '/upcoming-soon', type: 'exact',    status: 301 },
  { from: '/library/*',        to: '/upcoming-soon', type: 'wildcard', status: 301 },
  { from: '/reader',           to: '/upcoming-soon', type: 'prefix',   status: 301 },
  { from: '/reader/*',         to: '/upcoming-soon', type: 'wildcard', status: 301 },
  { from: '/novel',            to: '/upcoming-soon', type: 'prefix',   status: 301 },
  { from: '/novel/*',          to: '/upcoming-soon', type: 'wildcard', status: 301 },
  { from: '/token',            to: '/upcoming-soon', type: 'prefix',   status: 301 },
  { from: '/token/*',          to: '/upcoming-soon', type: 'wildcard', status: 301 },
  { from: '/app/reader',       to: '/upcoming-soon', type: 'exact',    status: 301 },
  { from: '/app/novel',        to: '/upcoming-soon', type: 'exact',    status: 301 },
];

/**
 * Validate that no redirect creates a loop.
 * Run this in CI/CD.
 */
export function validateRedirects(rules: RedirectRule[]): string[] {
  const errors: string[] = [];
  for (const rule of rules) {
    if (rule.to === rule.from) {
      errors.push(`Redirect loop: ${rule.from} → ${rule.to}`);
    }
  }
  return errors;
}
