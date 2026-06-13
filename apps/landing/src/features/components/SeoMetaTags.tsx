/**
 * SEO Meta Tags Component
 *
 * Generates complete SEO metadata for landing pages.
 * Includes: title, description, Open Graph, Twitter Cards,
 * JSON-LD structured data, canonical URL, and robots directives.
 *
 * This component is SSR-rendered and placed in the <head> via
 * React Router's meta() and links() exports.
 */

// SeoMetaTags.tsx — SSR-safe SEO meta tags
// Note: DOMPurify is intentionally NOT used here because JSON-LD structured
// data is compile-time constant (no user input). DOMPurify requires a
// browser DOM and breaks SSR.
import { useLocation } from 'react-router';
import { useEffect } from 'react';

// ─── Page-Specific SEO Config ────────────────────────────────────────

interface SeoConfig {
  /** <title> — unique per page, under 60 chars */
  title: string;
  /** <meta name="description"> — 150-160 chars */
  description: string;
  /** Canonical URL path (e.g., "/" or "/landing/features") */
  canonicalPath: string;
  /** Open Graph image URL */
  ogImage?: string;
  /** JSON-LD structured data type */
  schemaType?: 'WebPage' | 'Organization' | 'Product' | 'Article';
  /** Robots directive */
  robots?: 'index, follow' | 'noindex, nofollow';
}

const BASE_URL = 'https://v-flow-ai.com';
const DEFAULT_OG_IMAGE = `${BASE_URL}/images/og-default.png`;
const SITE_NAME = 'V FLOW AI';
const TWITTER_HANDLE = '@vflowai';

const PAGE_SEO: Record<string, SeoConfig> = {
  '/': {
    title: 'V FLOW AI — AI-Powered Voice & Audio Studio',
    description: 'Create professional voice experiences, TTS audio, and voice clones with V FLOW AI. AI-powered studio for creators, authors, and publishers.',
    canonicalPath: '/',
    ogImage: `${BASE_URL}/images/og-home.png`,
    schemaType: 'Organization',
  },
  '/landing': {
    title: 'V FLOW AI — Features & Pricing',
    description: 'Explore V FLOW AI features: Text-to-Speech, Voice Cloning, Audio Studio, Novel Publishing. Start free, scale with your needs.',
    canonicalPath: '/landing',
    ogImage: `${BASE_URL}/images/og-features.png`,
    schemaType: 'WebPage',
  },
  '/landing/features': {
    title: 'V FLOW AI Features — TTS, Voice Cloning & Audio Studio',
    description: 'Full-featured AI voice studio: 100+ voices, real-time TTS, voice cloning, audio watermarking, batch processing, and novel audio publishing.',
    canonicalPath: '/landing/features',
    schemaType: 'WebPage',
  },
  '/landing/pricing': {
    title: 'V FLOW AI Pricing — Free to Scale Plans',
    description: 'Flexible pricing from Free to Scale. Pay-as-you-grow with VF tokens, voice cloning credits, and monthly text limits for every budget.',
    canonicalPath: '/landing/pricing',
    schemaType: 'WebPage',
  },
  '/billing': {
    title: 'V FLOW AI Billing — Plans & Subscriptions',
    description: 'Manage your V FLOW AI subscription, view billing history, download receipts, and upgrade your plan.',
    canonicalPath: '/billing',
    schemaType: 'WebPage',
    robots: 'noindex, nofollow',
  },
  '/legal': {
    title: 'V FLOW AI — Legal & Terms',
    description: 'V FLOW AI terms of service, privacy policy, data processing agreement, and legal compliance information.',
    canonicalPath: '/legal',
    schemaType: 'WebPage',
  },
  '/legal/privacy': {
    title: 'V FLOW AI Privacy Policy',
    description: 'How V FLOW AI collects, uses, and protects your personal data. Our commitment to your privacy and data security.',
    canonicalPath: '/legal/privacy',
    schemaType: 'WebPage',
  },
  '/legal/terms': {
    title: 'V FLOW AI Terms of Service',
    description: 'Terms and conditions for using V FLOW AI services, including acceptable use, billing, and intellectual property.',
    canonicalPath: '/legal/terms',
    schemaType: 'WebPage',
  },
  '/app/login': {
    title: 'V FLOW AI — Sign In',
    description: 'Sign in to your V FLOW AI account to access the studio, library, and voice cloning features.',
    canonicalPath: '/app/login',
    robots: 'noindex, nofollow',
  },
  '/library': {
    title: 'V FLOW AI — Your Library',
    description: 'Access your V FLOW AI book library, manage your novel collection, and continue reading where you left off.',
    canonicalPath: '/library',
    robots: 'noindex, nofollow',
  },
};

function getPageSeo(pathname: string): SeoConfig {
  return PAGE_SEO[pathname] ?? PAGE_SEO['/']!;
}

// ─── SEO Meta Tags (Head Injection) ───────────────────────────────────

export function meta({ location }: { location: { pathname: string } }) {
  const seo = getPageSeo(location.pathname);
  const canonicalUrl = `${BASE_URL}${seo.canonicalPath}`;

  return [
    // Basic
    { title: seo.title },
    { name: 'description', content: seo.description },
    { tagName: 'link', rel: 'canonical', href: canonicalUrl },
    { name: 'robots', content: seo.robots ?? 'index, follow' },

    // Open Graph
    { property: 'og:title', content: seo.title },
    { property: 'og:description', content: seo.description },
    { property: 'og:url', content: canonicalUrl },
    { property: 'og:site_name', content: SITE_NAME },
    { property: 'og:type', content: 'website' },
    { property: 'og:image', content: seo.ogImage ?? DEFAULT_OG_IMAGE },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:locale', content: 'en_US' },

    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:site', content: TWITTER_HANDLE },
    { name: 'twitter:title', content: seo.title },
    { name: 'twitter:description', content: seo.description },
    { name: 'twitter:image', content: seo.ogImage ?? DEFAULT_OG_IMAGE },
  ];
}

// ─── JSON-LD Structured Data ──────────────────────────────────────────

export function JsonLd({ pathname }: { pathname: string }) {
  const seo = getPageSeo(pathname);
  const canonicalUrl = `${BASE_URL}${seo.canonicalPath}`;

  const organizationSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: BASE_URL,
    logo: `${BASE_URL}/brand-logo.svg`,
    description: 'AI-powered voice and audio studio for creators.',
    foundingDate: '2024',
    sameAs: [
      'https://twitter.com/vflowai',
      'https://github.com/vflowai',
    ],
  };

  const webpageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: seo.title,
    description: seo.description,
    url: canonicalUrl,
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      logo: `${BASE_URL}/brand-logo.svg`,
    },
  };

  // BreadcrumbList for crawlers
  const breadcrumbs = seo.canonicalPath.split('/').filter(Boolean);
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: BASE_URL },
      ...breadcrumbs.map((crumb, i) => ({
        '@type': 'ListItem' as const,
        position: i + 2,
        name: crumb.charAt(0).toUpperCase() + crumb.slice(1),
        item: `${BASE_URL}/${breadcrumbs.slice(0, i + 1).join('/')}`,
      })),
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(
            seo.schemaType === 'Organization'
              ? [organizationSchema, breadcrumbSchema]
              : [webpageSchema, breadcrumbSchema]
          ),
      }}
    />
  );
}

// ─── SEO Component (For use in route components) ─────────────────────

interface SeoHeadProps {
  /** Override the auto-detected page title */
  title?: string;
  /** Override the auto-detected description */
  description?: string;
  /** Override the canonical path */
  canonicalPath?: string;
}

export function SeoHead({ title, description, canonicalPath }: SeoHeadProps) {
  const location = useLocation();
  // This is used for client-side route changes after SSR
  useEffect(() => {
    const seo = getPageSeo(canonicalPath ?? location.pathname);
    document.title = title ?? seo.title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', description ?? seo.description);

    // Update canonical URL
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute('href', `${BASE_URL}${canonicalPath ?? seo.canonicalPath}`);
    }
  }, [location.pathname, title, description, canonicalPath]);

  return null; // This is a head-only component
}
