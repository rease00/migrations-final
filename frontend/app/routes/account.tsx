// Redirect-only route — no UI rendered
import { Navigate } from "react-router";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/account";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Account Settings | V-Flow AI" },
    {
      name: "description",
      content: "Manage your V-Flow AI account settings and preferences.",
    },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell />;
}

export default function AccountRoute() {
  return <Navigate to="/app/profile" replace />;
}
