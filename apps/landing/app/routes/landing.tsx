import type { HeadersFunction, LoaderFunctionArgs, MetaFunction } from "react-router";
import { json } from "react-router";
import { FullAppProviders } from "../../src/app/providers/FullAppProviders";
import { PublicLandingPage } from "../../src/features/landing/PublicLandingPage";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading V FLOW AI…" />;
}

// Performance: cache the public landing page at the CDN edge for 5 minutes,
// with stale-while-revalidate for 1 hour. This dramatically reduces Worker
// invocations and TTFB for repeat visitors.
export const headers: HeadersFunction = () => ({
  'Cache-Control': 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600',
  'Vary': 'Accept-Encoding',
});

/**
 * SSR loader — returns SEO-relevant data that downstream consumers can use.
 * Having a loader registered also improves React Router's SSR rendering path.
 */
export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const canonical = url.pathname === '/'
    ? 'https://v-flow-ai.com'
    : `https://v-flow-ai.com${url.pathname}`;

  return json({
    canonical,
    siteName: 'V FLOW AI',
  });
}

export const meta: MetaFunction = ({ params, data }) => {
  const tab = params.tab;
  const title = tab === 'single-voice'
    ? 'Single Voice | Voice Flow — V FLOW AI'
    : tab === 'multi-voice'
      ? 'Multi-Voice | Voice Flow — V FLOW AI'
      : 'V FLOW AI — Next-Gen Voice Production Studio';

  const url = tab ? `https://v-flow-ai.com/landing/${tab}` : 'https://v-flow-ai.com/landing';
  const description = 'V FLOW AI helps creators write scripts, assign AI voices across 30+ languages, direct delivery with prompts, and render production-ready audio instantly.';
  const ogDescription = 'Write scripts, assign AI voices, direct delivery with prompts, and render production-ready audio in a single tool.';

  return [
    { title },
    { name: "description", content: description },
    { name: "keywords", content: "AI voice, text to speech, voice cloning, audio production, AI studio, voice generator, V FLOW AI" },
    { name: "robots", content: "index, follow" },
    { name: "googlebot", content: "index, follow" },
    // OpenGraph SEO
    { property: "og:title", content: title },
    { property: "og:description", content: ogDescription },
    { property: "og:url", content: url },
    { property: "og:type", content: "website" },
    { property: "og:image", content: "https://v-flow-ai.com/og-landing.png" },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:locale", content: "en_US" },
    { tag: "link", rel: "canonical", href: url },
    // Twitter SEO
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: ogDescription },
    { name: "twitter:image", content: "https://v-flow-ai.com/og-landing.png" },
  ];
};

export default function LandingRoute() {
  return (
    <FullAppProviders>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: "V-Flow AI",
            applicationCategory: "MultimediaApplication",
            operatingSystem: "Web",
            description: "AI-powered voice cloning and multi-speaker TTS platform",
            url: "https://v-flow-ai.com",
            offers: {
              "@type": "Offer",
              price: "0",
              priceCurrency: "USD",
            },
            author: {
              "@type": "Organization",
              name: "V-Flow AI",
            },
          }),
        }}
      />
      <PublicLandingPage />
    </FullAppProviders>
  );
}
