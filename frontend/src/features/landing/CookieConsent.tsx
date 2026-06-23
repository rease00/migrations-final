/**
 * CookieConsent — GDPR-compliant cookie consent banner.
 *
 * Shows on first visit (or after consent expires). Stores consent
 * choice in localStorage under `vf_cookie_consent`.
 *
 * Usage:
 *   import { CookieConsent } from '@/features/landing/CookieConsent';
 *   <CookieConsent />
 *
 * CSS: imported automatically from CookieConsent.css
 */
import { useState, useEffect, useCallback } from 'react';
import './CookieConsent.css';

const CONSENT_KEY = 'vf_cookie_consent';
const CONSENT_EXPIRY_DAYS = 365;

type ConsentChoice = 'accepted' | 'declined' | null;

function getStoredConsent(): ConsentChoice {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (raw === 'accepted' || raw === 'declined') return raw;
    // Check expiry
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.expiresAt && Date.now() < parsed.expiresAt) {
        return parsed.choice;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function storeConsent(choice: ConsentChoice): void {
  try {
    const expiresAt = Date.now() + CONSENT_EXPIRY_DAYS * 86_400_000;
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice, expiresAt }));
  } catch {
    // localStorage unavailable — silently fail
  }
}

/**
 * Determine whether analytics/tracking cookies should be allowed
 * based on stored consent.
 */
export function areCookiesAccepted(): boolean {
  return getStoredConsent() === 'accepted';
}

/**
 * CookieConsent Banner Component
 *
 * Renders a fixed-bottom banner with Accept/Decline buttons.
 * Persists the user's choice in localStorage.
 */
export function CookieConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Only show if no consent stored yet
    const existing = getStoredConsent();
    if (!existing) {
      // Small delay to avoid layout jank on initial load
      const timer = setTimeout(() => setVisible(true), 800);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleAccept = useCallback(() => {
    storeConsent('accepted');
    setVisible(false);
  }, []);

  const handleDecline = useCallback(() => {
    storeConsent('declined');
    setVisible(false);
  }, []);

  if (!visible) return null;

  return (
    <div
      className={`cookie-consent ${visible ? 'cookie-consent--visible' : ''}`}
      role="dialog"
      aria-label="Cookie consent"
      aria-describedby="cookie-consent-text"
    >
      <div className="cookie-consent__inner">
        <p id="cookie-consent-text" className="cookie-consent__text">
          We use cookies to improve your experience and measure site performance.
          By clicking &quot;Accept&quot;, you consent to analytics cookies.
          See our{' '}
          <a
            href="/legal/privacy"
            className="cookie-consent__link"
            target="_blank"
            rel="noopener noreferrer"
          >
            Privacy Policy
          </a>{' '}
          for details.
        </p>
        <div className="cookie-consent__actions">
          <button
            type="button"
            className="cookie-consent__btn cookie-consent__btn--accept"
            onClick={handleAccept}
          >
            Accept
          </button>
          <button
            type="button"
            className="cookie-consent__btn cookie-consent__btn--decline"
            onClick={handleDecline}
          >
            Decline
          </button>
        </div>
      </div>
    </div>
  );
}
