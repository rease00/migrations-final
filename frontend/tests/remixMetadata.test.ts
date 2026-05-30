import { describe, expect, it } from 'vitest';
import { meta as landingMeta } from '../app/routes/landing';
import { meta as billingMeta } from '../app/routes/billing';
import { meta as legalMeta } from '../app/routes/legal';

describe('Remix Route Metadata', () => {
  describe('Landing Route', () => {
    it('returns default metadata when no tab is provided', () => {
      const result = landingMeta({
        params: {},
        data: undefined,
        location: {} as any,
        matches: [],
      });
      expect(result).toContainEqual({ title: 'V FLOW AI — Next-Gen Voice Production Studio' });
      expect(result).toContainEqual({
        name: 'description',
        content: 'V FLOW AI helps creators write scripts, assign AI voices across 30+ languages, direct delivery with prompts, and render production-ready audio instantly.',
      });
      expect(result).toContainEqual({ property: 'og:url', content: 'https://v-flow-ai.com/landing' });
    });

    it('returns specific metadata when single-voice tab is provided', () => {
      const result = landingMeta({
        params: { tab: 'single-voice' },
        data: undefined,
        location: {} as any,
        matches: [],
      });
      expect(result).toContainEqual({ title: 'Single Voice | Voice Flow — V FLOW AI' });
      expect(result).toContainEqual({ property: 'og:url', content: 'https://v-flow-ai.com/landing/single-voice' });
    });

    it('returns default metadata if resolving tab throws or is invalid', () => {
      const result = landingMeta({
        params: { tab: 'invalid-tab-name' },
        data: undefined,
        location: {} as any,
        matches: [],
      });
      expect(result).toContainEqual({ title: 'V FLOW AI — Next-Gen Voice Production Studio' });
    });
  });

  describe('Billing Route', () => {
    it('returns billing metadata', () => {
      const result = billingMeta({
        params: {},
        data: undefined,
        location: {} as any,
        matches: [],
      });
      expect(result).toContainEqual({ title: 'Pricing & Plans — V FLOW AI' });
      expect(result).toContainEqual({ name: 'description', content: 'Affordable credit packs and flexible subscription tiers designed to fit any voice production workload. Scale dynamically from solo creator to large teams.' });
      expect(result).toContainEqual({ property: 'og:url', content: 'https://v-flow-ai.com/billing' });
    });
  });

  describe('Legal Route', () => {
    it('returns default legal metadata when no slug is provided', () => {
      const result = legalMeta({
        params: {},
        data: undefined,
        location: {} as any,
        matches: [],
      });
      expect(result).toContainEqual({ title: 'Legal Agreements & Policies — V FLOW AI' });
      expect(result).toContainEqual({ property: 'og:url', content: 'https://v-flow-ai.com/legal' });
    });

    it('returns privacy policy metadata when slug is privacy', () => {
      const result = legalMeta({
        params: { slug: 'privacy' },
        data: undefined,
        location: {} as any,
        matches: [],
      });
      expect(result).toContainEqual({ title: 'Privacy Policy — V FLOW AI Legal Center' });
      expect(result).toContainEqual({ property: 'og:url', content: 'https://v-flow-ai.com/legal/privacy' });
    });
  });
});
