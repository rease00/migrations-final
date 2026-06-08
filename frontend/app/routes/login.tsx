import { LoginPageRoute } from "../../src/app/routes/LoginPageRoute";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/login";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Sign In | V FLOW AI" },
    { name: "description", content: "Sign in to your V FLOW AI account." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Preparing sign-in…" />;
}

export default function LoginRoute() {
  return <LoginPageRoute />;
}
