import { OnboardingRoutePage } from "../../src/app/routes/OnboardingRoutePage";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/onboarding";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Welcome | V-Flow AI" },
    { name: "description", content: "Get started with V-Flow AI — set up your profile and preferences." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading onboarding…" />;
}

export default function OnboardingRoute() {
  return <OnboardingRoutePage />;
}
