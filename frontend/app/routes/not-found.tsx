import { Navigate } from "react-router";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { MetaArgs } from "react-router";

export function meta({}: MetaArgs) {
  return [
    { title: "Page Not Found | V FLOW AI" },
    { name: "description", content: "The page you're looking for could not be found." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell />;
}

export default function NotFoundRoute() {
  return <Navigate to="/landing" replace />;
}
