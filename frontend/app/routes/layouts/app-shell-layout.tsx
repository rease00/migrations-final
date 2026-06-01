import React from "react";
import { Outlet } from "react-router";
import { AppShellVisualBootstrap } from "../../../src/app/providers/AppShellVisualBootstrap";
import { AppThemeBootstrap } from "../../../src/app/providers/AppThemeBootstrap";
import { AppErrorBoundary } from "../../../src/app/errors/AppErrorBoundary";
import { UiV2FlagProvider } from "../../../src/features/feature-flags/UiV2FlagContext";
import { GenerationIndicator } from "../../../src/features/studio/v2/GenerationIndicator";
import { CommandPalette } from "../../../src/features/app-chrome/CommandPalette";
import { AppToaster } from "../../../src/features/app-chrome/AppToaster";
import { LiveWallpaper } from "../../../src/components/LiveWallpaper";
import { DevCanonicalHostRedirect } from "../../../src/components/DevCanonicalHostRedirect";
import { ServiceWorkerRegistrar } from "../../../src/components/ServiceWorkerRegistrar";
import { useUiStore } from "../../../src/features/workspace/stores/useUiStore";

export default function AppShellLayout() {
  const { uiBrandTheme, uiTheme, resolvedTheme, uiStaticMode } = useUiStore();
  return (
    <div
      className={`vf-app-layout relative isolate min-h-screen overflow-hidden bg-vf-bg text-vf-text ${resolvedTheme === 'light' ? 'vf-hybrid-light' : 'vf-hybrid-aod'}`}
      data-vf-app-shell
      data-vf-visual-ready="false"
      data-vf-brand-theme={uiBrandTheme}
      data-vf-theme-mode={uiTheme}
      data-vf-resolved-theme={resolvedTheme}
      suppressHydrationWarning
    >
      <AppThemeBootstrap />
      <AppShellVisualBootstrap />
      {!uiStaticMode && <LiveWallpaper mode="quality" />}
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
