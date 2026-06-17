/**
 * sidebar-navigation.test.tsx
 *
 * Tests for the SidebarNavigation component: renders nav sections, handles
 * guest/auth user modes, mobile menu toggle, active tab highlighting,
 * compact mode, dark/light themes, sign-out, and navigation clicks.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  WorkspaceTab,
  getWorkspaceTabs,
} from "../src/features/workspace/model/tabs";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const mockNavigate = vi.fn();
vi.mock("react-router", () => ({
  useNavigate: () => mockNavigate,
}));

const uiStoreState = {
  sidebarMode: "expanded" as "expanded" | "compact",
  isMobileMenuOpen: true,
  setIsMobileMenuOpen: vi.fn(),
  isCreditsSurfaceOpen: false,
  activeTab: WorkspaceTab.STUDIO,
};

vi.mock("@/features/workspace/stores/useUiStore", () => ({
  useUiStore: (_selector?: any) => {
    if (typeof _selector === "function") return _selector(uiStoreState);
    return uiStoreState;
  },
}));

vi.mock("@/components/BrandLogo", () => ({
  BrandLogo: ({ showWordmark }: { showWordmark?: boolean }) => (
    <div data-testid="brand-logo" data-show-wordmark={String(showWordmark)} />
  ),
}));

vi.mock("@/components/ui/OptimizedAvatar", () => ({
  OptimizedAvatar: ({ fallback, alt }: { fallback?: string; alt?: string }) => (
    <img data-testid="avatar" alt={alt} src={fallback} />
  ),
}));

vi.mock("zustand/react/shallow", () => ({
  useShallow: (fn: any) => fn,
}));

import { SidebarNavigation } from "../src/app/workspace/components/SidebarNavigation";

const ALL_TABS = getWorkspaceTabs(true);
const NON_ADMIN_TABS = getWorkspaceTabs(false);

const baseProps = {
  isDesktop: true,
  isDarkUi: true,
  isGuestSession: false,
  user: { name: "Test User", email: "test@example.com", avatarUrl: "" },
  workspaceTabs: ALL_TABS,
  openAuthScreen: vi.fn(),
  handleSignOut: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  uiStoreState.sidebarMode = "expanded";
  uiStoreState.isMobileMenuOpen = true;
  uiStoreState.isCreditsSurfaceOpen = false;
  uiStoreState.activeTab = WorkspaceTab.STUDIO;
});

/* ── Smoke / basic render ─────────────────────────────────────── */

describe("SidebarNavigation — render", () => {
  it("renders the aside element with vf-sidebar-shell class", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("vf-sidebar-shell");
  });

  it("renders the brand logo", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("brand-logo");
  });

  it("renders user name in profile section", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("Test User");
  });

  it("renders user email in profile section", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("test@example.com");
  });

  it("renders the user avatar", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("avatar");
  });
});

/* ── Navigation sections ──────────────────────────────────────── */

describe("SidebarNavigation — navigation sections", () => {
  it("renders Studio tab label", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("Studio");
  });

  it("renders Voices tab label", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("Voices");
  });

  it("renders Billing tab label", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("Billing");
  });

  it("renders Admin tab when isAdmin=true", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("Admin");
  });

  it("renders section headers when not desktop compact", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("Create");
    expect(markup).toContain("Account");
  });

  it("sets aria-current='page' on the active tab", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain('aria-current="page"');
  });

  it("does not set aria-current on non-active tabs", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    // Studio is active, billing should not have aria-current
    const billingIdx = markup.indexOf('aria-label="Billing"');
    const snippet = markup.substring(billingIdx, billingIdx + 100);
    expect(snippet).not.toContain('aria-current="page"');
  });
});

/* ── Guest session ────────────────────────────────────────────── */

describe("SidebarNavigation — guest session", () => {
  it("renders Login button for guest user", () => {
    const markup = renderToStaticMarkup(
      <SidebarNavigation {...baseProps} isGuestSession={true} />,
    );
    expect(markup).toContain("Login");
  });

  it("renders Launch Soon button for guest user", () => {
    const markup = renderToStaticMarkup(
      <SidebarNavigation {...baseProps} isGuestSession={true} />,
    );
    expect(markup).toContain("Launch Soon");
  });

  it("does not render Sign Out for guest user", () => {
    const markup = renderToStaticMarkup(
      <SidebarNavigation {...baseProps} isGuestSession={true} />,
    );
    expect(markup).not.toContain("Sign Out");
  });
});

/* ── Authenticated session ────────────────────────────────────── */

describe("SidebarNavigation — authenticated session", () => {
  it("renders Sign Out button for authenticated user", () => {
    const markup = renderToStaticMarkup(
      <SidebarNavigation {...baseProps} isGuestSession={false} />,
    );
    expect(markup).toContain("Sign Out");
  });

  it("does not render Login or Launch Soon for authenticated user", () => {
    const markup = renderToStaticMarkup(
      <SidebarNavigation {...baseProps} isGuestSession={false} />,
    );
    expect(markup).not.toContain("Login");
    expect(markup).not.toContain("Launch Soon");
  });
});

/* ── No Admin tab when not admin ──────────────────────────────── */

describe("SidebarNavigation — non-admin user", () => {
  it("does not render Admin tab when tabs exclude ADMIN", () => {
    const markup = renderToStaticMarkup(
      <SidebarNavigation {...baseProps} workspaceTabs={NON_ADMIN_TABS} />,
    );
    // No admin button should appear
    const adminButtonCount = (markup.match(/aria-label="Admin"/g) || []).length;
    expect(adminButtonCount).toBe(0);
  });

  it("does not render Admin section header when no admin tabs", () => {
    const markup = renderToStaticMarkup(
      <SidebarNavigation {...baseProps} workspaceTabs={NON_ADMIN_TABS} />,
    );
    expect(markup).not.toContain("Admin");
  });
});

/* ── Desktop compact mode ─────────────────────────────────────── */

describe("SidebarNavigation — desktop compact", () => {
  it("hides section headers in compact mode", () => {
    uiStoreState.sidebarMode = "compact";
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    // In compact mode, section header p elements are hidden via
    // {!isDesktopCompact && (...)} conditional — text like "Create" should not
    // appear as a <p> heading (but the tab buttons still have these words)
    // We check the nav does not contain the uppercase header class
    expect(markup).not.toContain("text-xs font-black uppercase");
  });

  it("still renders tab labels in compact mode", () => {
    uiStoreState.sidebarMode = "compact";
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("Studio");
  });
});

/* ── Dark/Light theme ─────────────────────────────────────────── */

describe("SidebarNavigation — theme variations", () => {
  it("applies dark theme styles when isDarkUi is true", () => {
    const markup = renderToStaticMarkup(
      <SidebarNavigation {...baseProps} isDarkUi={true} />,
    );
    expect(markup).toContain("vf-sidebar-shell");
    // Dark theme should contain vf-border
    expect(markup).toContain("vf-border");
  });

  it("applies light theme styles when isDarkUi is false", () => {
    const markup = renderToStaticMarkup(
      <SidebarNavigation {...baseProps} isDarkUi={false} />,
    );
    expect(markup).toContain("vf-sidebar-shell");
    // Light theme should contain gray color classes
    expect(markup).toContain("gray");
  });
});

/* ── BrandLogo props ──────────────────────────────────────────── */

describe("SidebarNavigation — BrandLogo props", () => {
  it("passes showWordmark=true when not compact", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain('data-show-wordmark="true"');
  });

  it("passes showWordmark=false when compact", () => {
    uiStoreState.sidebarMode = "compact";
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain('data-show-wordmark="false"');
  });
});

/* ── Mobile menu open/close ───────────────────────────────────── */

describe("SidebarNavigation — mobile menu", () => {
  it("sidebar is visible when isMobileMenuOpen is true", () => {
    uiStoreState.isMobileMenuOpen = true;
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("translate-x-0");
  });

  it("sidebar is hidden when isMobileMenuOpen is false", () => {
    uiStoreState.isMobileMenuOpen = false;
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("-translate-x-full");
  });
});

/* ── Active tab highlighting ──────────────────────────────────── */

describe("SidebarNavigation — active tab", () => {
  it("highlights the active tab with correct aria attribute", () => {
    uiStoreState.activeTab = WorkspaceTab.BILLING;
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    // Billing button should have aria-current="page"
    // Find the button element containing aria-label="Billing"
    const billingBtnMatch = markup.match(
      /<button[^>]*aria-label="Billing"[^>]*>/,
    );
    expect(billingBtnMatch).toBeTruthy();
    expect(billingBtnMatch![0]).toContain('aria-current="page"');
  });

  it("no tab is highlighted when credits surface is open", () => {
    uiStoreState.isCreditsSurfaceOpen = true;
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).not.toContain('aria-current="page"');
  });
});

/* ── Empty tab scenarios ──────────────────────────────────────── */

describe("SidebarNavigation — empty tabs", () => {
  it("renders without crashing when tabs array is empty", () => {
    const markup = renderToStaticMarkup(
      <SidebarNavigation {...baseProps} workspaceTabs={[]} />,
    );
    expect(markup).toContain("vf-sidebar-shell");
  });

  it("only shows footer section when no tabs", () => {
    const markup = renderToStaticMarkup(
      <SidebarNavigation {...baseProps} workspaceTabs={[]} />,
    );
    // Should still have the profile/sign-out footer
    expect(markup).toContain("vf-sidebar-footer");
  });
});

/* ── Profile button ───────────────────────────────────────────── */

describe("SidebarNavigation — profile button", () => {
  it("renders an Open profile button", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("Open profile");
  });

  it("profile shows user name and email", () => {
    const markup = renderToStaticMarkup(<SidebarNavigation {...baseProps} />);
    expect(markup).toContain("Test User");
    expect(markup).toContain("test@example.com");
  });
});
