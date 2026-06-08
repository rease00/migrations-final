import { ReaderRedirectRoutePage } from "../../src/app/routes/ReaderRedirectRoutePage";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/reader-redirect";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Redirecting... | V FLOW AI" },
    { name: "description", content: "Redirecting you to the reader in V FLOW AI." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Redirecting…" />;
}

export default function ReaderRedirectRoute() {
  return <ReaderRedirectRoutePage />;
}
