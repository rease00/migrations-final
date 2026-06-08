import { UserIdSetupRoutePage } from "../../src/app/routes/UserIdSetupRoutePage";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/user-id-setup";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Account Setup | V FLOW AI" },
    { name: "description", content: "Set up your V FLOW AI account and username." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Setting up your profile…" />;
}

export default function UserIdSetupRoute() {
  return <UserIdSetupRoutePage />;
}
