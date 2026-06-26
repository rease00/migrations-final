// PublicLandingPage.tsx — SSR-safe landing page
// JSON-LD structured data is compile-time constant — no DOMPurify needed
// (DOMPurify breaks SSR because it requires a browser DOM)
import { MarketingLandingV2 } from './MarketingLandingV2';
import { LandingMotionObserver } from './LandingMotionObserver';
import { LandingErrorBoundary } from './LandingErrorBoundary';
import {
  LANDING_DIRECTOR_PROOF,
  LANDING_MULTI_SPEAKER_DEMOS,
  LANDING_SINGLE_SPEAKER_DEMOS,
} from './landingData';
import './MarketingLandingV2.css';

const landingUrl = 'https://v-flow-ai.com/landing';

const softwareStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'V-Flow AI',
  applicationCategory: 'MultimediaApplication',
  operatingSystem: 'Web',
  url: landingUrl,
  description:
    'V-Flow AI is a web-based voice production workspace. Write scripts, assign AI voices across 80+ languages, direct delivery with prompts, and render final audio in one tool.',
  brand: {
    '@type': 'Brand',
    name: 'V-Flow AI',
  },
  featureList: [
    'Single voice auditions in 80+ languages',
    'Multi-speaker scene rendering',
    'AI-powered prompt-based direction',
    'Token-based pay-as-you-go billing',
  ],
  audience: {
    '@type': 'Audience',
    audienceType: 'Content creators, media producers, and indie developers',
  },
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'INR',
    description: 'Free tier available — 1,000 VF signup bonus. Paid plans start at ₹249/mo.',
  },
};

const faqStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'What is V-Flow AI?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'V-Flow AI is a web-based voice production workspace. You write scripts, assign AI voices, direct delivery with prompts, and review rendered audio — all in one tool.',
      },
    },
    {
      '@type': 'Question',
      name: 'What languages are supported?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: '80+ languages including English, Hindi, Spanish, Japanese, Arabic, French, German, Russian, Portuguese, Chinese, and more.',
      },
    },
    {
      '@type': 'Question',
      name: 'How does billing work?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'You purchase VF Credits in packs or via a subscription plan. Credits are consumed per generation — no hidden fees, no monthly minimum. You only pay for what you use.',
      },
    },
    {
      '@type': 'Question',
      name: 'Can I use multiple voices in one scene?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Multi-speaker mode lets you assign different voices to different speakers in a single script and render the entire scene in one pass.',
      },
    },
    {
      '@type': 'Question',
      name: 'Is there a free tier?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes — every new account gets 1,000 VF free on signup. Paid subscription plans start at ₹249/mo for Starter (first month) with 75K VF credits. Token top-up packs from ₹49 are also available.',
      },
    },
    {
      '@type': 'Question',
      name: 'Who builds this?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'V-Flow AI is a solo-built product focused on doing a few things well rather than promising everything. Updates ship frequently based on real usage.',
      },
    },
  ],
};

export function PublicLandingPage() {
  return (
    <>
      <LandingMotionObserver />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareStructuredData) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqStructuredData) }}
      />
      <LandingErrorBoundary>
        <MarketingLandingV2
          singleSpeakerDemos={LANDING_SINGLE_SPEAKER_DEMOS}
          multiSpeakerDemos={LANDING_MULTI_SPEAKER_DEMOS}
          directorProof={LANDING_DIRECTOR_PROOF}
        />
      </LandingErrorBoundary>
    </>
  );
}
