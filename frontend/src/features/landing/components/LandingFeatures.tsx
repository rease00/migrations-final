import type { CSSProperties } from 'react';
import { Sparkles, Mic2, WandSparkles, Brain, Zap } from 'lucide-react';

const d = (ms: number): CSSProperties =>
  ({ '--vf-marketing-delay': `${ms}ms` } as CSSProperties);

export function LandingFeatures() {
  return (
    <section className="lp-features" id="features">
      <div className="lp-section">
        <div className="lp-section-head" data-vf-reveal>
          <p className="lp-eyebrow"><Sparkles size={13} /> Features</p>
          <h2 className="lp-section-title">Everything you need to produce audio.</h2>
          <p className="lp-section-sub">
            A complete suite for scripting, casting, directing, and rendering — built for speed.
          </p>
        </div>
        <div className="lp-features__grid">
          <div className="lp-feature-card" data-vf-reveal style={d(0)}>
            <div className="lp-feature-icon"><Mic2 size={20} /></div>
            <h3 className="lp-feature-title">Single Voice</h3>
            <p className="lp-feature-body">
              Audition voices across languages in seconds. Hear the read before you commit the whole scene.
            </p>
            <span className="lp-feature-tag">Fast audition</span>
          </div>
          <div className="lp-feature-card" data-vf-reveal style={d(70)}>
            <div className="lp-feature-icon" style={{ '--lp-card-accent': 'var(--lp-accent2)' } as CSSProperties}><WandSparkles size={20} /></div>
            <h3 className="lp-feature-title">Multi-Speaker Scenes</h3>
            <p className="lp-feature-body">
              Assign voices to speakers, set direction, and render full cast dialogues in one pass.
            </p>
            <span className="lp-feature-tag">Cast production</span>
          </div>
          <div className="lp-feature-card" data-vf-reveal style={d(140)}>
            <div className="lp-feature-icon" style={{ '--lp-card-accent': 'var(--lp-accent3)' } as CSSProperties}><Brain size={20} /></div>
            <h3 className="lp-feature-title">AI Director</h3>
            <p className="lp-feature-body">
              Paste any story, press AI Director — it detects speakers, tags emotions, and formats a multi-voice script.
            </p>
            <span className="lp-feature-tag">One-click direction</span>
          </div>
          <div className="lp-feature-card" data-vf-reveal style={d(210)}>
            <div className="lp-feature-icon" style={{ '--lp-card-accent': '#a78bfa' } as CSSProperties}><Zap size={20} /></div>
            <h3 className="lp-feature-title">Export & Publish</h3>
            <p className="lp-feature-body">
              Preview your renders in the studio, approve the final take, and export — all in one workspace.
            </p>
            <span className="lp-feature-tag">One workspace</span>
          </div>
        </div>
      </div>
    </section>
  );
}
