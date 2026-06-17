import { OfflinePageRoute } from "../../src/app/routes/OfflinePageRoute";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/offline";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Offline | V-Flow AI" },
    { name: "description", content: "You are offline. Some V-Flow AI features may be unavailable." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Restoring offline view…" />;
}

export async function clientLoader({}: Route.ClientLoaderArgs) {
  return null;
}
clientLoader.hydrate = true as const;

export default function OfflineRoute() {
  return <OfflinePageRoute />;
}
