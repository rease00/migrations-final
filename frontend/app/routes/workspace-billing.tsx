import React, { useEffect } from "react";
import { useNavigate } from "react-router";
import { useUser } from "../../src/features/auth/context/UserContext";
import { WorkspaceRouteEntryScreen } from "../../src/app/workspace/WorkspaceRouteEntryScreen";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/workspace-billing";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Billing | V-Flow AI" },
    { name: "description", content: "Manage your V-Flow AI billing, usage, and tokens." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading Billing…" />;
}

export default function WorkspaceBillingRoute() {
  const navigate = useNavigate();
  const { isAuthenticated, authReady } = useUser();

  // If user is authenticated, redirect to studio with billing modal open
  useEffect(() => {
    if (authReady && isAuthenticated) {
      navigate("/app/studio?billing_open=1", { replace: true });
    }
  }, [authReady, isAuthenticated, navigate]);

  return (
    <React.Suspense fallback={<RouteLoadingShell label="Loading Billing…" />}>
      <WorkspaceRouteEntryScreen
        eyebrow="Billing workspace"
        loadingLabel="Opening Billing"
        loadingDescription="Loading your usage, token balance, and checkout history."
        signInTitle="Sign in to open Billing"
        signInDescription="Access your usage, token balance, and checkout history."
        loadingBadges={[
          { label: "Balance", value: "Loading" },
          { label: "Usage", value: "Syncing" },
          { label: "History", value: "Ready" },
        ]}
      />
    </React.Suspense>
  );
}
