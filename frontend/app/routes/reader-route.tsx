import { ReaderRoutePage } from "../../src/app/routes/ReaderRoutePage";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/reader-route";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Reader | V FLOW AI" },
    { name: "description", content: "Read your novels with the V FLOW AI immersive reader." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Opening reader…" />;
}

export default function ReaderRoute() {
  return <ReaderRoutePage />;
}
