import { Mic2, BookOpen, GraduationCap, Gamepad2, Users } from 'lucide-react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface AudienceItem {
  icon: typeof Mic2;
  title: string;
  description: string;
}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

const AUDIENCES: AudienceItem[] = [
  {
    icon: Mic2,
    title: 'Voiceover Artists',
    description:
      'Generate natural voiceovers in 80+ languages for commercials, narration, and content — all from text.',
  },
  {
    icon: BookOpen,
    title: 'Authors & Publishers',
    description:
      'Turn books into audiobooks at a fraction of the cost with multi-voice narration and AI script direction.',
  },
  {
    icon: GraduationCap,
    title: 'E-Learning Creators',
    description:
      'Produce multi-language training content from one script with consistent voice quality across all modules.',
  },
  {
    icon: Gamepad2,
    title: 'Game Developers',
    description:
      'Prototype character voices in minutes. Assign voices, tweak delivery, and iterate before committing to a cast.',
  },
  {
    icon: Users,
    title: 'Content Creators',
    description:
      'Create a consistent voice for your brand across YouTube, podcasts, and social media — no studio needed.',
  },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function LandingTestimonials() {
  return (
    <section className="lp-testimonials" id="testimonials">
      <div className="lp-section">
        {/* ── Heading ──────────────────────────── */}
        <div className="lp-section-head" data-vf-reveal>
          <p className="lp-eyebrow">
            <Users size={13} aria-hidden="true" /> Perfect for
          </p>
          <h2 className="lp-section-title">Built for content creators.</h2>
          <p className="lp-section-sub">
            Whether you&apos;re producing a podcast, narrating a book, or prototyping game dialogue —
            V-Flow AI fits your workflow.
          </p>
        </div>

        {/* ── Audience cards grid ──────────────── */}
        <div className="lp-testimonials__carousel" data-vf-reveal>
          <div className="lp-testimonials__track">
            <div className="lp-testimonials__grid" data-active>
              {AUDIENCES.map((item) => {
                const Icon = item.icon;
                return (
                  <article key={item.title} className="lp-testimonial-card">
                    <div className="lp-testimonial-card__quote-icon" aria-hidden="true">
                      <Icon size={24} />
                    </div>
                    <h3
                      className="lp-testimonial-card__name"
                      style={{ fontSize: '1rem', marginTop: '-0.25rem' }}
                    >
                      {item.title}
                    </h3>
                    <p
                      className="lp-testimonial-card__quote"
                      style={{ fontStyle: 'normal' }}
                    >
                      {item.description}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </div>


      </div>
    </section>
  );
}
