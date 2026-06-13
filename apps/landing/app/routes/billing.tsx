import type { MetaFunction } from "react-router";
import { FullAppProviders } from "../../src/app/providers/FullAppProviders";
import { PublicBillingPage } from "../../src/features/billing/PublicBillingPage";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading pricing…" />;
}

export const meta: MetaFunction = () => {
  return [
    { title: "Pricing & Plans — V FLOW AI" },
    { name: "description", content: "Affordable credit packs and flexible subscription tiers designed to fit any voice production workload. Scale dynamically from solo creator to large teams." },
    // OpenGraph SEO
    { property: "og:title", content: "Pricing & Plans — V FLOW AI" },
    { property: "og:description", content: "Affordable credit packs and flexible subscription tiers designed to fit any voice production workload." },
    { property: "og:url", content: "https://v-flow-ai.com/billing" },
    { property: "og:type", content: "website" },
  ];
};

export default function BillingRoute() {
  return (
    <FullAppProviders>
      <link rel="canonical" href="https://v-flow-ai.com/billing" />
      <PublicBillingPage />
    </FullAppProviders>
  );
}
