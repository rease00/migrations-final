import type { HeadersFunction, MetaFunction } from "react-router";
import { useParams } from "react-router";
import { LegalCenter } from "../../src/features/legal/LegalCenter";
import { resolveLegalDocument } from "../../src/features/legal/legalContent";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/legal";

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading legal document…" />;
}

export async function clientLoader({}: Route.ClientLoaderArgs) {
  return null;
}
clientLoader.hydrate = true as const;

// Performance: legal pages are static content that rarely changes. Cache
// aggressively at the edge to reduce Worker load.
export const headers: HeadersFunction = () => ({
  'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
  'Vary': 'Accept-Encoding',
});

export const meta: MetaFunction = ({ params }) => {
  const slug = params.slug;
  const doc = resolveLegalDocument(slug ? `/legal/${slug}` : '/legal');
  const title = doc?.title ? `${doc.title} — V-Flow AI Legal Center` : "Legal Agreements & Policies — V-Flow AI";
  const url = slug ? `https://v-flow-ai.com/legal/${slug}` : "https://v-flow-ai.com/legal";
  return [
    { title },
    { name: "description", content: "Terms of service, privacy policy, cookie policy, refund policy, and all legal guidelines of the V-Flow AI platform." },
    { property: "og:title", content: title },
    { property: "og:url", content: url },
    { property: "og:type", content: "website" },
  ];
};

export default function LegalRoute() {
  const { slug } = useParams();
  const activeDocument = resolveLegalDocument(slug ? `/legal/${slug}` : '/legal');
  return (
    <>
      <link rel="canonical" href={slug ? `https://v-flow-ai.com/legal/${slug}` : "https://v-flow-ai.com/legal"} />
      <LegalCenter activeDocument={activeDocument} />
    </>
  );
}
