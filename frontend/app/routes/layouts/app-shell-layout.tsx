import React from "react";
import { Outlet, useRouteLoaderData } from "react-router";
import { AppShellVisualBootstrap } from "@/app/providers/AppShellVisualBootstrap";
import { AppErrorBoundary } from "@/app/errors/AppErrorBoundary";
import { UiV2FlagProvider } from "@/features/feature-flags/UiV2FlagContext";
import { ClientOnly } from "@/ui/ClientOnly";
const GenerationIndicator = React.lazy(() =>
  import("@/features/studio/v2/GenerationIndicator").then((m) => ({
    default: m.GenerationIndicator,
  })),
);
import { AppToaster } from "@/features/app-chrome/AppToaster";
// NOTE: DevCanonicalHostRedirect and ServiceWorkerRegistrar are rendered in
// app/root.tsx for ALL routes — do NOT duplicate them here.
import { useUiStore } from "@/features/workspace/stores/useUiStore";
import { useShallow } from "zustand/react/shallow";
import { RouteErrorBoundary } from "@/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "@/ui/RouteLoadingShell";
import type { RootLoaderData } from "../../root";
import type { Route } from "./+types/layouts/app-shell-layout";

const LiveWallpaper = React.lazy(() =>
  import("@/components/LiveWallpaper").then((m) => ({
    default: m.LiveWallpaper,
  })),
);

const CommandPalette = React.lazy(() =>
  import("@/features/app-chrome/CommandPalette").then((m) => ({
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
    { title: "V-Flow AI" },
    { name: "description", content: "Your V-Flow AI creative workspace." },
  ];
}

export default function AppShellLayout() {
  const rootData = useRouteLoaderData<RootLoaderData>("root");
  const { uiBrandTheme, uiStaticMode } = useUiStore(
    useShallow((s) => ({
      uiBrandTheme: s.uiBrandTheme,
      uiStaticMode: s.uiStaticMode,
    })),
  );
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
        <ClientOnly fallback={null}>
          {!uiStaticMode && <LiveWallpaper mode="quality" />}
        </ClientOnly>
      </div>
      <div className="relative z-[1]">
        <AppErrorBoundary>
          <UiV2FlagProvider>
            <Outlet />
            <ClientOnly fallback={null}>
              <GenerationIndicator />
            </ClientOnly>
            <ClientOnly fallback={null}>
              <CommandPalette />
            </ClientOnly>
            <AppToaster />
          </UiV2FlagProvider>
        </AppErrorBoundary>
      </div>
    </div>
  );
}
