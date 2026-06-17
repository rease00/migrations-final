import React from "react";
import { WorkspaceRouteEntryScreen } from "../../src/app/workspace/WorkspaceRouteEntryScreen";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/workspace-admin";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Admin | V-Flow AI" },
    { name: "description", content: "V-Flow AI operational controls and audit tooling." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading Admin…" />;
}

export default function WorkspaceAdminRoute() {
  return (
    <React.Suspense fallback={<RouteLoadingShell label="Loading Admin…" />}>
      <WorkspaceRouteEntryScreen
        eyebrow="Admin workspace"
        loadingLabel="Opening Admin"
        loadingDescription="Loading operational controls and audit tooling."
        signInTitle="Sign in to open Admin"
        signInDescription="Access operational controls and audit tooling."
        loadingBadges={[
          { label: "System", value: "Loading" },
          { label: "Audit", value: "Ready" },
          { label: "Alerts", value: "Active" },
        ]}
      />
    </React.Suspense>
  );
}
