import type { CSSProperties } from 'react';
import { Zap, Mic2, Brain } from 'lucide-react';

const d = (ms: number): CSSProperties =>
  ({ '--vf-marketing-delay': `${ms}ms` } as CSSProperties);

const STEPS = [
  {
    num: '01',
    title: 'Write or paste your script',
    body: 'Drop in any text — dialogue, narration, alerts, chapters. Pick voices and languages from the studio panel.',
    icon: Mic2,
  },
  {
    num: '02',
    title: 'Press AI Director',
    body: 'The AI Director detects speakers, tags emotions, and formats your text into a multi-voice script — ready to assign voices and render.',
    icon: Brain,
  },
  {
    num: '03',
    title: 'Render, review, publish',
    body: 'Generate the audio, preview in the studio, approve, and export. The whole flow stays in one place.',
    icon: Zap,
  },
] as const;

export function LandingHowItWorks() {
  return (
    <section className="lp-how" id="how-it-works">
      <div className="lp-section">
        <div className="lp-section-head" data-vf-reveal>
          <p className="lp-eyebrow"><Zap size={13} /> How it works</p>
          <h2 className="lp-section-title">Three steps. No onboarding maze.</h2>
          <p className="lp-section-sub">
            V-Flow AI is built for people who want to generate audio, not learn another platform.
          </p>
        </div>
        <div className="lp-steps">
          {STEPS.map((step, i) => {
            const Icon = step.icon;
            return (
              <div key={step.num} className="lp-step" data-vf-reveal style={d(i * 100)}>
                <div className="lp-step__num">{step.num}</div>
                <div className="lp-step__icon"><Icon size={22} /></div>
                <h3 className="lp-step__title">{step.title}</h3>
                <p className="lp-step__body">{step.body}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
