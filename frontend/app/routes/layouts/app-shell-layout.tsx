import React from "react";
import { Suspense } from "react";
import { Outlet, useRouteLoaderData } from "react-router";
import { AppShellVisualBootstrap } from "../../../src/app/providers/AppShellVisualBootstrap";
import { AppErrorBoundary } from "../../../src/app/errors/AppErrorBoundary";
import { UiV2FlagProvider } from "../../../src/features/feature-flags/UiV2FlagContext";
import { GenerationIndicator } from "../../../src/features/studio/v2/GenerationIndicator";
import { AppToaster } from "../../../src/features/app-chrome/AppToaster";
// NOTE: DevCanonicalHostRedirect and ServiceWorkerRegistrar are rendered in
// app/root.tsx for ALL routes — do NOT duplicate them here.
import { useUiStore } from "../../../src/features/workspace/stores/useUiStore";
import { RouteErrorBoundary } from "../../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../../src/ui/RouteLoadingShell";
import type { RootLoaderData } from "../../root";
import type { Route } from "./+types/layouts/app-shell-layout";

const LiveWallpaper = React.lazy(() =>
  import("../../../src/components/LiveWallpaper").then((m) => ({
    default: m.LiveWallpaper,
  })),
);

const CommandPalette = React.lazy(() =>
  import("../../../src/features/app-chrome/CommandPalette").then((m) => ({
    default: m.CommandPalette,
  })),
);

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Booting workspace…" />;
}

export function meta({}: Route.MetaArgs) {
  return [
    { title: "V FLOW AI" },
    { name: "description", content: "Your V FLOW AI creative workspace." },
  ];
}

export default function AppShellLayout() {
  const rootData = useRouteLoaderData<RootLoaderData>("root");
  const { uiBrandTheme, uiStaticMode } = useUiStore();
  // Use the Zustand store as source of truth (hydrated from SSR on first
  // render).  The `?? rootData` fallback is only needed during SSR before
  // the store is hydrated — once the client mounts, the store always wins.
  const brandTheme = uiBrandTheme || rootData?.brandTheme || "vflow";
  return (
    <div
      className="vf-app-layout relative isolate min-h-[100dvh] overflow-hidden bg-vf-bg text-vf-text"
      data-vf-app-shell
      data-vf-visual-ready="false"
      data-vf-brand-theme={brandTheme}
    >
      <AppShellVisualBootstrap />
      <div className="contents">
        <Suspense fallback={null}>
          <LiveWallpaper
            mode={uiStaticMode ? "saver" : "quality"}
            active={!uiStaticMode}
          />
        </Suspense>
      </div>
      <div className="relative z-[1]">
        <AppErrorBoundary>
          <UiV2FlagProvider>
            <Outlet />
            <GenerationIndicator />
            <Suspense fallback={null}>
              <CommandPalette />
            </Suspense>
            <AppToaster />
          </UiV2FlagProvider>
        </AppErrorBoundary>
      </div>
    </div>
  );
}
