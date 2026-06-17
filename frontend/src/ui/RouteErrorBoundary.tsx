import { isRouteErrorResponse, useRouteError } from "react-router";
import { reportFrontendError } from "../shared/telemetry/frontendErrors";
import { cn } from "./cn";

interface RouteErrorFallbackProps {
  error: unknown;
  className?: string;
}

function getErrorMessage(error: unknown): string {
  if (isRouteErrorResponse(error)) {
    const status = error.status;
    const statusText = error.statusText || "Error";
    const data =
      typeof error.data === "string"
        ? error.data
        : error.data && typeof error.data === "object" && "message" in error.data
          ? String((error.data as { message?: unknown }).message)
          : "";
    return data ? `${status} ${statusText} — ${data}` : `${status} ${statusText}`;
  }
  if (error instanceof Error) {
    return error.message || error.name || "Unknown error";
  }
  if (typeof error === "string") {
    return error;
  }
  return "An unexpected error occurred.";
}

function getErrorTitle(error: unknown): string {
  if (isRouteErrorResponse(error)) {
    if (error.status === 404) return "Page not found";
    if (error.status === 401) return "Sign-in required";
    if (error.status === 403) return "Access denied";
    if (error.status >= 500) return "Server error";
    return `Request failed (${error.status})`;
  }
  return "Something went wrong";
}

function RouteErrorFallback({ error, className }: RouteErrorFallbackProps) {
  const title = getErrorTitle(error);
  const message = getErrorMessage(error);

  // Report via telemetry — non-blocking
  if (typeof window !== "undefined") {
    const route = window.location.pathname;
    void reportFrontendError({
      message: String(message),
      route,
      component: "RouteErrorBoundary",
      severity: "error",
      metadata: {
        errorTitle: title,
        isRouteError: isRouteErrorResponse(error),
      },
    });
  }

  // Structured console log as fallback
  if (typeof console !== "undefined" && error) {
    // eslint-disable-next-line no-console
    console.error("[route.error]", JSON.stringify({
      title,
      message,
      route: typeof window !== "undefined" ? window.location.pathname : "ssr",
    }), error);
  }

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={cn(
        "flex min-h-[40dvh] w-full items-center justify-center bg-[var(--vf-bg)] p-6 text-[var(--vf-color-text,#e3e8ef)]",
        className,
      )}
      data-testid="route-error-boundary"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[var(--vf-surface-soft)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-2 w-2 shrink-0 rounded-full bg-cyan-400"
          />
          <h1 className="text-base font-semibold text-white">{title}</h1>
        </div>
        <p className="mb-4 text-sm text-slate-400">
          The page hit an error while loading. You can retry or return to the
          home page.
        </p>
        <pre
          className="max-h-32 overflow-auto rounded-md border border-white/10 bg-[var(--vf-bg)] px-3 py-2 text-xs leading-relaxed text-rose-200/80"
        >
          {title === "Server error"
            ? "A server error occurred. Our team has been notified."
            : "An unexpected error occurred. Please try again."}
        </pre>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-semibold text-cyan-400 transition hover:bg-cyan-400/20"
          >
            Reload
          </button>
          <a
            href="/"
            className="rounded-md border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-white/30 hover:text-white"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export function RouteErrorBoundary() {
  const error = useRouteError();
  return <RouteErrorFallback error={error} />;
}
