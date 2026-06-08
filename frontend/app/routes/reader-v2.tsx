import { ReaderShellV2RoutePage } from "../../src/app/routes/ReaderShellV2RoutePage";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/reader-v2";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Reader | V FLOW AI" },
    { name: "description", content: "Read your novels with the V FLOW AI reader." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Opening reader…" />;
}

export default function ReaderV2Route() {
  return <ReaderShellV2RoutePage />;
}
