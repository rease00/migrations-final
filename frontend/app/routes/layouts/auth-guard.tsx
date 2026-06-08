import React from "react";
import { Outlet, useNavigate } from "react-router";
import { Loader2 } from "lucide-react";
import { useOptionalUser } from "../../../src/features/auth/context/UserContext";
import { RouteErrorBoundary } from "../../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/layouts/auth-guard";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "V FLOW AI" },
    { name: "description", content: "Sign in to access your V FLOW AI workspace." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Checking sign-in…" />;
}

export default function AuthGuard() {
  const context = useOptionalUser();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (context && context.authReady && !context.user?.uid) {
      const nextPath = window.location.pathname + window.location.search;
      navigate(`/app/login?mode=login&next=${encodeURIComponent(nextPath)}`, { replace: true });
    }
  }, [context, navigate]);

  if (!context || !context.authReady) {
    return (
      <div role="status" aria-label="Checking authentication…" className="flex min-h-[100dvh] items-center justify-center bg-[color:var(--vf-bg)] text-blue-400">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!context.user?.uid) {
    return null;
  }

  return <Outlet />;
}
