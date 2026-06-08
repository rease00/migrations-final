import type { MetaFunction } from "react-router";
import { ReaderRoutePage } from '@/app/routes/ReaderRoutePage';
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Opening reader…" />;
}

export const meta: MetaFunction = () => [
  { title: "Reader | V FLOW AI" },
  { name: "description", content: "Read and listen to AI-narrated novels and books on V FLOW AI Reader." },
];

export default function ReaderRoute() {
  return <ReaderRoutePage />;
}
