
import { Spinner } from "./Spinner";
import { cn } from "./cn";

/**
 * Standardized suspense fallback for route-level code splitting.
 *
 * Use as a drop-in replacement for `fallback={null}` so the user sees
 * meaningful loading state instead of a blank white/dark screen during
 * chunk load.
 *
 * Variants:
 *  - default: full-page centered spinner
 *  - inline: small inline spinner with optional label
 *  - panel: fills parent container with a glass-panel skeleton
 */
export interface RouteLoadingFallbackProps {
  variant?: "default" | "inline" | "panel";
  label?: string;
  className?: string;
  testId?: string;
}

export function RouteLoadingFallback({
  variant = "default",
  label = "Loading…",
  className,
  testId = "route-loading-fallback",
}: RouteLoadingFallbackProps) {
  if (variant === "inline") {
    return (
      <div
        className={cn("inline-flex items-center gap-2 text-sm text-[var(--vf-color-text-muted)]", className)}
        role="status"
        aria-live="polite"
        aria-label={label}
        data-testid={testId}
      >
        <Spinner size="sm" />
        <span>{label}</span>
      </div>
    );
  }

  if (variant === "panel") {
    return (
      <div
        className={cn(
          "flex h-full w-full items-center justify-center rounded-2xl border border-[color:var(--vf-border)]/40",
          "bg-[color:var(--vf-surface)]/40 backdrop-blur-sm",
          className,
        )}
        role="status"
        aria-live="polite"
        aria-label={label}
        data-testid={testId}
      >
        <Spinner size="md" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex min-h-[40dvh] w-full items-center justify-center",
        className,
      )}
      role="status"
      aria-live="polite"
      aria-label={label}
      data-testid={testId}
    >
      <div className="flex flex-col items-center gap-3">
        <Spinner size="lg" />
        <p className="text-sm font-medium text-[var(--vf-color-text-muted)]">
          {label}
        </p>
      </div>
    </div>
  );
}
