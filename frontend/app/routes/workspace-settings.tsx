import React from "react";
import { WorkspaceRouteEntryScreen } from "../../src/app/workspace/WorkspaceRouteEntryScreen";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/workspace-settings";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Settings | V-Flow AI" },
    { name: "description", content: "Manage your V-Flow AI workspace settings and preferences." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading Settings…" />;
}

export default function WorkspaceSettingsRoute() {
  return (
    <React.Suspense fallback={<RouteLoadingShell label="Loading Settings…" />}>
      <WorkspaceRouteEntryScreen
        eyebrow="Settings workspace"
        loadingLabel="Opening Settings"
        loadingDescription="Loading your preferences and configuration."
        signInTitle="Sign in to open Settings"
        signInDescription="Manage your workspace settings and preferences."
        loadingBadges={[
          { label: "Preferences", value: "Loading" },
          { label: "Account", value: "Synced" },
          { label: "Security", value: "Ready" },
        ]}
      />
    </React.Suspense>
  );
}
