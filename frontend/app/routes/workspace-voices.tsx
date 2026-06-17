import React from "react";
import { WorkspaceRouteEntryScreen } from "../../src/app/workspace/WorkspaceRouteEntryScreen";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/workspace-voices";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Voices | V-Flow AI" },
    { name: "description", content: "Browse and manage your V-Flow AI voice library." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading Voices…" />;
}

export default function WorkspaceVoicesRoute() {
  return (
    <React.Suspense fallback={<RouteLoadingShell label="Loading Voices…" />}>
      <WorkspaceRouteEntryScreen
        eyebrow="Voices workspace"
        loadingLabel="Opening Voices"
        loadingDescription="Loading your voice tools, clone flows, and cast presets."
        signInTitle="Sign in to open Voices"
        signInDescription="Access your voice tools, clone flows, and cast presets."
        loadingBadges={[
          { label: "Voices", value: "Loading" },
          { label: "Clones", value: "Synced" },
          { label: "Library", value: "Ready" },
        ]}
      />
    </React.Suspense>
  );
}
