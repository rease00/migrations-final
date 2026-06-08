import { Navigate } from "react-router";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/not-found";

export function meta({}: Route.MetaArgs) {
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
