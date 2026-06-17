import { LoginPageRoute } from "../../src/app/routes/LoginPageRoute";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/login";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Sign In | V-Flow AI" },
    { name: "description", content: "Sign in to your V-Flow AI account." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Preparing sign-in…" />;
}

export async function clientLoader({}: Route.ClientLoaderArgs) {
  return null;
}
clientLoader.hydrate = true as const;

export default function LoginRoute() {
  return <LoginPageRoute />;
}
