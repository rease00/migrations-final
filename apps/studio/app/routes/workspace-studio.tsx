import React from "react";
import { WorkspaceRouteEntryScreen } from "../../src/app/workspace/WorkspaceRouteEntryScreen";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/workspace-studio";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Studio | V FLOW AI" },
    { name: "description", content: "Your V FLOW AI creative studio workspace." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading Studio…" />;
}

export default function WorkspaceStudioRoute() {
  return (
    <React.Suspense fallback={<RouteLoadingShell label="Loading Studio…" />}>
      <WorkspaceRouteEntryScreen
        eyebrow="Studio workspace"
        loadingLabel="Opening Studio"
        loadingDescription="Preparing your creative workspace and restoring your session."
        signInTitle="Sign in to open Studio"
        signInDescription="Access your drafts, engine controls, and generation history."
        loadingBadges={[
          { label: "Studio", value: "Ready" },
          { label: "Voices", value: "Synced" },
          { label: "History", value: "Loading" },
        ]}
      />
    </React.Suspense>
  );
}
