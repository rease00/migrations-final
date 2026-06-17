# Landing Page Honest Content Rewrite - Execution Plan

## Files to change:

### 1. `MarketingLandingV2.tsx`
- a) Hero subtitle → honest about TTS + multi-voice + Google Vertex AI
- b) Proof strip chips → "Google Vertex AI Powered", "30+ Languages", "Multi-Speaker Scenes", "AI Director", "Token-Based — Pay Per Use"
- c) TRUST_ITEMS marquee → remove "Prime engine" branding, add "Google Vertex AI Powered" etc
- d) FAQ_ITEMS → replace "Who builds this?" with "Is this using proprietary AI models?", update pricing FAQ

### 2. `LandingTestimonials.tsx` — FULL REPLACEMENT
- Remove all fictional testimonials (Sarah Chen, Marcus, etc.)
- Remove fake stats (50K+ Creators, 1M+ Voices, 99.9% Uptime)
- Replace with "Perfect For" audience section + honest tech badges

### 3. `LandingTrustBadges.tsx` — BADGE CLEANUP
- Remove "SOC 2 Type II" (not real)
- Remove "99.9% Uptime SLA" (no real SLA)
- Add "Powered by Google Cloud"
- Keep: GDPR Compliant, 256-bit Encryption, Token-based billing

### 4. `welcomeDocument.ts` — QUICK START REWRITE
- Step 2: "Create Your First Voice Clone" → "Generate Your First Voiceover"
- Step 3: "Generate Voiceovers" → "Create Multi-Speaker Scenes"
- Step 4: "Explore Advanced Features" → "Add a Voice Clone (Optional)"
- Feature grid: Lead with TTS, then AI Director, Multi-Speaker, VC last

### 5. `docs/samples/welcome.html` — REGENERATE
- Match new welcome document content
