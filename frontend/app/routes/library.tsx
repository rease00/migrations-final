import { NovelAppRoutePage } from "../../src/app/routes/NovelAppRoutePage";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/library";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Library | V FLOW AI" },
    { name: "description", content: "Browse and manage your V FLOW AI library." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading library…" />;
}

export default function LibraryRoute() {
  return <NovelAppRoutePage />;
}
