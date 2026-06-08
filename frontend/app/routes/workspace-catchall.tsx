import React from "react";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/workspace-catchall";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Workspace | V FLOW AI" },
    { name: "description", content: "Your V FLOW AI creative workspace." },
  ];
}

const WorkspaceScreen = React.lazy(() =>
  import("../../src/app/workspace/WorkspaceScreen").then((m) => ({ default: m.WorkspaceScreen }))
);

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading workspace…" />;
}

export default function WorkspaceCatchallRoute() {
  return (
    <React.Suspense fallback={<RouteLoadingShell label="Loading workspace…" />}>
      <WorkspaceScreen />
    </React.Suspense>
  );
}
