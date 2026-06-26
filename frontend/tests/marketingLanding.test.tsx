import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MarketingLandingV2 as MarketingLanding } from '../src/features/landing/MarketingLandingV2';

describe('marketing landing', () => {
  it('renders the compact overview route with sticky page tabs and guided next navigation', () => {
    const html = renderToStaticMarkup(<MarketingLanding />);

    expect(html).toContain('data-testid="marketing-landing"');
    expect(html).toContain('data-vf-brand-theme="aurora"');
    expect(html).toContain('data-active-page="overview"');
    expect(html).toContain('data-testid="landing-home-hero"');
    expect(html).toContain('data-testid="landing-home"');
    expect(html).toContain('data-testid="landing-tab-bar"');
    expect(html).toContain('data-testid="landing-next-nav"');
    expect(html).toContain('data-testid="hero-primary-cta"');
    expect(html).toContain('Skip to main content');
    expect(html).toContain('href="/landing"');
    expect(html).toContain('>Overview<');
    expect(html).toContain('>Single Voice<');
    expect(html).toContain('>Prime Scenes<');
    expect(html).toContain('>AI Direction<');
    expect(html).toContain('Script to voice.');
    expect(html).toContain('No filler.');
    expect(html).toContain('Production-ready voice studio');
    expect(html).toContain('Text to speech. Multi-voice scenes. AI-powered script direction.');
    expect(html).toContain('Four lanes, one clean flow.');
    expect(html).toContain('New account creation is temporarily paused while we finish launch checks.');
    expect(html).toContain('If you already have access, sign in and continue in the studio. Public signup will open soon.');
    expect(html).toContain('Next: Single Voice');
    expect(html).toContain('href="/landing/single-voice"');
    expect(html).toContain('href="/billing"');
    expect(html).toContain('href="/app/studio"');

    expect(html).not.toContain('data-testid="landing-single-speaker"');
    expect(html).not.toContain('data-testid="landing-multi-speaker"');
    expect(html).not.toContain('data-testid="landing-voice-cloning"');
    expect(html).not.toContain('data-testid="landing-ai-director"');
    expect(html).not.toContain('data-testid="landing-reader-playback"');
  });

  it('renders the single voice route as an isolated page with only its own demos mounted', () => {
    const html = renderToStaticMarkup(<MarketingLanding activePage="single-voice" />);

    expect(html).toContain('data-active-page="single-voice"');
    expect(html).toContain('data-testid="landing-single-speaker"');
    expect(html).toContain('Hear short reads before you commit the scene.');
    expect(html).toContain('Next: Prime Scenes');
    expect(html).toContain('/audio/vector-demo/');
    expect(html).toContain('data-audio-player="vf-marketing"');

    expect(html).not.toContain('data-testid="landing-home-hero"');
    expect(html).not.toContain('data-testid="landing-multi-speaker"');
    expect(html).not.toContain('data-testid="landing-voice-cloning"');
    expect(html).not.toContain('data-testid="landing-ai-director"');
    expect(html).not.toContain('data-testid="landing-reader-playback"');
    expect(html).not.toContain('/audio/openvoice-demo/reference.wav');
  });


});
