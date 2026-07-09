import { ArrowRight } from 'lucide-react';
import { APP_ROUTE_PATHS } from '@/app/navigation';

export function LandingFinalCTA() {
  return (
    <section className="lp-final-cta" data-vf-reveal>
      <div className="lp-section">
        <div className="lp-final-cta__panel">
          <p className="lp-final-cta__kicker">Ready to start?</p>
          <h2 className="lp-final-cta__title">
            Open the studio and render your first scene.
          </h2>
          <p className="lp-final-cta__body">
            V-Flow AI keeps everything in one workspace — no installs, no file
            juggling, no setup guides. Sign in, paste a script, and press render.
          </p>
          <div className="lp-final-cta__actions">
            <a href={APP_ROUTE_PATHS.studio} className="lp-btn-primary">
              Open Studio <ArrowRight size={16} />
            </a>
            <a href="/billing" className="lp-btn-secondary">View pricing</a>
          </div>
          <p className="lp-final-cta__note">Solo-built, shipped weekly, and improving with real usage.</p>
        </div>
      </div>
    </section>
  );
}
