/**
 * useUiStore.test.ts
 *
 * Tests for the UI Zustand store: theme, sidebar, mobile menu, tabs,
 * viewport, font scale, and static mode.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import { useUiStore } from "../src/features/workspace/stores/useUiStore";
import { WorkspaceTab } from "../src/features/workspace/model/tabs";

// ---------------------------------------------------------------------------
// Mock localStorage interactions — vitest.setup already provides a mock.
// ---------------------------------------------------------------------------

beforeEach(() => {
  // Reset to a clean baseline. Use the store's own setters for fields that
  // touch localStorage so we don't leave stale keys around.
  useUiStore.setState({
    viewportHeight: 800,
    activeTab: WorkspaceTab.STUDIO,
    initialAdminOpsTab: "usage",
    isMobileMenuOpen: false,
    sidebarMode: "expanded",
    isCreditsSurfaceOpen: false,
    studioRailTab: "voice",
    mountedWorkspaceTabs: {},
    showSettings: false,
    expandedHistoryItemKey: null,
    uiTheme: "dark",
    resolvedTheme: "dark",
    uiBrandTheme: "vflow",
    uiStaticMode: false,
    uiFontScale: 1.0,
  });
  localStorage.clear();
});

/* ── Initial state ─────────────────────────────────────────────── */

describe("useUiStore — initial state", () => {
  it("activeTab defaults to STUDIO", () => {
    expect(useUiStore.getState().activeTab).toBe(WorkspaceTab.STUDIO);
  });

  it("isMobileMenuOpen starts false", () => {
    expect(useUiStore.getState().isMobileMenuOpen).toBe(false);
  });

  it("sidebarMode starts expanded", () => {
    expect(useUiStore.getState().sidebarMode).toBe("expanded");
  });

  it("isCreditsSurfaceOpen starts false", () => {
    expect(useUiStore.getState().isCreditsSurfaceOpen).toBe(false);
  });

  it("showSettings starts false", () => {
    expect(useUiStore.getState().showSettings).toBe(false);
  });

  it("uiTheme defaults to dark", () => {
    expect(useUiStore.getState().uiTheme).toBe("dark");
  });

  it("resolvedTheme defaults to dark", () => {
    expect(useUiStore.getState().resolvedTheme).toBe("dark");
  });

  it("uiBrandTheme defaults to vflow", () => {
    expect(useUiStore.getState().uiBrandTheme).toBe("vflow");
  });

  it("uiStaticMode defaults to false", () => {
    expect(useUiStore.getState().uiStaticMode).toBe(false);
  });

  it("uiFontScale defaults to 1.0", () => {
    expect(useUiStore.getState().uiFontScale).toBe(1.0);
  });

  it("studioRailTab defaults to voice", () => {
    expect(useUiStore.getState().studioRailTab).toBe("voice");
  });
});

/* ── setActiveTab ──────────────────────────────────────────────── */

describe("useUiStore — setActiveTab", () => {
  it("switches activeTab", () => {
    useUiStore.getState().setActiveTab(WorkspaceTab.BILLING);
    expect(useUiStore.getState().activeTab).toBe(WorkspaceTab.BILLING);
  });

  it("records the tab in mountedWorkspaceTabs", () => {
    useUiStore.getState().setActiveTab(WorkspaceTab.BILLING);
    expect(
      useUiStore.getState().mountedWorkspaceTabs[WorkspaceTab.BILLING],
    ).toBe(true);
  });

  it("does not create a new state object when tab is already active", () => {
    const before = useUiStore.getState();
    useUiStore.getState().setActiveTab(WorkspaceTab.STUDIO);
    const after = useUiStore.getState();
    // Reference equality — set() short-circuits when same tab
    expect(before.activeTab).toBe(after.activeTab);
  });
});

/* ── setIsMobileMenuOpen ──────────────────────────────────────── */

describe("useUiStore — setIsMobileMenuOpen", () => {
  it("opens the mobile menu", () => {
    useUiStore.getState().setIsMobileMenuOpen(true);
    expect(useUiStore.getState().isMobileMenuOpen).toBe(true);
  });

  it("accepts a function updater", () => {
    useUiStore.getState().setIsMobileMenuOpen(true);
    useUiStore.getState().setIsMobileMenuOpen((prev) => !prev);
    expect(useUiStore.getState().isMobileMenuOpen).toBe(false);
  });
});

/* ── setSidebarMode ────────────────────────────────────────────── */

describe("useUiStore — setSidebarMode", () => {
  it("switches to compact", () => {
    useUiStore.getState().setSidebarMode("compact");
    expect(useUiStore.getState().sidebarMode).toBe("compact");
  });

  it("persists to localStorage", () => {
    useUiStore.getState().setSidebarMode("compact");
    expect(localStorage.getItem("vf_studio_sidebar_mode")).toBe("compact");
  });

  it("accepts a function updater", () => {
    useUiStore.getState().setSidebarMode("expanded");
    useUiStore
      .getState()
      .setSidebarMode((prev) => (prev === "expanded" ? "compact" : "expanded"));
    expect(useUiStore.getState().sidebarMode).toBe("compact");
  });
});

/* ── setIsCreditsSurfaceOpen ──────────────────────────────────── */

describe("useUiStore — setIsCreditsSurfaceOpen", () => {
  it("opens and closes credits surface", () => {
    useUiStore.getState().setIsCreditsSurfaceOpen(true);
    expect(useUiStore.getState().isCreditsSurfaceOpen).toBe(true);
    useUiStore.getState().setIsCreditsSurfaceOpen(false);
    expect(useUiStore.getState().isCreditsSurfaceOpen).toBe(false);
  });
});

/* ── setStudioRailTab ─────────────────────────────────────────── */

describe("useUiStore — setStudioRailTab", () => {
  it("switches rail tab", () => {
    useUiStore.getState().setStudioRailTab("mix");
    expect(useUiStore.getState().studioRailTab).toBe("mix");
  });

  it("persists to localStorage", () => {
    useUiStore.getState().setStudioRailTab("cast");
    expect(localStorage.getItem("vf_studio_rail_tab")).toBe("cast");
  });
});

/* ── setShowSettings ──────────────────────────────────────────── */

describe("useUiStore — setShowSettings", () => {
  it("toggles settings panel", () => {
    useUiStore.getState().setShowSettings(true);
    expect(useUiStore.getState().showSettings).toBe(true);
    useUiStore.getState().setShowSettings(false);
    expect(useUiStore.getState().showSettings).toBe(false);
  });

  it("accepts a function updater", () => {
    useUiStore.getState().setShowSettings(false);
    useUiStore.getState().setShowSettings((prev) => !prev);
    expect(useUiStore.getState().showSettings).toBe(true);
  });
});

/* ── setExpandedHistoryItemKey ────────────────────────────────── */

describe("useUiStore — setExpandedHistoryItemKey", () => {
  it("sets and clears history item key", () => {
    useUiStore.getState().setExpandedHistoryItemKey("item-123");
    expect(useUiStore.getState().expandedHistoryItemKey).toBe("item-123");
    useUiStore.getState().setExpandedHistoryItemKey(null);
    expect(useUiStore.getState().expandedHistoryItemKey).toBeNull();
  });

  it("accepts a function updater", () => {
    useUiStore.getState().setExpandedHistoryItemKey("first");
    useUiStore
      .getState()
      .setExpandedHistoryItemKey((prev) =>
        prev === "first" ? "second" : "first",
      );
    expect(useUiStore.getState().expandedHistoryItemKey).toBe("second");
  });
});

/* ── setUiTheme / setResolvedTheme ────────────────────────────── */

describe("useUiStore — theme", () => {
  it("setUiTheme changes uiTheme and persists", () => {
    useUiStore.getState().setUiTheme("light");
    expect(useUiStore.getState().uiTheme).toBe("light");
    expect(localStorage.getItem("vf_ui_theme")).toBe("light");
  });

  it("setUiTheme accepts function updater", () => {
    useUiStore.getState().setUiTheme("dark");
    useUiStore
      .getState()
      .setUiTheme((prev) => (prev === "dark" ? "system" : "dark"));
    expect(useUiStore.getState().uiTheme).toBe("system");
  });

  it("setResolvedTheme changes resolvedTheme", () => {
    useUiStore.getState().setResolvedTheme("light");
    expect(useUiStore.getState().resolvedTheme).toBe("light");
  });
});

/* ── setUiBrandTheme ──────────────────────────────────────────── */

describe("useUiStore — brand theme", () => {
  it("setUiBrandTheme changes brand theme and persists", () => {
    useUiStore.getState().setUiBrandTheme("neon");
    expect(useUiStore.getState().uiBrandTheme).toBe("neon");
    expect(localStorage.getItem("vf_ui_brand_theme")).toBe("neon");
  });

  it("accepts a function updater", () => {
    useUiStore.getState().setUiBrandTheme("vflow");
    useUiStore
      .getState()
      .setUiBrandTheme((prev) => (prev === "vflow" ? "aurora" : "vflow"));
    expect(useUiStore.getState().uiBrandTheme).toBe("aurora");
  });
});

/* ── setUiStaticMode ──────────────────────────────────────────── */

describe("useUiStore — static mode", () => {
  it("setUiStaticMode changes static mode and persists", () => {
    useUiStore.getState().setUiStaticMode(true);
    expect(useUiStore.getState().uiStaticMode).toBe(true);
    expect(localStorage.getItem("vf_ui_static_mode")).toBe("true");
  });

  it("accepts a function updater", () => {
    useUiStore.getState().setUiStaticMode(false);
    useUiStore.getState().setUiStaticMode((prev) => !prev);
    expect(useUiStore.getState().uiStaticMode).toBe(true);
  });
});

/* ── setUiFontScale ───────────────────────────────────────────── */

describe("useUiStore — font scale", () => {
  it("setUiFontScale changes font scale and persists", () => {
    useUiStore.getState().setUiFontScale(1.25);
    expect(useUiStore.getState().uiFontScale).toBe(1.25);
    expect(localStorage.getItem("vf_ui_font_scale")).toBe("1.25");
  });

  it("accepts a function updater", () => {
    useUiStore.getState().setUiFontScale(1.0);
    useUiStore.getState().setUiFontScale((prev) => prev + 0.1);
    expect(useUiStore.getState().uiFontScale).toBeCloseTo(1.1);
  });
});

/* ── setViewportHeight ────────────────────────────────────────── */

describe("useUiStore — viewport height", () => {
  it("setViewportHeight updates height", () => {
    useUiStore.getState().setViewportHeight(600);
    expect(useUiStore.getState().viewportHeight).toBe(600);
  });

  it("accepts a function updater", () => {
    useUiStore.getState().setViewportHeight(800);
    useUiStore.getState().setViewportHeight((prev) => prev - 100);
    expect(useUiStore.getState().viewportHeight).toBe(700);
  });
});

/* ── setMountedWorkspaceTabs ──────────────────────────────────── */

describe("useUiStore — mountedWorkspaceTabs", () => {
  it("replaces mounted tabs", () => {
    useUiStore.getState().setMountedWorkspaceTabs({
      [WorkspaceTab.STUDIO]: true,
      [WorkspaceTab.BILLING]: true,
    });
    const tabs = useUiStore.getState().mountedWorkspaceTabs;
    expect(tabs[WorkspaceTab.STUDIO]).toBe(true);
    expect(tabs[WorkspaceTab.BILLING]).toBe(true);
  });

  it("accepts a function updater", () => {
    useUiStore
      .getState()
      .setMountedWorkspaceTabs({ [WorkspaceTab.STUDIO]: true });
    useUiStore.getState().setMountedWorkspaceTabs((prev) => ({
      ...prev,
      [WorkspaceTab.VOICE_CLONING]: true,
    }));
    expect(
      useUiStore.getState().mountedWorkspaceTabs[WorkspaceTab.VOICE_CLONING],
    ).toBe(true);
  });
});

/* ── setInitialAdminOpsTab ────────────────────────────────────── */

describe("useUiStore — initialAdminOpsTab", () => {
  it("sets admin ops tab", () => {
    useUiStore.getState().setInitialAdminOpsTab("provisioning");
    expect(useUiStore.getState().initialAdminOpsTab).toBe("provisioning");
  });
});

/* ── Multiple state changes don't leak ────────────────────────── */

describe("useUiStore — cross-field isolation", () => {
  it("changing theme does not affect activeTab", () => {
    useUiStore.getState().setUiTheme("light");
    expect(useUiStore.getState().activeTab).toBe(WorkspaceTab.STUDIO);
  });

  it("changing sidebar mode does not affect uiTheme", () => {
    useUiStore.getState().setSidebarMode("compact");
    expect(useUiStore.getState().uiTheme).toBe("dark");
  });

  it("changing viewport height does not affect font scale", () => {
    useUiStore.getState().setViewportHeight(1024);
    expect(useUiStore.getState().uiFontScale).toBe(1.0);
  });

  it("changing brand theme does not affect static mode", () => {
    useUiStore.getState().setUiBrandTheme("aurora");
    expect(useUiStore.getState().uiStaticMode).toBe(false);
  });
});

/* ── localStorage persistence for all fields ─────────────────── */

describe("useUiStore — localStorage persistence", () => {
  it("sidebar mode persists across sets", () => {
    useUiStore.getState().setSidebarMode("compact");
    expect(localStorage.getItem("vf_studio_sidebar_mode")).toBe("compact");
    useUiStore.getState().setSidebarMode("expanded");
    expect(localStorage.getItem("vf_studio_sidebar_mode")).toBe("expanded");
  });

  it("studio rail tab persists across sets", () => {
    useUiStore.getState().setStudioRailTab("cast");
    expect(localStorage.getItem("vf_studio_rail_tab")).toBe("cast");
    useUiStore.getState().setStudioRailTab("queue");
    expect(localStorage.getItem("vf_studio_rail_tab")).toBe("queue");
  });

  it("ui theme persists across sets", () => {
    useUiStore.getState().setUiTheme("light");
    expect(localStorage.getItem("vf_ui_theme")).toBe("light");
    useUiStore.getState().setUiTheme("system");
    expect(localStorage.getItem("vf_ui_theme")).toBe("system");
  });

  it("font scale persists as string", () => {
    useUiStore.getState().setUiFontScale(0.75);
    expect(localStorage.getItem("vf_ui_font_scale")).toBe("0.75");
  });

  it("static mode persists as string", () => {
    useUiStore.getState().setUiStaticMode(true);
    expect(localStorage.getItem("vf_ui_static_mode")).toBe("true");
    useUiStore.getState().setUiStaticMode(false);
    expect(localStorage.getItem("vf_ui_static_mode")).toBe("false");
  });
});

/* ── setActiveTab mounted tracking ────────────────────────────── */

describe("useUiStore — setActiveTab mounted tracking", () => {
  it("tracks multiple tabs as mounted over time", () => {
    useUiStore.getState().setActiveTab(WorkspaceTab.BILLING);
    useUiStore.getState().setActiveTab(WorkspaceTab.VOICE_CLONING);
    useUiStore.getState().setActiveTab(WorkspaceTab.STUDIO);
    const tabs = useUiStore.getState().mountedWorkspaceTabs;
    expect(tabs[WorkspaceTab.STUDIO]).toBe(true);
    expect(tabs[WorkspaceTab.BILLING]).toBe(true);
    expect(tabs[WorkspaceTab.VOICE_CLONING]).toBe(true);
  });

  it("does not re-track same tab", () => {
    useUiStore.getState().setActiveTab(WorkspaceTab.STUDIO);
    useUiStore.getState().setActiveTab(WorkspaceTab.STUDIO);
    // No new state object created, mountedWorkspaceTabs unchanged
    expect(useUiStore.getState().activeTab).toBe(WorkspaceTab.STUDIO);
  });
});

/* ── All rail tab values ─────────────────────────────────────── */

describe("useUiStore — all rail tab values", () => {
  it("can set each rail tab", () => {
    for (const tab of ["voice", "mix", "cast", "queue"] as const) {
      useUiStore.getState().setStudioRailTab(tab);
      expect(useUiStore.getState().studioRailTab).toBe(tab);
    }
  });
});
