import { BrandLogo } from '@/components/BrandLogo';
import { APP_ROUTE_PATHS, resolveLoginPath } from '@/app/navigation';
import { LegalLinks } from '@/features/legal/LegalLinks';

export function LandingFooter() {
  const loginHref = resolveLoginPath('login', APP_ROUTE_PATHS.studio);

  return (
    <footer className="lp-footer" data-vf-reveal>
      <div className="lp-footer__inner">
        <div className="lp-footer__brand">
          <a href="/landing" aria-label="V-Flow AI home"><BrandLogo size="md" tone="light" /></a>
          <p className="lp-footer__tagline">
            Script to voice. One workspace. No filler.
          </p>
        </div>
        <div>
          <p className="lp-footer__col-title">Product</p>
          <nav className="lp-footer__links" aria-label="Product links">
            <a href="#features" className="lp-footer__link">Features</a>
            <a href="#demos" className="lp-footer__link">Demos</a>
            <a href="#how-it-works" className="lp-footer__link">How it works</a>
            <a href="#faq" className="lp-footer__link">FAQ</a>
          </nav>
        </div>
        <div>
          <p className="lp-footer__col-title">Legal</p>
          <nav className="lp-footer__links" aria-label="Legal links">
            <a href="/legal/terms" className="lp-footer__link">Terms</a>
            <a href="/legal/privacy" className="lp-footer__link">Privacy</a>
            <a href="/legal/billing-refunds" className="lp-footer__link">Refunds</a>
            <a href="/legal/ai-disclosure" className="lp-footer__link">AI Disclosure</a>
          </nav>
        </div>
        <div>
          <p className="lp-footer__col-title">Get started</p>
          <nav className="lp-footer__links" aria-label="Get started links">
            <a href={APP_ROUTE_PATHS.studio} className="lp-footer__link">Studio</a>
            <a href={loginHref} className="lp-footer__link">Sign in</a>
            <a href="mailto:support@v-flow-ai.com" className="lp-footer__link">Contact</a>
          </nav>
        </div>
      </div>
      <div className="lp-footer__bottom">
        <p className="lp-footer__copy">© {new Date().getFullYear()} V-Flow AI. All rights reserved.</p>
        <LegalLinks className="justify-start lg:justify-end" linkClassName="lp-footer__link" />
      </div>
    </footer>
  );
}
