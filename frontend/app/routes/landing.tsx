import type { MetaFunction } from "react-router";
import { FullAppProviders } from "../../src/app/providers/FullAppProviders";
import { PublicLandingPage } from "../../src/features/landing/PublicLandingPage";

export const meta: MetaFunction = ({ params }) => {
  const tab = params.tab;
  const title = tab === 'single-voice'
    ? 'Single Voice | Voice Flow — V FLOW AI'
    : tab === 'multi-voice'
      ? 'Multi-Voice | Voice Flow — V FLOW AI'
      : 'V FLOW AI — Next-Gen Voice Production Studio';
  
  const url = tab ? `https://v-flow-ai.com/landing/${tab}` : 'https://v-flow-ai.com/landing';

  return [
    { title },
    { name: "description", content: "V FLOW AI helps creators write scripts, assign AI voices across 30+ languages, direct delivery with prompts, and render production-ready audio instantly." },
    // OpenGraph SEO
    { property: "og:title", content: title },
    { property: "og:description", content: "Write scripts, assign AI voices, direct delivery with prompts, and render production-ready audio in a single tool." },
    { property: "og:url", content: url },
    { property: "og:type", content: "website" },
    { property: "og:image", content: "https://v-flow-ai.com/marketing_v2.png" },
    // Twitter SEO
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: "Write scripts, assign AI voices, direct delivery with prompts, and render production-ready audio in a single tool." },
    { name: "twitter:image", content: "https://v-flow-ai.com/marketing_v2.png" },
  ];
};

export default function LandingRoute() {
  return (
    <FullAppProviders>
      <link rel="canonical" href="https://v-flow-ai.com/landing" />
      <PublicLandingPage />
    </FullAppProviders>
  );
}
