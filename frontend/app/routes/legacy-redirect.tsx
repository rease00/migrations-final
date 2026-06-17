import { data } from "react-router";
import { Link } from "react-router";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import { LEGACY_REDIRECTS } from "@/shared/routing/redirects";
import type { Route } from "./+types/legacy-redirect";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "404 — Page Not Found | V-Flow AI" },
    { name: "description", content: "The page you're looking for doesn't exist." },
    { robots: "noindex, nofollow" },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading…" />;
}

/**
 * 404 catch-all + legacy redirect handler.
 * First checks LEGACY_REDIRECTS for moved/purged pages,
 * then shows a proper 404 page for truly unknown routes.
 */
export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const pathname = url.pathname;
  
  // Telemetry/ops endpoints that don't match any route — return 200 silently
  if (pathname.startsWith("/api/v1/ops/")) {
    return new Response(null, { status: 200 });
  }
  
  // Check legacy redirects first
  for (const rule of LEGACY_REDIRECTS) {
    if (rule.type === 'exact' && pathname === rule.from) {
      return new Response(null, { status: rule.status, headers: { Location: rule.to } });
    }
    if (rule.type === 'prefix' && pathname.startsWith(rule.from)) {
      return new Response(null, { status: rule.status, headers: { Location: rule.to } });
    }
    if (rule.type === 'wildcard' && pathname.startsWith(rule.from.replace('/*', ''))) {
      return new Response(null, { status: rule.status, headers: { Location: rule.to } });
    }
  }
  
  // Return 404 status for all unmatched paths
  throw data(null, { status: 404 });
}

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center px-4 text-center">
      <h1 className="text-7xl font-bold text-vf-text-primary">404</h1>
      <h2 className="mt-4 text-2xl font-semibold text-vf-text-secondary">
        Page Not Found
      </h2>
      <p className="mt-2 max-w-md text-vf-text-tertiary">
        The page you are looking for does not exist or has been moved.
      </p>
      <div className="mt-8 flex flex-wrap gap-4 justify-center">
        <Link
          to="/"
          className="rounded-lg bg-vf-accent px-6 py-3 font-medium text-white transition-colors hover:bg-vf-accent-hover"
        >
          Go Home
        </Link>
        <Link
          to="/app/studio"
          className="rounded-lg border border-vf-border bg-vf-surface px-6 py-3 font-medium text-vf-text-primary transition-colors hover:bg-vf-surface-hover"
        >
          Open Studio
        </Link>
        <Link
          to="/billing"
          className="rounded-lg border border-vf-border bg-vf-surface px-6 py-3 font-medium text-vf-text-primary transition-colors hover:bg-vf-surface-hover"
        >
          View Plans
        </Link>
      </div>
    </div>
  );
}

/**
 * Action: Handle POST/DELETE/PATCH requests to unmatched routes
 * (e.g., frontend error telemetry, analytics pings)
 */
export async function action({ request }: Route.ActionArgs) {
  // Silent success for any unmatched POST — prevents 405 errors
  // that would show up in the console. Real API routes define their
  // own actions; anything that reaches here is a stray/legacy request.
  return new Response(null, { status: 200 });
}

export default function LegacyRedirect() {
  // HydrateFallback handles the redirect during SSR.
  // This component is never mounted in practice because the
  // loader redirects before rendering.
  return null;
}
