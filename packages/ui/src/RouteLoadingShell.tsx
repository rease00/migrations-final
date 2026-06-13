import { RouteLoadingFallback } from "./RouteLoadingFallback";

export interface RouteLoadingShellProps {
  label?: string;
  testId?: string;
}

/**
 * Route-level `HydrateFallback` shell.
 *
 * Delegates to the standard `RouteLoadingFallback` so the route module
 * can stay tiny while we keep a single canonical loading experience.
 */
export function RouteLoadingShell({
  label = "Loading…",
  testId,
}: RouteLoadingShellProps) {
  return (
    <RouteLoadingFallback
      variant="default"
      label={label}
      testId={testId ?? "route-loading-shell"}
    />
  );
}
