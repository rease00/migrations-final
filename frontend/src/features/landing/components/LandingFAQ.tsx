import { BookOpen } from 'lucide-react';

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

export function LandingFAQ() {
  return (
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
  );
}
