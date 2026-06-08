import { redirect } from "react-router";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";
import type { Route } from "./+types/writing";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Writing Studio | V FLOW AI" },
    { name: "description", content: "Write and edit your novels with AI-powered assistance in V FLOW AI." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Redirecting…" />;
}

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const path = url.pathname;
  
  let target = "/novel";
  
  if (path.includes("writing")) {
    target = "/studio/writing";
  } else if (path.includes("studio")) {
    target = "/studio";
  } else if (path.includes("library")) {
    target = "/novel/library";
  } else if (path.includes("profile")) {
    target = "/settings/profile";
  } else if (path.includes("account")) {
    target = "/settings/account";
  }

  return redirect(`${target}${url.search}`);
}

export default function GenericRedirect() {
  return null;
}
