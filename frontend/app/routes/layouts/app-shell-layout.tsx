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
import { DEFAULT_UI_BRAND_THEME } from "../../../src/shared/theme/brandThemes";

export default function AppShellLayout() {
  return (
    <div
      className="vf-app-layout relative isolate min-h-screen overflow-hidden bg-[color:var(--vf-bg)] text-[color:var(--vf-text)]"
      data-vf-app-shell
      data-vf-visual-ready="false"
      data-vf-brand-theme={DEFAULT_UI_BRAND_THEME}
      data-vf-theme-mode="dark"
      data-vf-resolved-theme="dark"
    >
      <AppThemeBootstrap />
      <AppShellVisualBootstrap />
      <LiveWallpaper mode="quality" />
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
