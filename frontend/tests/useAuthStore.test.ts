/**
 * useAuthStore.test.ts
 *
 * Tests for the auth Zustand store: initial state, setUser/updateUser,
 * ready flags, signIn/signUp, signOut, Google auth, password reset,
 * session bootstrap, clearAuthState, and profile mapping edge cases.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import { useAuthStore } from "../src/features/auth/stores/useAuthStore";

// ---------------------------------------------------------------------------
// Mock authClient
// ---------------------------------------------------------------------------
vi.mock("@/services/authClient", () => ({
  authClient: {
    signIn: {
      email: vi.fn(),
      social: vi.fn(),
    },
    signUp: {
      email: vi.fn(),
    },
    signOut: vi.fn(),
    getSession: vi.fn(),
    requestPasswordReset: vi.fn(),
  },
}));

import { authClient } from "@/services/authClient";
const mockAuthClient = vi.mocked(authClient);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const BLANK_USER = {
  name: "",
  email: "",
  googleId: "",
  role: "user" as const,
  isAdmin: false,
  providers: [] as string[],
  adminActor: null,
};

const SAMPLE_USER = {
  id: "u1",
  name: "Test User",
  email: "test@example.com",
  role: "user",
};

const ADMIN_USER = {
  id: "admin1",
  name: "Admin User",
  email: "admin@example.com",
  role: "admin",
};

beforeEach(() => {
  useAuthStore.setState({
    user: BLANK_USER,
    authReady: false,
    sessionCookieReady: false,
  });
  vi.clearAllMocks();
});

/* ── Initial state ─────────────────────────────────────────────── */

describe("useAuthStore — initial state", () => {
  it("starts with a blank user", () => {
    const { user } = useAuthStore.getState();
    expect(user.name).toBe("");
    expect(user.email).toBe("");
    expect(user.googleId).toBe("");
    expect(user.isAdmin).toBe(false);
    expect(user.providers).toEqual([]);
    expect(user.adminActor).toBeNull();
  });

  it("starts with authReady = false", () => {
    expect(useAuthStore.getState().authReady).toBe(false);
  });

  it("starts with sessionCookieReady = false", () => {
    expect(useAuthStore.getState().sessionCookieReady).toBe(false);
  });

  it("has default user role as 'user'", () => {
    expect(useAuthStore.getState().user.role).toBe("user");
  });
});

/* ── setUser / updateUser ──────────────────────────────────────── */

describe("useAuthStore — setUser / updateUser", () => {
  it("setUser replaces the user object", () => {
    const newUser = {
      name: "Alice",
      email: "alice@example.com",
      googleId: "g123",
      role: "user" as const,
      isAdmin: false,
      providers: ["google"],
      adminActor: null,
    };
    useAuthStore.getState().setUser(newUser);
    expect(useAuthStore.getState().user.name).toBe("Alice");
    expect(useAuthStore.getState().user.email).toBe("alice@example.com");
    expect(useAuthStore.getState().user.googleId).toBe("g123");
  });

  it("setUser accepts a function updater", () => {
    useAuthStore.getState().setUser({
      ...BLANK_USER,
      name: "Original",
    });
    useAuthStore.getState().setUser((prev) => ({ ...prev, name: "Updated" }));
    expect(useAuthStore.getState().user.name).toBe("Updated");
  });

  it("updateUser merges partial fields without losing others", () => {
    useAuthStore.getState().setUser({
      name: "Bob",
      email: "bob@example.com",
      googleId: "",
      role: "user",
      isAdmin: false,
      providers: [],
      adminActor: null,
    });
    useAuthStore.getState().updateUser({ isAdmin: true, role: "admin" });
    const { user } = useAuthStore.getState();
    expect(user.name).toBe("Bob");
    expect(user.email).toBe("bob@example.com");
    expect(user.isAdmin).toBe(true);
    expect(user.role).toBe("admin");
  });

  it("updateUser can update avatarUrl", () => {
    useAuthStore
      .getState()
      .updateUser({ avatarUrl: "https://example.com/avatar.png" });
    expect(useAuthStore.getState().user.avatarUrl).toBe(
      "https://example.com/avatar.png",
    );
  });
});

/* ── setAuthReady / setSessionCookieReady ──────────────────────── */

describe("useAuthStore — ready flags", () => {
  it("setAuthReady toggles authReady", () => {
    useAuthStore.getState().setAuthReady(true);
    expect(useAuthStore.getState().authReady).toBe(true);
    useAuthStore.getState().setAuthReady(false);
    expect(useAuthStore.getState().authReady).toBe(false);
  });

  it("setSessionCookieReady toggles sessionCookieReady", () => {
    useAuthStore.getState().setSessionCookieReady(true);
    expect(useAuthStore.getState().sessionCookieReady).toBe(true);
    useAuthStore.getState().setSessionCookieReady(false);
    expect(useAuthStore.getState().sessionCookieReady).toBe(false);
  });

  it("flags are independent", () => {
    useAuthStore.getState().setAuthReady(true);
    useAuthStore.getState().setSessionCookieReady(false);
    expect(useAuthStore.getState().authReady).toBe(true);
    expect(useAuthStore.getState().sessionCookieReady).toBe(false);
  });
});

/* ── signInWithEmail ───────────────────────────────────────────── */

describe("useAuthStore — signInWithEmail", () => {
  it("sets user and flags on successful sign-in", async () => {
    mockAuthClient.signIn.email.mockResolvedValue({
      data: { user: SAMPLE_USER },
    });
    const result = await useAuthStore
      .getState()
      .signInWithEmail("test@example.com", "pass1234");

    expect(result.ok).toBe(true);
    expect(useAuthStore.getState().user.name).toBe("Test User");
    expect(useAuthStore.getState().user.email).toBe("test@example.com");
    expect(useAuthStore.getState().authReady).toBe(true);
    expect(useAuthStore.getState().sessionCookieReady).toBe(true);
  });

  it("returns ok:false with error message on failed response", async () => {
    mockAuthClient.signIn.email.mockResolvedValue({ data: null });
    const result = await useAuthStore
      .getState()
      .signInWithEmail("bad@example.com", "wrong");

    expect(result.ok).toBe(false);
    expect(result.error).toBeDefined();
    expect(result.error).toContain("credentials");
  });

  it("returns ok:false on thrown exception", async () => {
    mockAuthClient.signIn.email.mockRejectedValue(new Error("Network error"));
    const result = await useAuthStore
      .getState()
      .signInWithEmail("x@y.com", "p");

    expect(result.ok).toBe(false);
    expect(result.error).toBe("Network error");
  });

  it("sends turnstileToken when provided", async () => {
    mockAuthClient.signIn.email.mockResolvedValue({
      data: { user: SAMPLE_USER },
    });
    await useAuthStore
      .getState()
      .signInWithEmail("a@b.com", "pass", "turnstile-tok");
    expect(mockAuthClient.signIn.email).toHaveBeenCalledWith(
      expect.objectContaining({ turnstileToken: "turnstile-tok" }),
    );
  });

  it("does not include turnstileToken when not provided", async () => {
    mockAuthClient.signIn.email.mockResolvedValue({
      data: { user: SAMPLE_USER },
    });
    await useAuthStore.getState().signInWithEmail("a@b.com", "pass");
    const callArg = mockAuthClient.signIn.email.mock.calls[0][0];
    expect(callArg.turnstileToken).toBeUndefined();
  });

  it("returns generic error message for non-Error exceptions", async () => {
    mockAuthClient.signIn.email.mockRejectedValue("string error");
    const result = await useAuthStore
      .getState()
      .signInWithEmail("a@b.com", "p");
    expect(result.ok).toBe(false);
    expect(result.error).toBe("Sign-in failed.");
  });
});

/* ── signUpWithEmail ───────────────────────────────────────────── */

describe("useAuthStore — signUpWithEmail", () => {
  it("sets user and flags on successful sign-up", async () => {
    mockAuthClient.signUp.email.mockResolvedValue({
      data: { user: SAMPLE_USER },
    });
    const result = await useAuthStore
      .getState()
      .signUpWithEmail("test@example.com", "pass1234", "Test User");

    expect(result.ok).toBe(true);
    expect(useAuthStore.getState().user.name).toBe("Test User");
    expect(useAuthStore.getState().authReady).toBe(true);
    expect(useAuthStore.getState().sessionCookieReady).toBe(true);
  });

  it("returns ok:false on error", async () => {
    mockAuthClient.signUp.email.mockRejectedValue(new Error("Duplicate email"));
    const result = await useAuthStore
      .getState()
      .signUpWithEmail("dup@example.com", "pass1234");

    expect(result.ok).toBe(false);
    expect(result.error).toBe("Duplicate email");
  });

  it("returns ok:false when response has no data", async () => {
    mockAuthClient.signUp.email.mockResolvedValue({ data: null });
    const result = await useAuthStore
      .getState()
      .signUpWithEmail("x@y.com", "pass1234");
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Registration failed");
  });

  it("sends turnstileToken when provided", async () => {
    mockAuthClient.signUp.email.mockResolvedValue({
      data: { user: SAMPLE_USER },
    });
    await useAuthStore
      .getState()
      .signUpWithEmail("a@b.com", "pass", "Display", "cf-token");
    expect(mockAuthClient.signUp.email).toHaveBeenCalledWith(
      expect.objectContaining({ turnstileToken: "cf-token" }),
    );
  });

  it("uses email as displayName fallback when displayName is undefined", async () => {
    mockAuthClient.signUp.email.mockResolvedValue({
      data: { user: { ...SAMPLE_USER, name: "" } },
    });
    await useAuthStore
      .getState()
      .signUpWithEmail("fallback@example.com", "pass1234");
    const callArg = mockAuthClient.signUp.email.mock.calls[0][0];
    expect(callArg.name).toBe("fallback@example.com");
  });

  it("returns generic error message for non-Error exceptions", async () => {
    mockAuthClient.signUp.email.mockRejectedValue("string error");
    const result = await useAuthStore
      .getState()
      .signUpWithEmail("a@b.com", "p");
    expect(result.ok).toBe(false);
    expect(result.error).toBe("Registration failed.");
  });
});

/* ── signOutUser ───────────────────────────────────────────────── */

describe("useAuthStore — signOutUser", () => {
  it("clears user and sessionCookieReady", async () => {
    useAuthStore.getState().setUser({
      name: "ToSignOut",
      email: "bye@example.com",
      googleId: "",
      role: "user",
      isAdmin: false,
      providers: [],
      adminActor: null,
    });
    useAuthStore.getState().setSessionCookieReady(true);
    mockAuthClient.signOut.mockResolvedValue(undefined);

    await useAuthStore.getState().signOutUser();

    expect(useAuthStore.getState().user.name).toBe("");
    expect(useAuthStore.getState().user.email).toBe("");
    expect(useAuthStore.getState().sessionCookieReady).toBe(false);
  });

  it("clears auth state even if signOut throws", async () => {
    useAuthStore.getState().setSessionCookieReady(true);
    mockAuthClient.signOut.mockRejectedValue(new Error("fail"));

    await useAuthStore.getState().signOutUser();

    expect(useAuthStore.getState().user.name).toBe("");
    expect(useAuthStore.getState().sessionCookieReady).toBe(false);
  });

  it("calls authClient.signOut", async () => {
    mockAuthClient.signOut.mockResolvedValue(undefined);
    await useAuthStore.getState().signOutUser();
    expect(mockAuthClient.signOut).toHaveBeenCalledTimes(1);
  });
});

/* ── signInWithGoogle ──────────────────────────────────────────── */

describe("useAuthStore — signInWithGoogle", () => {
  it("calls authClient.signIn.social with google provider", async () => {
    mockAuthClient.signIn.social.mockResolvedValue(undefined);
    const result = await useAuthStore.getState().signInWithGoogle();

    expect(mockAuthClient.signIn.social).toHaveBeenCalledWith({
      provider: "google",
      callbackURL: "/app",
    });
    expect(result.ok).toBe(true);
  });

  it("returns ok:false on error", async () => {
    mockAuthClient.signIn.social.mockRejectedValue(new Error("Google fail"));
    const result = await useAuthStore.getState().signInWithGoogle();
    expect(result.ok).toBe(false);
    expect(result.error).toBe("Google fail");
  });

  it("returns generic error for non-Error exception", async () => {
    mockAuthClient.signIn.social.mockRejectedValue("unknown");
    const result = await useAuthStore.getState().signInWithGoogle();
    expect(result.ok).toBe(false);
    expect(result.error).toBe("Google sign-in failed.");
  });
});

/* ── requestPasswordReset ──────────────────────────────────────── */

describe("useAuthStore — requestPasswordReset", () => {
  it("calls authClient.requestPasswordReset and returns ok:true", async () => {
    mockAuthClient.requestPasswordReset.mockResolvedValue(undefined);
    const result = await useAuthStore
      .getState()
      .requestPasswordReset("user@example.com");
    expect(result.ok).toBe(true);
    expect(mockAuthClient.requestPasswordReset).toHaveBeenCalledWith({
      email: "user@example.com",
      redirectTo: "/app/reset-password",
    });
  });

  it("returns ok:false on error", async () => {
    mockAuthClient.requestPasswordReset.mockRejectedValue(new Error("fail"));
    const result = await useAuthStore
      .getState()
      .requestPasswordReset("u@x.com");
    expect(result.ok).toBe(false);
    expect(result.error).toBe("fail");
  });

  it("returns generic error for non-Error exception", async () => {
    mockAuthClient.requestPasswordReset.mockRejectedValue("bad");
    const result = await useAuthStore
      .getState()
      .requestPasswordReset("u@x.com");
    expect(result.ok).toBe(false);
    expect(result.error).toBe("Password reset request failed.");
  });
});

/* ── resendEmailVerification ───────────────────────────────────── */

describe("useAuthStore — resendEmailVerification", () => {
  it("returns ok:false with guidance message", async () => {
    const result = await useAuthStore
      .getState()
      .resendEmailVerification("a@b.com", "pass");
    expect(result.ok).toBe(false);
    expect(result.error).toContain("settings page");
  });
});

/* ── bootstrapSession ──────────────────────────────────────────── */

describe("useAuthStore — bootstrapSession", () => {
  it("sets user and flags from valid session", async () => {
    mockAuthClient.getSession.mockResolvedValue({
      data: { user: SAMPLE_USER },
    });

    await useAuthStore.getState().bootstrapSession();

    expect(useAuthStore.getState().user.name).toBe("Test User");
    expect(useAuthStore.getState().user.email).toBe("test@example.com");
    expect(useAuthStore.getState().authReady).toBe(true);
    expect(useAuthStore.getState().sessionCookieReady).toBe(true);
  });

  it("clears state when session returns no data", async () => {
    mockAuthClient.getSession.mockResolvedValue({ data: null });

    await useAuthStore.getState().bootstrapSession();

    expect(useAuthStore.getState().user.name).toBe("");
    expect(useAuthStore.getState().authReady).toBe(true);
    expect(useAuthStore.getState().sessionCookieReady).toBe(false);
  });

  it("clears state when getSession throws", async () => {
    mockAuthClient.getSession.mockRejectedValue(new Error("session fail"));

    await useAuthStore.getState().bootstrapSession();

    expect(useAuthStore.getState().user.name).toBe("");
    expect(useAuthStore.getState().authReady).toBe(true);
    expect(useAuthStore.getState().sessionCookieReady).toBe(false);
  });

  it("sets authReady to true even on failure", async () => {
    mockAuthClient.getSession.mockRejectedValue(new Error("fail"));
    await useAuthStore.getState().bootstrapSession();
    expect(useAuthStore.getState().authReady).toBe(true);
  });
});

/* ── clearAuthState ────────────────────────────────────────────── */

describe("useAuthStore — clearAuthState", () => {
  it("resets user to blank and sessionCookieReady to false", () => {
    useAuthStore.getState().setUser({
      name: "X",
      email: "x@x.com",
      googleId: "",
      role: "admin",
      isAdmin: true,
      providers: ["email"],
      adminActor: null,
    });
    useAuthStore.getState().setSessionCookieReady(true);
    useAuthStore.getState().clearAuthState();

    const state = useAuthStore.getState();
    expect(state.user.name).toBe("");
    expect(state.user.email).toBe("");
    expect(state.user.isAdmin).toBe(false);
    expect(state.user.providers).toEqual([]);
    expect(state.sessionCookieReady).toBe(false);
  });

  it("does not affect authReady", () => {
    useAuthStore.getState().setAuthReady(true);
    useAuthStore.getState().clearAuthState();
    expect(useAuthStore.getState().authReady).toBe(true);
  });
});

/* ── loginAsGuest ──────────────────────────────────────────────── */

describe("useAuthStore — loginAsGuest", () => {
  it("is a no-op function (returns undefined)", () => {
    const result = useAuthStore.getState().loginAsGuest();
    expect(result).toBeUndefined();
  });
});

/* ── sessionUserToProfile mapping ──────────────────────────────── */

describe("useAuthStore — profile mapping", () => {
  it("maps admin role correctly", async () => {
    mockAuthClient.getSession.mockResolvedValue({
      data: { user: ADMIN_USER },
    });

    await useAuthStore.getState().bootstrapSession();

    const { user } = useAuthStore.getState();
    expect(user.isAdmin).toBe(true);
    expect(user.role).toBe("admin");
  });

  it("maps non-admin role correctly", async () => {
    mockAuthClient.getSession.mockResolvedValue({
      data: {
        user: { id: "u2", name: "User", email: "u@x.com", role: "user" },
      },
    });

    await useAuthStore.getState().bootstrapSession();

    expect(useAuthStore.getState().user.isAdmin).toBe(false);
    expect(useAuthStore.getState().user.role).toBe("user");
  });

  it("falls back to email when name is missing", async () => {
    mockAuthClient.getSession.mockResolvedValue({
      data: { user: { id: "u3", email: "fallback@example.com" } },
    });

    await useAuthStore.getState().bootstrapSession();

    expect(useAuthStore.getState().user.name).toBe("fallback@example.com");
  });

  it('falls back to "V-Flow AI User" when both name and email are missing', async () => {
    mockAuthClient.getSession.mockResolvedValue({
      data: { user: { id: "u4" } },
    });

    await useAuthStore.getState().bootstrapSession();

    expect(useAuthStore.getState().user.name).toBe("V-Flow AI User");
  });

  it("sets providers to ['email'] for session users", async () => {
    mockAuthClient.getSession.mockResolvedValue({
      data: { user: SAMPLE_USER },
    });

    await useAuthStore.getState().bootstrapSession();

    expect(useAuthStore.getState().user.providers).toEqual(["email"]);
  });

  it("maps uid from user.id", async () => {
    mockAuthClient.getSession.mockResolvedValue({
      data: { user: SAMPLE_USER },
    });

    await useAuthStore.getState().bootstrapSession();

    expect(useAuthStore.getState().user.uid).toBe("u1");
    expect(useAuthStore.getState().user.googleId).toBe("u1");
  });

  it("treats unknown roles as non-admin", async () => {
    mockAuthClient.getSession.mockResolvedValue({
      data: {
        user: { id: "u5", name: "X", email: "x@x.com", role: "superadmin" },
      },
    });

    await useAuthStore.getState().bootstrapSession();

    expect(useAuthStore.getState().user.isAdmin).toBe(false);
    expect(useAuthStore.getState().user.role).toBe("user");
  });
});

/* ── State isolation ───────────────────────────────────────────── */

describe("useAuthStore — state isolation", () => {
  it("clearing auth state does not affect authReady", () => {
    useAuthStore.getState().setAuthReady(true);
    useAuthStore.getState().clearAuthState();
    expect(useAuthStore.getState().authReady).toBe(true);
  });

  it("signInWithEmail does not clear user on failure", async () => {
    useAuthStore.getState().setUser({
      ...BLANK_USER,
      name: "Existing",
    });
    mockAuthClient.signIn.email.mockResolvedValue({ data: null });

    await useAuthStore.getState().signInWithEmail("bad@x.com", "wrong");

    // User stays at blank because set is not called on failure path
    expect(useAuthStore.getState().user.name).toBe("Existing");
  });
});
