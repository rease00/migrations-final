import React from "react";
import { Outlet, useRouteLoaderData } from "react-router";
import { AppShellVisualBootstrap } from "../../../src/app/providers/AppShellVisualBootstrap";
import { AppErrorBoundary } from "../../../src/app/errors/AppErrorBoundary";
import { UiV2FlagProvider } from "../../../src/features/feature-flags/UiV2FlagContext";
import { GenerationIndicator } from "../../../src/features/studio/v2/GenerationIndicator";
import { CommandPalette } from "../../../src/features/app-chrome/CommandPalette";
import { AppToaster } from "../../../src/features/app-chrome/AppToaster";
import { LiveWallpaper } from "../../../src/components/LiveWallpaper";
import { DevCanonicalHostRedirect } from "../../../src/components/DevCanonicalHostRedirect";
import { ServiceWorkerRegistrar } from "../../../src/components/ServiceWorkerRegistrar";
import { useUiStore } from "../../../src/features/workspace/stores/useUiStore";
import { RouteErrorBoundary } from "../../../src/ui/RouteErrorBoundary";
import { RouteLoadingShell } from "../../../src/ui/RouteLoadingShell";
import type { RootLoaderData } from "../../root";
import type { Route } from "./+types/layouts/app-shell-layout";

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
  const { uiBrandTheme, uiTheme, resolvedTheme, uiStaticMode } = useUiStore();
  const brandTheme = rootData?.brandTheme ?? uiBrandTheme;
  const themeMode = rootData?.themeMode ?? uiTheme;
  const resolved = rootData?.resolvedTheme ?? resolvedTheme;
  return (
    <div
      className={`vf-app-layout relative isolate min-h-[100dvh] overflow-hidden bg-vf-bg text-vf-text ${resolved === 'light' ? 'vf-hybrid-light' : 'vf-hybrid-aod'}`}
      data-vf-app-shell
      data-vf-visual-ready="false"
      data-vf-brand-theme={brandTheme}
      data-vf-theme-mode={themeMode}
      data-vf-resolved-theme={resolved}
      suppressHydrationWarning
    >
      <AppShellVisualBootstrap />
      <div data-vf-static-mode={uiStaticMode} className="contents" suppressHydrationWarning>
        <LiveWallpaper mode={uiStaticMode ? 'saver' : 'quality'} active={!uiStaticMode} />
      </div>
      <DevCanonicalHostRedirect />
      <ServiceWorkerRegistrar />
      <div className="relative z-[1]">
        <AppErrorBoundary>
          <UiV2FlagProvider>
            <Outlet />
            <GenerationIndicator />
            <CommandPalette />
            <AppToaster />
          </UiV2FlagProvider>
        </AppErrorBoundary>
      </div>
    </div>
  );
}
