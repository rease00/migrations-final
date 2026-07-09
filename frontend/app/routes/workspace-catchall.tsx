import React from "react";
import { Link } from "react-router";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";
import type { Route } from "./+types/workspace-catchall";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Coming Soon | V-Flow AI" },
    { name: "description", content: "This workspace section is coming soon." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export default function WorkspaceCatchallRoute() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center px-4 text-center">
      {/* eslint-disable-next-line react/no-danger — compile-time constant JSON-LD, no user input */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: "V-Flow AI Studio",
            url: "https://v-flow-ai.com/app/studio",
            applicationCategory: "MultimediaApplication",
          }),
        }}
      />
      <div className="mb-6 text-6xl font-bold text-[color:var(--vf-accent-primary)] opacity-30">
        404
      </div>
      <h1 className="mb-3 text-2xl font-bold text-[color:var(--vf-text)]">
        Coming Soon
      </h1>
      <p className="mb-8 max-w-md text-[color:var(--vf-text-muted)]">
        This section of the workspace is under development and will be available
        soon. In the meantime, head back to the Studio to continue your work.
      </p>
      <Link
        to="/app/studio"
        className="rounded-xl bg-[color:var(--vf-accent-primary)] px-6 py-3 font-semibold text-white shadow-lg transition-all hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--vf-accent-primary)] focus-visible:ring-offset-2"
      >
        Back to Studio
      </Link>
    </div>
  );
}
