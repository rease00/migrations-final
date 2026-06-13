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

import { Outlet, useLocation } from 'react-router';
import { JsonLd } from './SeoMetaTags';

export function LandingLayout() {
  const location = useLocation();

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
        <header className="sticky top-0 z-40 w-full border-b border-vf-border bg-vf-bg/80 backdrop-blur-md">
          <nav className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3" aria-label="Main navigation">
            <a href="/" className="flex items-center gap-2 text-lg font-bold text-vf-text" aria-label="V FLOW AI Home">
              <img src="/brand-logo.svg" alt="" className="h-8 w-8" aria-hidden="true" />
              <span>V FLOW AI</span>
            </a>

            <div className="flex items-center gap-4">
              <a href="/landing/features" className="text-sm text-vf-text-muted hover:text-vf-text transition-colors">
                Features
              </a>
              <a href="/landing/pricing" className="text-sm text-vf-text-muted hover:text-vf-text transition-colors">
                Pricing
              </a>
              <a
                href="/app/login"
                className="rounded-lg bg-vf-accent px-4 py-2 text-sm font-medium text-vf-color-text-inverse hover:bg-vf-accent/90 transition-colors"
              >
                Sign In
              </a>
            </div>
          </nav>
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
              <span>&copy; {new Date().getFullYear()} V FLOW AI. All rights reserved.</span>
            </div>
            <nav className="flex gap-4 text-sm text-vf-text-muted" aria-label="Footer navigation">
              <a href="/legal/privacy" className="hover:text-vf-text transition-colors">Privacy</a>
              <a href="/legal/terms" className="hover:text-vf-text transition-colors">Terms</a>
              <a href="/legal" className="hover:text-vf-text transition-colors">Legal</a>
              <a href="/sitemap.xml" className="hover:text-vf-text transition-colors">Sitemap</a>
            </nav>
          </div>
        </footer>
      </div>
    </>
  );
}
