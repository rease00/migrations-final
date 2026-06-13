import { useLocation } from "react-router";
import { useEffect } from "react";
import { RouteErrorBoundary } from "../../src/ui/RouteErrorBoundary";

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export default function UpcomingSoon() {
  const location = useLocation();

  useEffect(() => {
    document.title = "Coming Soon — V-Flow AI";
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0a0a0f] px-4">
      <div className="mx-auto max-w-lg text-center">
        {/* Logo */}
        <div className="mb-8 flex items-center justify-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-purple-500 text-sm font-bold text-white">
            V
          </div>
          <span className="text-xl font-semibold text-white">V-Flow AI</span>
        </div>

        {/* Icon */}
        <div className="mb-6 flex justify-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500/20 to-purple-500/20 ring-1 ring-white/10">
            <svg className="h-10 w-10 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m6.75 12l-3-3m0 0l-3 3m3-3v6m-1.5-15H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
            </svg>
          </div>
        </div>

        <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
          Coming Soon
        </h1>
        <p className="mt-4 text-lg text-slate-400">
          We're building something amazing. This feature is under development and will be available soon.
        </p>
        
        <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <a
            href="/app/studio"
            className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-white px-8 text-sm font-semibold text-black shadow-sm hover:bg-slate-200 transition-all sm:w-auto"
          >
            Go to Studio
          </a>
          <a
            href="/"
            className="inline-flex h-12 w-full items-center justify-center rounded-xl border border-white/10 px-8 text-sm font-medium text-white hover:bg-white/5 transition-all sm:w-auto"
          >
            Back to Home
          </a>
        </div>

        {/* SEO metadata */}
        <div className="mt-12 text-xs text-slate-600">
          <p>V-Flow AI — AI-powered voice studio</p>
        </div>
      </div>
    </div>
  );
}
