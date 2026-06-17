import { ProfileRoutePage } from "../../src/app/routes/ProfileRoutePage";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/profile";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Profile | V-Flow AI" },
    { name: "description", content: "View and edit your V-Flow AI profile." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading profile…" />;
}

export default function ProfileRoute() {
  return <ProfileRoutePage />;
}
