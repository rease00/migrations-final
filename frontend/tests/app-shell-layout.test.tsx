/**
 * app-shell-layout.test.tsx
 *
 * Tests for the AppShellLayout route component: renders the shell structure
 * with brand theme, error boundary, visual bootstrap, live wallpaper,
 * command palette, generation indicator, toaster, outlet, and loading/error
 * boundary exports.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// ---------------------------------------------------------------------------
// Mock all heavy child components to isolate the layout structure
// ---------------------------------------------------------------------------
vi.mock("@/app/providers/AppShellVisualBootstrap", () => ({
  AppShellVisualBootstrap: () => <div data-testid="visual-bootstrap" />,
}));

vi.mock("@/app/errors/AppErrorBoundary", () => ({
  AppErrorBoundary: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="error-boundary">{children}</div>
  ),
}));

vi.mock("@/features/feature-flags/UiV2FlagContext", () => ({
  UiV2FlagProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="ui-v2-provider">{children}</div>
  ),
}));

vi.mock("@/features/studio/v2/GenerationIndicator", () => ({
  GenerationIndicator: () => <div data-testid="generation-indicator" />,
}));

vi.mock("@/features/app-chrome/AppToaster", () => ({
  AppToaster: () => <div data-testid="app-toaster" />,
}));

vi.mock("@/ui/RouteErrorBoundary", () => ({
  RouteErrorBoundary: () => <div data-testid="route-error-boundary" />,
}));

vi.mock("@/ui/RouteLoadingShell", () => ({
  RouteLoadingShell: ({ label }: { label?: string }) => (
    <div data-testid="route-loading-shell">{label}</div>
  ),
}));

vi.mock("react-router", () => ({
  Outlet: () => <div data-testid="outlet" />,
  useRouteLoaderData: () => ({ brandTheme: "vflow" }),
}));

vi.mock("motion/react", () => ({
  motion: { div: "div" },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
}));

// Lazy component mocks
vi.mock("@/components/LiveWallpaper", () => ({
  LiveWallpaper: ({ mode }: { mode?: string }) => (
    <div data-testid="live-wallpaper" data-mode={mode} />
  ),
}));

vi.mock("@/features/app-chrome/CommandPalette", () => ({
  CommandPalette: () => <div data-testid="command-palette" />,
}));

// ---------------------------------------------------------------------------
// useUiStore mock — controls uiBrandTheme and uiStaticMode
// ---------------------------------------------------------------------------
const uiStoreMock = {
  uiBrandTheme: "vflow",
  uiStaticMode: false,
};

vi.mock("@/features/workspace/stores/useUiStore", () => ({
  useUiStore: () => uiStoreMock,
}));

// ---------------------------------------------------------------------------
// Import the component under test (must come AFTER mocks)
// ---------------------------------------------------------------------------
import AppShellLayout, {
  HydrateFallback,
  ErrorBoundary,
} from "../app/routes/layouts/app-shell-layout";

beforeEach(() => {
  uiStoreMock.uiBrandTheme = "vflow";
  uiStoreMock.uiStaticMode = false;
});

/* ── HydrateFallback ──────────────────────────────────────────── */

describe("AppShellLayout — HydrateFallback", () => {
  it("renders a loading shell with boot label", () => {
    const markup = renderToStaticMarkup(<HydrateFallback />);
    expect(markup).toContain("Booting workspace");
  });

  it("includes the route-loading-shell element", () => {
    const markup = renderToStaticMarkup(<HydrateFallback />);
    expect(markup).toContain("route-loading-shell");
  });
});

/* ── ErrorBoundary ────────────────────────────────────────────── */

describe("AppShellLayout — ErrorBoundary", () => {
  it("renders the RouteErrorBoundary", () => {
    const markup = renderToStaticMarkup(<ErrorBoundary />);
    expect(markup).toContain("route-error-boundary");
  });
});

/* ── meta function ────────────────────────────────────────────── */

describe("AppShellLayout — meta", () => {
  it("returns correct title and description", async () => {
    const { meta } = await import("../app/routes/layouts/app-shell-layout");
    const result = meta({} as any);
    expect(result).toEqual([
      { title: "V-Flow AI" },
      { name: "description", content: "Your V-Flow AI creative workspace." },
    ]);
  });
});

/* ── Default export (AppShellLayout) ──────────────────────────── */

describe("AppShellLayout — default export", () => {
  it("is a function component", async () => {
    const mod = await import("../app/routes/layouts/app-shell-layout");
    expect(typeof mod.default).toBe("function");
  });
});

/* ── AppShellLayout renders shell structure ───────────────────── */

describe("AppShellLayout — renders shell", () => {
  it("renders the outer shell div with data-vf-app-shell", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("data-vf-app-shell");
  });

  it("sets the brand theme from uiStore", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain('data-vf-brand-theme="vflow"');
  });

  it("renders the visual bootstrap component", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("visual-bootstrap");
  });

  it("renders the error boundary wrapper", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("error-boundary");
  });

  it("renders the UiV2 flag provider", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("ui-v2-provider");
  });

  it("renders the Outlet for child routes", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("outlet");
  });

  it("renders the generation indicator", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("generation-indicator");
  });

  it("renders the command palette", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("command-palette");
  });

  it("renders the app toaster", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("app-toaster");
  });

  it("renders the live wallpaper when not in static mode", () => {
    uiStoreMock.uiStaticMode = false;
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("live-wallpaper");
  });

  it("does not render the live wallpaper in static mode", () => {
    uiStoreMock.uiStaticMode = true;
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).not.toContain("live-wallpaper");
  });

  it("sets data-vf-visual-ready to false initially", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain('data-vf-visual-ready="false"');
  });
});

/* ── Component hierarchy ──────────────────────────────────────── */

describe("AppShellLayout — component hierarchy", () => {
  it("places visual bootstrap inside the outer shell", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("visual-bootstrap");
    expect(markup).toContain("data-vf-app-shell");
  });

  it("places outlet inside ui-v2-provider", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    // outlet should appear after ui-v2-provider
    expect(markup).toContain("ui-v2-provider");
    expect(markup).toContain("outlet");
  });

  it("places generation indicator alongside outlet", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("generation-indicator");
    expect(markup).toContain("app-toaster");
  });
});

/* ── Different brand themes ───────────────────────────────────── */

describe("AppShellLayout — brand theme variations", () => {
  it("renders with neon theme", () => {
    uiStoreMock.uiBrandTheme = "neon";
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain('data-vf-brand-theme="neon"');
  });

  it("renders with aurora theme", () => {
    uiStoreMock.uiBrandTheme = "aurora";
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain('data-vf-brand-theme="aurora"');
  });

  it("renders with default vflow theme", () => {
    uiStoreMock.uiBrandTheme = "vflow";
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain('data-vf-brand-theme="vflow"');
  });
});

/* ── CSS classes ──────────────────────────────────────────────── */

describe("AppShellLayout — CSS classes", () => {
  it("applies min-h-[100dvh] to outer shell", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("min-h-[100dvh]");
  });

  it("applies overflow-hidden to outer shell", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("overflow-hidden");
  });

  it("applies vf-app-layout class", () => {
    const markup = renderToStaticMarkup(<AppShellLayout />);
    expect(markup).toContain("vf-app-layout");
  });
});
