import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import type { CSSProperties } from 'react';
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Brain,
  ChevronLeft,
  ChevronRight,
  Globe,
  Menu,
  Mic2,
  Play,
  ShieldCheck,
  Sparkles,
  WandSparkles,
  X,
  Zap,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { APP_ROUTE_PATHS, resolveLoginPath } from '../../app/navigation';
import { LegalLinks } from '../legal/LegalLinks';
import { MarketingAudioCard } from './MarketingAudioCard';
import { LandingTestimonials } from './components/LandingTestimonials';
import { useUserRegion } from '@/shared/geo/useUserRegion';
import { regionDefaultCurrency } from '@/shared/geo/region';
import { formatPrice } from '@/shared/billing/currency';
import { useLiveCurrency } from '@/shared/billing/useLiveCurrency';
import type {
  LandingDirectorProof,
  LandingMultiSpeakerDemo,
  LandingSingleSpeakerDemo,
} from './landingData';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const loginHref = resolveLoginPath('login', APP_ROUTE_PATHS.studio);

const d = (ms: number): CSSProperties =>
  ({ '--vf-marketing-delay': `${ms}ms` } as CSSProperties);

const HERO_METER = [0.42, 0.76, 0.54, 0.92, 0.62, 0.88, 0.48, 0.72] as const;

const TRUST_ITEMS = [
  '3 Premium Engines',
  '80+ Languages',
  'Multi-Speaker Scenes',
  'AI Director',
  '30 AI Voices',
  'Credit-Based Billing',
  'Real-Time Preview',
] as const;

const NAV_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'Demos', href: '#demos' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Pricing', href: '/billing' },
] as const;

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

const FAQ_ITEMS = [
  {
    q: 'What is V-Flow AI?',
    a: 'V-Flow AI is a web-based voice production workspace. Choose from 30 AI voices across 80+ languages, write or paste your script, optionally use the AI Director to format multi-speaker scenes, and render studio-quality audio — all in one tool.',
  },
  {
    q: 'What languages are supported?',
    a: '80+ languages including English, Hindi, Spanish, Japanese, Arabic, French, German, Russian, Portuguese, Chinese, and more — with native script support for RTL languages like Arabic, Hebrew, and Urdu.',
  },
  {
    q: 'Can I use multiple voices in one scene?',
    a: 'Yes — assign different voices to different speakers in a script. The AI Director can detect speakers automatically, or you can tag them manually using (SpeakerName): format. Each speaker renders sequentially and the audio is stitched together.',
  },
  {
    q: 'How does the AI Director work?',
    a: 'Write or paste any story into the editor and press AI Director. It detects every speaker, tags emotions line by line, and outputs a cast-ready script you can render immediately. No manual tagging required.',
  },
  {
    q: 'What is a VF credit?',
    a: 'VF credits are the token unit for rendering audio. Different voices, engines, and languages consume different amounts. You get 1,000 VF free on signup, and can buy credit packs to keep going.',
  },
  {
    q: 'Is there a free tier?',
    a: 'Yes — the free tier gives you access to basic features with no credit card required. Upgrade anytime to unlock more VF credits and all three AI engines.',
  },
  {
    q: 'How does billing work?',
    a: 'You can start free, buy one-time token packs or subscribe to a plan. All plans include a generous monthly VF credit allowance with access to premium AI engines. International credit and debit cards are supported.',
  },
  {
    q: "What's the best way to start?",
    a: "Sign up for free, then grab a token pack to test the waters, or jump straight to a monthly plan — Creator gets you 225K VF with all three engines. No commitment — cancel anytime.",
  },
  {
    q: 'What payment methods are accepted?',
    a: 'All major credit and debit cards (Visa, Mastercard, Amex) are accepted. Pricing is displayed in your local currency — your bank handles the conversion.',
  },
  {
    q: 'How do I get watermark-free audio?',
    a: 'Paid plans include watermark-free audio download. Google SynthID is automatically embedded by the generation engine for EU AI Act compliance.',
  },
  {
    q: 'Where do the AI voices come from?',
    a: "The VECTOR, PRIME, and NOVA engines are powered by Google's Vertex AI platform — the same infrastructure trusted by enterprises worldwide. We don't train our own models; we integrate industry-leading technology so you get reliable, high-quality output without the complexity. Voice cloning features use a separate GPU cloud backend.",
  },
  {
    q: 'Who builds this?',
    a: 'V-Flow AI is a solo-built product focused on doing a few things well rather than promising everything. Updates ship frequently based on real usage.',
  },
] as const;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface MarketingLandingV2Props {
  singleSpeakerDemos: readonly LandingSingleSpeakerDemo[];
  multiSpeakerDemos: readonly LandingMultiSpeakerDemo[];
  directorProof: LandingDirectorProof;
}

export function MarketingLandingV2({
  singleSpeakerDemos,
  multiSpeakerDemos,
  directorProof,
}: MarketingLandingV2Props) {
  const region = useUserRegion();
  const defaultCurrency = regionDefaultCurrency(region);
  const { rates } = useLiveCurrency();

  const featuredScene = multiSpeakerDemos[0];
  const singleDemos = singleSpeakerDemos.slice(0, 8);
  const multiDemos = multiSpeakerDemos.slice(0, 4);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const toggleMobileNav = useCallback(() => setMobileNavOpen((v) => !v), []);
  const closeMobileNav = useCallback(() => setMobileNavOpen(false), []);

  // Close mobile nav on escape
  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileNavOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileNavOpen]);

  const singleCarouselRef = useRef<HTMLDivElement>(null);
  const multiCarouselRef = useRef<HTMLDivElement>(null);
  const scrollCarousel = useCallback((el: HTMLDivElement | null, dir: -1 | 1) => {
    if (!el) return;
    const card = el.querySelector<HTMLElement>('.lp-carousel-card');
    el.scrollBy({ left: dir * ((card?.offsetWidth ?? 280) + 14), behavior: 'smooth' });
  }, []);

  return (
    <div
      className="lp-shell"
      data-testid="marketing-landing"
      data-vf-brand-theme="aurora"
    >
      {/* ── Background ──────────────────────────────── */}
      <div className="lp-bg-grid" aria-hidden="true" />
      <div className="lp-spotlight lp-spotlight--a" aria-hidden="true" />
      <div className="lp-spotlight lp-spotlight--b" aria-hidden="true" />
      <div className="lp-spotlight lp-spotlight--c" aria-hidden="true" />
      <div className="lp-spotlight lp-spotlight--d" aria-hidden="true" />

      {/* ── Header ──────────────────────────────────── */}
      <header className="lp-header" data-vf-reveal>
        <div className="lp-header__inner">
          <a href="/landing" className="lp-header__brand" aria-label="V-Flow AI home">
            <BrandLogo size="sm" tone="light" />
          </a>
          <nav className="lp-header__nav" aria-label="Landing navigation" data-testid="landing-next-nav">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} className="lp-header__nav-link">
                {link.label}
              </a>
            ))}
          </nav>
          <div className="lp-header__actions">
            <a href={loginHref} className="lp-btn-primary" data-testid="hero-primary-cta">
              Open Studio <ArrowRight size={16} />
            </a>
            <button
              className="lp-mobile-menu-btn"
              onClick={toggleMobileNav}
              aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileNavOpen}
            >
              {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile nav drawer */}
        {mobileNavOpen && (
          <nav className="lp-mobile-nav" aria-label="Mobile navigation">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} className="lp-mobile-nav__link" onClick={closeMobileNav}>
                {link.label}
              </a>
            ))}
            <a href={loginHref} className="lp-btn-primary lp-mobile-nav__cta" onClick={closeMobileNav}>
              Open Studio <ArrowRight size={16} />
            </a>
          </nav>
        )}
      </header>

      <main id="main-content" inert={mobileNavOpen || undefined}>
        {/* ═══════════════ HERO ═══════════════════════ */}
        <section className="lp-hero lp-page" data-testid="landing-home" id="hero">
          <div className="lp-hero__inner">
            <div className="lp-hero__copy">
              <div className="lp-hero__badge" data-vf-reveal style={d(60)}>
                <span className="lp-hero__badge-dot" />
                All audio is AI-generated synthetic speech
              </div>
              <h1 className="lp-hero__title" data-vf-reveal style={d(140)}>
                Script to voice.
                <br />
                One workspace.
                <br />
                <span className="lp-hero__title-gradient">No filler.</span>
              </h1>
              <p className="lp-hero__sub" data-vf-reveal style={d(220)}>
                Text to speech. Multi-voice scenes. AI-powered script direction.
                Write your script, pick AI voices across 80+ languages, and render
                studio-quality audio — powered by Google Cloud.
              </p>
              <div className="lp-hero__actions" data-vf-reveal style={d(300)}>
                <a href={APP_ROUTE_PATHS.studio} className="lp-btn-primary">
                  Open Studio <ArrowRight size={16} />
                </a>
                <a href="#demos" className="lp-btn-secondary">
                  Hear real demos <Play size={14} />
                </a>
              </div>
              <div className="lp-proof-strip" data-vf-reveal style={d(360)}>
                <span className="lp-proof-chip"><ShieldCheck size={14} /> Powered by Google Cloud</span>
                <span className="lp-proof-chip"><Globe size={14} /> 80+ Languages</span>
                <span className="lp-proof-chip"><AudioLines size={14} /> Multi-Speaker Scenes</span>
              </div>
            </div>

            {featuredScene ? (
              <div className="lp-hero__stage" data-vf-reveal style={d(260)}>
                <div className="lp-stage">
                  <div className="lp-stage__header">
                    <span className="lp-stage__label"><Sparkles size={11} /> Live scene preview</span>
                    <span className="lp-stage__live"><span className="lp-stage__live-dot" aria-hidden="true" /> Prime</span>
                  </div>
                  <div className="lp-stage__meter" aria-hidden="true">
                    {HERO_METER.map((scale, i) => (
                      <span
                        key={`m-${i}`}
                        className="lp-stage__meter-bar"
                        style={{ '--lp-meter-scale': scale, '--lp-meter-delay': `${i * 160}ms` } as CSSProperties}
                      />
                    ))}
                  </div>
                  <div className="lp-stage__body">
                    <p className="lp-stage__scene-eye">
                      {featuredScene.useCase} / {featuredScene.market}
                    </p>
                    <h3 className="lp-stage__scene-title">{featuredScene.title}</h3>
                    <p className="lp-stage__scene-summary">{featuredScene.summary}</p>
                    <p className="lp-stage__scene-cue">{featuredScene.cue}</p>
                  </div>
                  <div className="lp-stage__footer" aria-label="Engine info">
                    {featuredScene.cast.map((voice, i) => (
                      <span key={`cast-${i}`} className="lp-stage__cast-chip">{voice}</span>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* ═══════════════ TRUST MARQUEE ══════════════ */}
        <div className="lp-marquee-wrap" aria-hidden="true">
          <div className="lp-marquee-track">
            {[...TRUST_ITEMS, ...TRUST_ITEMS].map((item, i) => (
              <span key={`t-${i}`} className="lp-marquee-item">
                <Sparkles size={12} /> {item}
              </span>
            ))}
          </div>
        </div>

        {/* ═══════════════ DEMOS ══════════════════════ */}
        <section className="lp-demos" id="demos">
          <div className="lp-section">
            <div className="lp-section-head" data-vf-reveal>
              <p className="lp-eyebrow"><AudioLines size={13} /> Real output</p>
              <h2 className="lp-section-title">These were generated in the app. Press play.</h2>
              <p className="lp-section-sub">
                Every audio clip below was rendered using the same studio you get access to.
                No post-processing, no external tools.
              </p>
            </div>

            {/* Single voice demos */}
            <div className="lp-demo-section" data-testid="landing-single-speaker" data-vf-reveal>
              <div className="lp-demo-section__head">
                <div className="lp-demo-section__title-row">
                  <h3 className="lp-demo-section__title"><Mic2 size={16} /> Single voice reads</h3>
                  <div className="lp-carousel-arrows">
                    <button className="lp-carousel-arrow" onClick={() => scrollCarousel(singleCarouselRef.current, -1)} aria-label="Previous demos"><ChevronLeft size={15} /></button>
                    <button className="lp-carousel-arrow" onClick={() => scrollCarousel(singleCarouselRef.current, 1)} aria-label="Next demos"><ChevronRight size={15} /></button>
                  </div>
                </div>
                <p className="lp-demo-section__sub">Quick auditions across languages</p>
              </div>
              <div className="lp-carousel-wrap">
                <div className="lp-carousel-track" ref={singleCarouselRef}>
                  {singleDemos.map((demo, i) => (
                    <div className="lp-carousel-card" key={demo.id}>
                      <MarketingAudioCard
                        eyebrow={`${demo.language} / ${demo.market}`}
                        title={demo.title}
                        summary={demo.summary}
                        audioSrc={demo.audioSrc}
                        ariaLabel={`${demo.title} preview`}
                        motionDelayMs={120 + i * 80}
                        badges={[
                          { label: demo.language, tone: 'warm' },
                        ]}
                        note={demo.cue}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Multi-speaker demos */}
            <div className="lp-demo-section" data-testid="landing-multi-speaker" data-vf-reveal style={{ marginTop: '2.5rem' }}>
              <div className="lp-demo-section__head">
                <div className="lp-demo-section__title-row">
                  <h3 className="lp-demo-section__title"><WandSparkles size={16} /> Multi-speaker scenes</h3>
                  <div className="lp-carousel-arrows">
                    <button className="lp-carousel-arrow" onClick={() => scrollCarousel(multiCarouselRef.current, -1)} aria-label="Previous scenes"><ChevronLeft size={15} /></button>
                    <button className="lp-carousel-arrow" onClick={() => scrollCarousel(multiCarouselRef.current, 1)} aria-label="Next scenes"><ChevronRight size={15} /></button>
                  </div>
                </div>
                <p className="lp-demo-section__sub">Full cast dialogues with natural handoffs</p>
              </div>
              <div className="lp-carousel-wrap">
                <div className="lp-carousel-track lp-carousel-track--scene" ref={multiCarouselRef}>
                  {multiDemos.map((demo, i) => (
                    <div className="lp-carousel-card lp-carousel-card--scene" key={demo.id}>
                      <MarketingAudioCard
                        variant="scene"
                        eyebrow={`${demo.scene} / ${demo.market}`}
                        title={demo.title}
                        summary={demo.summary}
                        audioSrc={demo.audioSrc}
                        ariaLabel={`${demo.title} preview`}
                        motionDelayMs={120 + i * 90}
                        badges={[
                          { label: `${demo.cast.length} voices`, tone: 'accent' },
                          { label: demo.market, tone: 'warm' },
                        ]}
                        cast={demo.cast}
                        note={demo.cue}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ═══════════════ AI DIRECTION ═══════════════ */}
        <section className="lp-direction-section" id="direction" data-testid="landing-ai-director">
          <div className="lp-section">
            <div className="lp-section-head" data-vf-reveal>
              <p className="lp-eyebrow"><Brain size={13} /> AI Director</p>
              <h2 className="lp-section-title">
                Paste a story. Get a directed script.
              </h2>
              <p className="lp-section-sub">
                Write or paste any story into the editor and press AI Director. It detects every speaker,
                tags emotions line by line, and outputs a cast-ready script you can render immediately.
              </p>
            </div>
            <div className="lp-direction-panel">
              <div
                className="lp-direction-block"
                data-testid="landing-ai-director-prompt"
                data-vf-reveal
                style={d(140)}
              >
                <p className="lp-direction-block__label">What you write</p>
                <pre>{directorProof.before}</pre>
              </div>
              <div className="lp-direction-block" data-vf-reveal style={d(220)}>
                <p className="lp-direction-block__label">What AI Director outputs</p>
                <pre className="lp-ba-pre lp-ba-pre--after">{directorProof.after}</pre>
                <div className="lp-direction-bullets">
                  {directorProof.bullets.map((b, i) => (
                    <div key={`b-${i}`} className="lp-direction-bullet">
                      <span className="lp-direction-bullet__label">{b.label}</span>
                      <span className="lp-direction-bullet__value">{b.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ═══════════════ HOW IT WORKS ═══════════════ */}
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

        {/* ═══════════════ TESTIMONIALS ═══════════════ */}
        <LandingTestimonials />

        {/* ═══════════════ FEATURES ═══════════════════ */}
        <section className="lp-features lp-page__body" id="features">
          <div className="lp-section">
            <div className="lp-section-head" data-vf-reveal>
              <p className="lp-eyebrow"><Zap size={13} /> Core features</p>
              <h2 className="lp-section-title">Four lanes, one clean flow.</h2>
              <p className="lp-section-sub">
                Each feature solves one step in voice production. Use them together
                or jump straight to the lane you need.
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

        {/* ═══════════════ FINAL CTA ═════════════════ */}
        <section className="lp-pricing" id="pricing">
          <div className="lp-section max-w-5xl mx-auto px-4">
            <div className="lp-section-head text-center mb-8" data-vf-reveal>
              <p className="lp-eyebrow">Pricing</p>
              <h2 className="lp-section-title">Straightforward plans for every scale.</h2>
              <p className="lp-section-sub">Start free. Upgrade when you need more. All plans include 1,000 VF on signup.</p>
            </div>
            <div className="grid md:grid-cols-3 gap-4 max-w-4xl mx-auto">
              {([
                { name: 'Starter', priceInr: 249, recurringInr: 450, period: '/first month', vf: '75K VF/mo', engines: 'VECTOR + PRIME', note: 'then {recurring}/mo', featured: false },
                { name: 'Creator', priceInr: 1499, recurringInr: 1499, period: '/mo', vf: '225K VF/mo', engines: 'All 3 engines', note: 'Save 15% annually', featured: true },
                { name: 'Pro', priceInr: 2999, recurringInr: 2999, period: '/mo', vf: '500K VF/mo', engines: 'All 3 + API access', note: 'Save 15% annually', featured: false },
              ].map((plan) => ({
                ...plan,
                price: formatPrice(plan.priceInr, defaultCurrency, rates?.[defaultCurrency]),
                noteText: plan.note.includes('{recurring}')
                  ? plan.note.replace('{recurring}', formatPrice(plan.recurringInr, defaultCurrency, rates?.[defaultCurrency]))
                  : plan.note,
              }))).map((plan) => (
                <div key={plan.name} className={`rounded-2xl border p-5 text-center transition-all ${plan.featured ? 'border-cyan-500/40 bg-gradient-to-b from-cyan-500/8 to-transparent' : 'border-white/[0.06] bg-white/[0.02]'}`}>
                  <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-2">{plan.name}</p>
                  <p className="text-3xl font-extrabold text-white">{plan.price}<span className="text-sm font-normal text-slate-500">{plan.period}</span></p>
                  <p className="mt-2 text-sm font-medium text-cyan-400">{plan.vf}</p>
                  <p className="mt-1 text-xs text-slate-400">{plan.engines}</p>
                  <p className="mt-1 text-[11px] text-slate-500">{plan.noteText}</p>
                  <a href="/billing" className="mt-4 inline-block w-full rounded-xl bg-white/[0.06] px-4 py-2 text-xs font-medium text-white hover:bg-white/[0.1] transition-colors">View all plans →</a>
                </div>
              ))}
            </div>
            <p className="text-center mt-4 text-xs text-slate-500">Token packs available · No credit card required · Cancel anytime</p>
          </div>
        </section>

        {/* ═══════════════ FAQ ════════════════════════ */}
        <section className="lp-faq" id="faq" aria-labelledby="faq-heading">
          <div className="lp-section">
            <div className="lp-section-head" data-vf-reveal>
              <p className="lp-eyebrow"><BookOpen size={13} /> FAQ</p>
              <h2 className="lp-section-title" id="faq-heading">Common questions, straight answers.</h2>
            </div>
            <div className="lp-faq-grid" data-vf-reveal>
              {FAQ_ITEMS.map((item, i) => (
                <details key={`faq-${i}`} className="lp-faq-item">
                  <summary className="lp-faq-item__q">{item.q}</summary>
                  <p className="lp-faq-item__a">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ═══════════════ FINAL CTA ═════════════════ */}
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
      </main>

      {/* ═══════════════ FOOTER ═══════════════════════ */}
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
    </div>
  );
}
