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
import { LandingFinalCTA } from './components/LandingFinalCTA';
import { LandingFooter } from './components/LandingFooter';
import { LandingFAQ } from './components/LandingFAQ';
import { LandingFeatures } from './components/LandingFeatures';
import { LandingHowItWorks } from './components/LandingHowItWorks';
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
        <LandingHowItWorks />

        {/* ═══════════════ TESTIMONIALS ═══════════════ */}
        <LandingTestimonials />

        {/* ═══════════════ FEATURES ═══════════════════ */}
        <LandingFeatures />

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
        <LandingFAQ />

        {/* ═══════════════ FINAL CTA ═════════════════ */}
        <LandingFinalCTA />
      </main>

      {/* ═══════════════ FOOTER ═══════════════════════ */}
      <LandingFooter />
    </div>
  );
}
