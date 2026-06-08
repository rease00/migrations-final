import { NovelAppRoutePage } from "../../src/app/routes/NovelAppRoutePage";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/novel-writing";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Novel Writing Studio | V FLOW AI" },
    { name: "description", content: "Write and edit your novels with AI-powered tools in V FLOW AI." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Opening writing studio…" />;
}

export default function NovelWritingRoute() {
  return <NovelAppRoutePage />;
}
