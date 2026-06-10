// Redirect-only route — no UI rendered
import { Navigate, useLocation } from "react-router";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/legacy-redirect";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Redirecting... | V FLOW AI" },
    {
      name: "description",
      content: "Redirecting to the new V FLOW AI experience.",
    },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Redirecting…" />;
}

export default function LegacyRedirect() {
  const location = useLocation();
  const target = `/app${location.pathname}${location.search}`;
  return <Navigate to={target} replace />;
}
