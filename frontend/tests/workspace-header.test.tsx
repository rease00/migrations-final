/**
 * workspace-header.test.tsx
 *
 * Tests for the WorkspaceHeader component: renders header, engine switcher,
 * mobile menu toggle, notifications badge, and appearance button.
 */

import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
vi.mock("@/features/workspace/stores/useUiStore", () => ({
  useUiStore: () => ({
    uiTheme: "dark",
    setUiTheme: vi.fn(),
    uiBrandTheme: "vflow",
    setUiBrandTheme: vi.fn(),
    uiMotionLevel: "rich",
    setUiMotionLevel: vi.fn(),
    uiStaticMode: false,
    setUiStaticMode: vi.fn(),
    uiFontScale: 1.0,
    setUiFontScale: vi.fn(),
    resolvedTheme: "dark",
  }),
}));

vi.mock("zustand/react/shallow", () => ({
  useShallow: (fn: any) => fn,
}));

vi.mock("motion/react", () => ({
  motion: { div: "div" },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/app/workspace/components/HoloCircle", () => ({
  HoloCircle: () => <div data-testid="holo-circle" />,
}));

vi.mock("../src/features/workspace/ui/AppearancePopover", () => ({
  AppearancePopover: () => <div data-testid="appearance-popover" />,
}));

import { WorkspaceHeader } from "../src/features/workspace/ui/WorkspaceHeader";

const defaultSettings = {
  voiceId: "en-US-AriaNeural",
  speed: 1.0,
  pitch: "Medium" as const,
  language: "en-US",
  engine: "VECTOR" as const,
  helperProvider: "LOCAL" as const,
};

const baseProps = {
  isPhone: false,
  isMobileMenuOpen: false,
  setIsMobileMenuOpen: vi.fn(),
  engineSwitchInProgress: false as boolean | string,
  settings: defaultSettings,
  activateTtsEngine: vi.fn().mockResolvedValue(undefined),
  isGenerating: false,
  hasUnlimitedAccess: false,
  currentEngineSpendable: 100,
  walletMonthlyFree: 50,
  walletMonthlyFreeLimit: 100,
  walletPaid: 200,
  vcSpendableBalance: 0,
  activePlanLabel: "Free",
  openBillingCenter: vi.fn(),
  unreadCount: 0,
  setCenterOpen: vi.fn(),
  v2HeaderEngineDropdownOpen: false,
  setV2HeaderEngineDropdownOpen: vi.fn(),
  v2HeaderEngineDropdownRef: { current: null },
  showToast: vi.fn(),
  activeGenerationEngine: "VECTOR" as const,
  setShowSettings: vi.fn(),
  v2RightPanelOpen: false,
};

/* ── Smoke / basic render ─────────────────────────────────────── */

describe("WorkspaceHeader — render", () => {
  it("renders the header element with correct class", () => {
    const markup = renderToStaticMarkup(<WorkspaceHeader {...baseProps} />);
    expect(markup).toContain("vf-app-shell-header");
  });

  it("renders 'Studio Workspace' title on desktop", () => {
    const markup = renderToStaticMarkup(<WorkspaceHeader {...baseProps} />);
    expect(markup).toContain("Studio Workspace");
  });

  it("renders 'V-Flow AI' title on phone", () => {
    const markup = renderToStaticMarkup(
      <WorkspaceHeader {...baseProps} isPhone={true} />
    );
    expect(markup).toContain("V-Flow AI");
  });

  it("renders the V2 badge", () => {
    const markup = renderToStaticMarkup(<WorkspaceHeader {...baseProps} />);
    expect(markup).toContain("V2");
  });
});

/* ── Engine switcher ──────────────────────────────────────────── */

describe("WorkspaceHeader — engine switcher", () => {
  it("shows 'Vector (Fast)' when engine is VECTOR", () => {
    const markup = renderToStaticMarkup(<WorkspaceHeader {...baseProps} />);
    expect(markup).toContain("Vector (Fast)");
  });

  it("shows 'Prime v2 (HQ)' when engine is PRIME", () => {
    const markup = renderToStaticMarkup(
      <WorkspaceHeader
        {...baseProps}
        settings={{ ...defaultSettings, engine: "PRIME" }}
      />
    );
    expect(markup).toContain("Prime v2 (HQ)");
  });

  it("shows 'Switching...' when engine switch is in progress", () => {
    const markup = renderToStaticMarkup(
      <WorkspaceHeader
        {...baseProps}
        engineSwitchInProgress="PRIME"
      />
    );
    expect(markup).toContain("Switching...");
  });

  it("renders the engine switch button with aria-label", () => {
    const markup = renderToStaticMarkup(<WorkspaceHeader {...baseProps} />);
    expect(markup).toContain("Change Voice Synthesis Engine");
  });

  it("renders dropdown options when dropdown is open", () => {
    const markup = renderToStaticMarkup(
      <WorkspaceHeader
        {...baseProps}
        v2HeaderEngineDropdownOpen={true}
      />
    );
    expect(markup).toContain("V-Flow AI Prime v2");
    expect(markup).toContain("V-Flow AI Vector");
  });
});

/* ── Mobile phone mode ────────────────────────────────────────── */

describe("WorkspaceHeader — phone mode", () => {
  it("renders hamburger menu button on phone", () => {
    const markup = renderToStaticMarkup(
      <WorkspaceHeader {...baseProps} isPhone={true} />
    );
    expect(markup).toContain("Open Navigation");
  });

  it("shows engine icon button (without text label) on phone", () => {
    const markup = renderToStaticMarkup(
      <WorkspaceHeader {...baseProps} isPhone={true} />
    );
    // Phone mode uses icon-only button with title
    expect(markup).toContain("Change Voice Engine");
  });

  it("renders aria-expanded on mobile menu toggle", () => {
    const markup = renderToStaticMarkup(
      <WorkspaceHeader
        {...baseProps}
        isPhone={true}
        isMobileMenuOpen={false}
      />
    );
    expect(markup).toContain('aria-expanded="false"');
  });
});

/* ── Notifications ────────────────────────────────────────────── */

describe("WorkspaceHeader — notifications", () => {
  it("renders the notifications button", () => {
    const markup = renderToStaticMarkup(<WorkspaceHeader {...baseProps} />);
    expect(markup).toContain("notifications-trigger");
  });

  it("renders unread count badge when unreadCount > 0", () => {
    const markup = renderToStaticMarkup(
      <WorkspaceHeader {...baseProps} unreadCount={5} />
    );
    expect(markup).toContain("5");
  });

  it("caps unread count at 99+ for large numbers", () => {
    const markup = renderToStaticMarkup(
      <WorkspaceHeader {...baseProps} unreadCount={150} />
    );
    expect(markup).toContain("99+");
  });

  it("does not render badge when unreadCount is 0", () => {
    const markup = renderToStaticMarkup(
      <WorkspaceHeader {...baseProps} unreadCount={0} />
    );
    expect(markup).not.toContain("notifications-trigger");
    // The button itself should still be there
    expect(markup).toContain("Notifications");
  });

  it("includes aria-label with count when unread > 0", () => {
    const markup = renderToStaticMarkup(
      <WorkspaceHeader {...baseProps} unreadCount={3} />
    );
    expect(markup).toContain("(3 unread)");
  });
});

/* ── Appearance button ────────────────────────────────────────── */

describe("WorkspaceHeader — appearance", () => {
  it("renders the appearance settings button", () => {
    const markup = renderToStaticMarkup(<WorkspaceHeader {...baseProps} />);
    expect(markup).toContain("Appearance Settings");
  });

  it("includes aria-haspopup='dialog' on appearance button", () => {
    const markup = renderToStaticMarkup(<WorkspaceHeader {...baseProps} />);
    expect(markup).toContain('aria-haspopup="dialog"');
  });
});

/* ── HoloCircle balance indicator ─────────────────────────────── */

describe("WorkspaceHeader — HoloCircle", () => {
  it("renders the HoloCircle balance indicator", () => {
    const markup = renderToStaticMarkup(<WorkspaceHeader {...baseProps} />);
    expect(markup).toContain("holo-circle");
  });
});
