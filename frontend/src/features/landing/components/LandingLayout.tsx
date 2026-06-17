/**
 * Landing Page Layout (SSR-optimized)
 *
 * Wraps all public-facing pages with SEO-optimized HTML structure:
 *  - Semantic HTML5 elements (<header>, <main>, <footer>, <nav>)
 *  - Skip-to-content link for accessibility
 *  - JSON-LD structured data injection
 *  - Lazy-loaded non-critical resources
 *  - Proper heading hierarchy
 *
 * This layout is used for: /, /landing, /landing/:tab, /billing, /legal, /legal/:slug
 */

import { useState, useCallback, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router';
import { Menu, X } from 'lucide-react';
import { JsonLd } from './SeoMetaTags';

export function LandingLayout() {
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const toggleMobileNav = useCallback(() => setMobileNavOpen((v) => !v), []);
  const closeMobileNav = useCallback(() => setMobileNavOpen(false), []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileNavOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileNavOpen]);

  return (
    <>
      {/* JSON-LD Structured Data */}
      <JsonLd pathname={location.pathname} />

      {/* Skip-to-content link (WCAG 2.4.1) */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-vf-accent focus:text-vf-color-text-inverse focus:rounded-lg"
      >
        Skip to main content
      </a>

      <div className="flex min-h-screen flex-col">
        {/* Site-wide header for landing pages */}
        <header className="sticky top-0 z-40 w-full border-b border-vf-border bg-vf-bg-elevated/95 backdrop-blur-md">
          <nav className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3" aria-label="Main navigation">
            <a href="/" className="flex items-center gap-2 text-lg font-bold text-vf-text" aria-label="V-Flow AI Home">
              <img src="/brand-logo.svg" alt="" className="h-8 w-8" aria-hidden="true" />
              <span>V-Flow AI</span>
            </a>

            <div className="hidden md:flex items-center gap-4">
              <a href="/landing/features" className="text-sm text-vf-text-muted hover:text-vf-text transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent">
                Features
              </a>
              <a href="/landing/pricing" className="text-sm text-vf-text-muted hover:text-vf-text transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent">
                Pricing
              </a>
              <a
                href="/app/login"
                className="rounded-lg bg-vf-accent px-4 py-2 text-sm font-medium text-vf-color-text-inverse hover:bg-vf-accent/90 hover:brightness-110 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:scale-[0.97]"
              >
                Sign In
              </a>
            </div>

            <button
              className="md:hidden flex items-center justify-center w-9 h-9 rounded-lg border border-vf-border bg-transparent text-vf-text transition-colors duration-150 hover:border-vf-accent hover:bg-vf-accent/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
              onClick={toggleMobileNav}
              aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileNavOpen}
            >
              {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </nav>

          {mobileNavOpen && (
            <div className="md:hidden border-t border-vf-border bg-vf-bg-elevated/98 px-4 py-3 space-y-1 animate-in slide-in-from-top-2 duration-200">
              <a href="/landing/features" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-vf-text-muted hover:text-vf-text hover:bg-vf-surface-muted transition-colors duration-150" onClick={closeMobileNav}>
                Features
              </a>
              <a href="/landing/pricing" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-vf-text-muted hover:text-vf-text hover:bg-vf-surface-muted transition-colors duration-150" onClick={closeMobileNav}>
                Pricing
              </a>
              <a
                href="/app/login"
                className="block rounded-lg bg-vf-accent px-4 py-2.5 text-sm font-medium text-center text-vf-color-text-inverse hover:bg-vf-accent/90 transition-all duration-150 active:scale-[0.97]"
                onClick={closeMobileNav}
              >
                Sign In
              </a>
            </div>
          )}
        </header>

        {/* Main content area */}
        <main id="main-content" className="flex-1" role="main">
          <Outlet />
        </main>

        {/* Site-wide footer */}
        <footer className="border-t border-vf-border bg-vf-bg-elevated" role="contentinfo">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row">
            <div className="flex items-center gap-2 text-sm text-vf-text-muted">
              <img src="/brand-logo.svg" alt="" className="h-5 w-5" aria-hidden="true" />
              <span>&copy; {new Date().getFullYear()} V-Flow AI. All rights reserved.</span>
            </div>
            <nav className="flex gap-4 text-sm" aria-label="Footer navigation">
              <a href="/legal/privacy" className="text-vf-text-muted hover:text-vf-text transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent">Privacy</a>
              <a href="/legal/terms" className="text-vf-text-muted hover:text-vf-text transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent">Terms</a>
              <a href="/legal" className="text-vf-text-muted hover:text-vf-text transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent">Legal</a>
              <a href="/sitemap.xml" className="text-vf-text-muted hover:text-vf-text transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent">Sitemap</a>
            </nav>
          </div>
        </footer>
      </div>
    </>
  );
}
