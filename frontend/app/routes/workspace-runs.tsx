import React from "react";
import { WorkspaceRouteEntryScreen } from "../../src/app/workspace/WorkspaceRouteEntryScreen";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/workspace-runs";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Runs | V-Flow AI" },
    { name: "description", content: "Your V-Flow AI job history and queue status." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading Runs…" />;
}

export default function WorkspaceRunsRoute() {
  return (
    <React.Suspense fallback={<RouteLoadingShell label="Loading Runs…" />}>
      <WorkspaceRouteEntryScreen
        eyebrow="Runs workspace"
        loadingLabel="Opening Runs"
        loadingDescription="Loading your job history and queue status."
        signInTitle="Sign in to open Runs"
        signInDescription="Access your job history and queue status."
        loadingBadges={[
          { label: "Queue", value: "Ready" },
          { label: "History", value: "Loading" },
          { label: "Status", value: "Synced" },
        ]}
      />
    </React.Suspense>
  );
}
