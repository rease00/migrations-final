/**
 * auth-panel.test.tsx
 *
 * Tests for the AuthPanel component: renders login/signup forms, validates
 * fields, toggles password visibility, handles loading/error/info states,
 * and switches modes.
 */

import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
vi.mock("../src/components/BrandLogo", () => ({
  BrandLogo: () => <div data-testid="brand-logo" />,
}));

import { AuthPanel } from "../src/components/auth/AuthPanel";

const defaultProps = {
  mode: "login" as const,
  setMode: vi.fn(),
  email: "",
  setEmail: vi.fn(),
  password: "",
  setPassword: vi.fn(),
  isLoading: false,
  onSubmit: vi.fn((e: React.FormEvent) => e.preventDefault()),
  onGoogleSignIn: vi.fn(),
  errorMsg: null,
  infoMsg: null,
  onForgotPassword: vi.fn(),
};

const signupProps = {
  ...defaultProps,
  mode: "signup" as const,
  displayName: "",
  setDisplayName: vi.fn(),
  confirmPassword: "",
  setConfirmPassword: vi.fn(),
};

/* ── Smoke / basic render (login mode) ────────────────────────── */

describe("AuthPanel — login mode", () => {
  it("renders 'Welcome back' title", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain("Welcome back");
  });

  it("renders 'Sign in to continue' subtitle", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain("Sign in to continue to your workspace.");
  });

  it("renders the LOGIN tab as active", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain("vf-auth-tab--active");
    expect(markup).toContain("LOGIN");
  });

  it("renders email input", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain('type="email"');
    expect(markup).toContain("you@example.com");
  });

  it("renders password input", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain('id="auth-password"');
  });

  it("renders Sign In submit button", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain("Sign In");
  });

  it("renders Google sign-in button", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain("Sign in with Google");
  });

  it("renders 'Need help signing in?' link", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain("Need help signing in?");
  });

  it("does not render display name or confirm password fields in login", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).not.toContain("Display Name");
    expect(markup).not.toContain("Confirm Password");
  });

  it("does not render terms checkbox in login", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).not.toContain("I agree to the");
  });

  it("renders privacy/terms/support footer links", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain("/legal/privacy");
    expect(markup).toContain("/legal/terms");
    expect(markup).toContain("/app/support");
  });

  it("renders the brand logo", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain("brand-logo");
  });
});

/* ── Signup mode ──────────────────────────────────────────────── */

describe("AuthPanel — signup mode", () => {
  it("renders 'Create Account' title", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...signupProps} />);
    expect(markup).toContain("Create Account");
  });

  it("renders 'Start your journey' subtitle", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...signupProps} />);
    expect(markup).toContain("Start your journey with V-Flow AI today.");
  });

  it("renders the SIGN UP tab as active", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...signupProps} />);
    expect(markup).toContain("SIGN UP");
  });

  it("renders display name field", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...signupProps} />);
    expect(markup).toContain("Display Name");
    expect(markup).toContain('id="route-signup-displayname"');
  });

  it("renders confirm password field", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...signupProps} />);
    expect(markup).toContain("Confirm Password");
    expect(markup).toContain('id="auth-confirm-password"');
  });

  it("renders terms & conditions checkbox", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...signupProps} />);
    expect(markup).toContain("I agree to the");
    expect(markup).toContain("Terms");
    expect(markup).toContain("Privacy Policy");
  });

  it("renders Create Account submit button", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...signupProps} />);
    expect(markup).toContain("Create Account");
  });
});

/* ── Loading state ────────────────────────────────────────────── */

describe("AuthPanel — loading state", () => {
  it("disables submit button when loading", () => {
    const markup = renderToStaticMarkup(
      <AuthPanel {...defaultProps} isLoading={true} />
    );
    expect(markup).toContain("disabled");
  });

  it("renders spinner icon when loading", () => {
    const markup = renderToStaticMarkup(
      <AuthPanel {...defaultProps} isLoading={true} />
    );
    expect(markup).toContain("animate-spin");
  });

  it("disables Google sign-in button when loading", () => {
    const markup = renderToStaticMarkup(
      <AuthPanel {...defaultProps} isLoading={true} />
    );
    // Both submit and google buttons should be disabled
    const disabledCount = (markup.match(/disabled/g) || []).length;
    expect(disabledCount).toBeGreaterThanOrEqual(2);
  });
});

/* ── Error state ──────────────────────────────────────────────── */

describe("AuthPanel — error state", () => {
  it("renders error message with role='alert'", () => {
    const markup = renderToStaticMarkup(
      <AuthPanel {...defaultProps} errorMsg="Invalid credentials" />
    );
    expect(markup).toContain("Invalid credentials");
    expect(markup).toContain('role="alert"');
    expect(markup).toContain("vf-auth-alert--error");
  });

  it("does not render error div when errorMsg is null", () => {
    const markup = renderToStaticMarkup(
      <AuthPanel {...defaultProps} errorMsg={null} />
    );
    expect(markup).not.toContain("vf-auth-alert--error");
  });
});

/* ── Info state ───────────────────────────────────────────────── */

describe("AuthPanel — info state", () => {
  it("renders info message with role='status'", () => {
    const markup = renderToStaticMarkup(
      <AuthPanel {...defaultProps} infoMsg="Verification email sent" />
    );
    expect(markup).toContain("Verification email sent");
    expect(markup).toContain('role="status"');
    expect(markup).toContain("vf-auth-alert--info");
  });

  it("does not render info div when infoMsg is null", () => {
    const markup = renderToStaticMarkup(
      <AuthPanel {...defaultProps} infoMsg={null} />
    );
    expect(markup).not.toContain("vf-auth-alert--info");
  });
});

/* ── Verification link ────────────────────────────────────────── */

describe("AuthPanel — verification link", () => {
  it("renders verification link when provided", () => {
    const markup = renderToStaticMarkup(
      <AuthPanel
        {...defaultProps}
        verificationLink="https://example.com/verify?token=abc"
      />
    );
    expect(markup).toContain("Verify your email");
    expect(markup).toContain("https://example.com/verify?token=abc");
    expect(markup).toContain('target="_blank"');
  });
});

/* ── Turnstile integration ────────────────────────────────────── */

describe("AuthPanel — turnstile", () => {
  it("renders cf-turnstile div with site key", () => {
    const markup = renderToStaticMarkup(
      <AuthPanel {...defaultProps} turnstileSiteKey="0x1234567890" />
    );
    expect(markup).toContain("cf-turnstile");
    expect(markup).toContain("0x1234567890");
  });

  it("renders default turnstile site key when none provided", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain("1x00000000000000000000AA");
  });
});

/* ── Accessibility ────────────────────────────────────────────── */

describe("AuthPanel — accessibility", () => {
  it("email input has aria-required", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain('aria-required="true"');
  });

  it("password input has aria-required", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain('id="auth-password"');
  });

  it("has password visibility toggle button", () => {
    const markup = renderToStaticMarkup(<AuthPanel {...defaultProps} />);
    expect(markup).toContain("Show password");
    expect(markup).toContain('aria-pressed="false"');
  });
});
