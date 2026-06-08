import { NovelAppRoutePage } from "../../src/app/routes/NovelAppRoutePage";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/novel-library";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Novel Library | V FLOW AI" },
    { name: "description", content: "Browse and discover novels in your V FLOW AI library." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Opening novel library…" />;
}

export default function NovelLibraryRoute() {
  return <NovelAppRoutePage />;
}
