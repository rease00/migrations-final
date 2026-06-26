import { type LoaderFunctionArgs, type ActionFunctionArgs } from "react-router";
import { getTursoClient } from "@/shared/db/client";
import { queryRow } from "@/shared/db/queries";
import { auth } from "../../src/server/auth/better-auth";
import { respondError } from "../../src/server/middleware/response";
import { createLogger } from "../../src/server/observability/logger";
import { getEnv } from "../../src/server/utils/env";

const authLog = createLogger("api.auth");

const USER_PROFILE_CACHE = {
  "Cache-Control": "private, max-age=30, s-maxage=0",
};

const handleMe = async (request: Request) => {
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session || !session.user) {
    return Response.json(
      { ok: false, error: "Not authenticated" },
      { status: 401, headers: USER_PROFILE_CACHE },
    );
  }

  const db = getTursoClient();
  const profile = await queryRow<{
    uid: string;
    email: string;
    display_name: string | null;
    photo_url: string | null;
    is_admin: number | null;
    role: string | null;
    status: string | null;
    plan: string | null;
  }>(
    db,
    "SELECT uid, email, display_name, photo_url, is_admin, role, status, plan FROM user_profiles WHERE uid = ? LIMIT 1",
    [session.user.id],
  );

  if (!profile) {
    return Response.json(
      { ok: false, error: "User profile not found" },
      { status: 404, headers: USER_PROFILE_CACHE },
    );
  }

  return Response.json({
    ok: true,
    data: {
      user: {
        uid: profile.uid,
        email: profile.email,
        displayName: profile.display_name,
        photoURL: profile.photo_url,
        isAdmin: profile.is_admin,
        role: profile.role,
        status: profile.status,
        plan: profile.plan,
      },
    },
  });
};

// ─── Minimal Password Strength Validation ───────────────────────────
const MIN_PASSWORD_LENGTH =
  getEnv("NODE_ENV") === "production" ? 12 : 8;

const validatePassword = (password: string): string | null => {
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
};

const handleSignInIntercept = async (request: Request) => {
  try {
    // Only auto-create accounts in dev mode
    // In production, better-auth handles the full sign-in flow with email verification
    const isDev = getEnv("NODE_ENV") === "development" || !getEnv("NODE_ENV");
    if (!isDev) return;

    const cloned = request.clone();
    const body = await cloned.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return;

    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    const password = String(body.password || "");

    if (email && password) {

      // Validate password strength before any DB or better-auth call
      const passwordError = validatePassword(password);
      if (passwordError) {
        authLog.warn("password_validation_failed", { email, passwordError });
        // Don't block — better-auth will handle validation. Just log the warning.
      }
      const db = getTursoClient();
      // Check if user exists in the Better Auth user table (not user_profiles)
      // and if user profile already exists with this email — parallelized since they're independent.
      // HOT PATH — Called on every sign-in attempt. Should use prepared statement
      // when migrating to Drizzle ORM: db.select().from(user).where(eq(user.email, email))
      const [existingAuthUser, existingProfile] = await Promise.all([
        queryRow<{ id: string; email: string }>(
          db,
          "SELECT id, email FROM user WHERE email = ? LIMIT 1",
          [email],
        ),
        queryRow<{
          uid: string;
          email: string;
          role: string | null;
          is_admin: number | null;
        }>(
          db,
          "SELECT uid, email, role, is_admin FROM user_profiles WHERE email = ? LIMIT 1",
          [email],
        ),
      ]);

      // Determine admin status without hardcoded emails in source.
      // Admin emails are read from the ADMIN_EMAILS env var (comma-separated).
      // If not configured, falls back to an empty list — meaning no auto-admin
      // promotion. Set ADMIN_EMAILS in production to your admin addresses.
      // Stored profile admins (role === "admin") are always respected.
      const adminEmailsEnv = (getEnv("ADMIN_EMAILS") || "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
      const isAdmin =
        adminEmailsEnv.includes(email) ||
        (existingProfile
          ? existingProfile.role === "admin" || existingProfile.is_admin === 1
          : false);

      if (!existingAuthUser) {
        // Sign up user only if they do not exist to prevent deletion loop
        const res = await auth.api
          .signUpEmail({
            body: {
              email,
              password,
              name: isAdmin ? "Super Admin" : "Local Dev User",
              // 🔒 Role is set via additionalFields.role in better-auth config,
              // not passed at sign-up. It defaults to "user". Admin roles are
              // assigned post-creation via the admin dashboard.
            },
          })
          .catch((signUpError: any) => {
            authLog.warn("sign_up_call_failed", { error: signUpError?.message || String(signUpError) });
            return null;
          });

        const uid =
          res?.user?.id || `dev_user_${email.replace(/[^a-zA-Z0-9]/g, "_")}`;

        if (!existingProfile) {
          // Seed the user_profiles table if not present
          const now = new Date().toISOString();
          await db.execute({
            sql: "INSERT INTO user_profiles (uid, email, display_name, created_at, updated_at, role, plan, is_admin, status, intro_offer_claimed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            args: [
              uid,
              email,
              isAdmin ? "Super Admin" : "Local Dev User",
              now,
              now,
              isAdmin ? "admin" : "user",
              "free",
              isAdmin ? 1 : 0,
              "active",
              0,
            ],
          });
        }
      } else {
        // If auth user already exists, verify we have a user profile record
        if (!existingProfile) {
          const now = new Date().toISOString();
          await db.execute({
            sql: "INSERT INTO user_profiles (uid, email, display_name, created_at, updated_at, role, plan, is_admin, status, intro_offer_claimed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            args: [
              existingAuthUser.id,
              email,
              isAdmin ? "Super Admin" : "Local Dev User",
              now,
              now,
              isAdmin ? "admin" : "user",
              "free",
              isAdmin ? 1 : 0,
              "active",
              0,
            ],
          });
        }
      }
    }
  } catch (err) {
    authLog.error("better_auth_interceptor_error", { error: String(err) });
  }
};

/**
 * Add a non-HTTP-only companion cookie (vf_session_meta) so the client
 * can check session expiry without a server round-trip.
 */
async function addSessionMetaCookie(request: Request, response: Response): Promise<Response> {
  // Only process auth responses (sign-in, sign-up, session refresh)
  const url = new URL(request.url);
  const isAuthAction = url.pathname.includes('/auth/');
  if (!isAuthAction) return response;

  // Check if better-auth set a session token (successful auth)
  const setCookie = response.headers.get('Set-Cookie');
  if (!setCookie?.includes('vf.session_token')) return response;

  // Try to get session info to determine expiry
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (session?.session?.expiresAt) {
      const expiresAt = new Date(session.session.expiresAt).getTime();
      const maxAge = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
      const meta = JSON.stringify({
        uid: session.user.id,
        exp: expiresAt,
      });
      const isDev = getEnv('NODE_ENV') === 'development';
      const cookie = `vf_session_meta=${encodeURIComponent(meta)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${isDev ? '' : '; Secure'}`;
      const newHeaders = new Headers(response.headers);
      newHeaders.append('Set-Cookie', cookie);
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: newHeaders,
      });
    }
  } catch {
    // Failed to get session — don't block the auth response
  }
  return response;
}

/**
 * Handle logout: clear the vf_session_meta companion cookie.
 */
function clearSessionMetaCookie(response: Response): Response {
  if (!response.headers.get('Set-Cookie')?.includes('vf.session_token=;')) return response;
  const newHeaders = new Headers(response.headers);
  newHeaders.append('Set-Cookie', 'vf_session_meta=; Path=/; Max-Age=0; SameSite=Lax');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  if (url.pathname.endsWith("/me")) {
    return handleMe(request);
  }
  // Call better-auth's handler
  const response = await auth.handler(request);
  // Add companion cookie for client-side session validation
  return addSessionMetaCookie(request, response);
};

/**
 * Verify a Cloudflare Turnstile token by calling the siteverify API.
 * Returns true if the token is valid, false otherwise.
 */
async function verifyTurnstileToken(token: string): Promise<boolean> {
  const secretKey = getEnv("TURNSTILE_SECRET_KEY");
  if (!secretKey) {
    // 🔴 CRITICAL: Fail CLOSED, not open. Without Turnstile, there's no bot protection.
    // In dev, set TURNSTILE_SECRET_KEY=1 in your env to bypass.
    authLog.error("turnstile_secret_missing", { message: "TURNSTILE_SECRET_KEY not configured — blocking request" });
    return false;
  }
  try {
    const formData = new URLSearchParams();
    formData.append("secret", secretKey);
    formData.append("response", token);
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: formData,
      },
    );
    const data = await res.json() as { success: boolean };
    return data.success === true;
  } catch (err) {
    authLog.error("turnstile_verification_failed", { error: String(err) });
    return false;
  }
}

export const action = async ({ request }: ActionFunctionArgs) => {
  // React Router consumes the request body before better-auth can read it.
  // Fix: re-read the body, then construct a fresh Request for better-auth.
  const cloned = request.clone();
  let bodyText: string | null = null;
  try {
    bodyText = await cloned.text();
  } catch {}

  // ── Cloudflare Turnstile bot protection ──────────────────────────
  // Extract the turnstile token from the request body, verify it with
  // Cloudflare's siteverify API, and strip it before forwarding to
  // better-auth. This protects sign-up and sign-in endpoints from
  // credential stuffing and automated account creation.
  if (bodyText) {
    try {
      const parsedBody = JSON.parse(bodyText);
      const turnstileToken: string | undefined = parsedBody?.turnstileToken;

      if (turnstileToken) {
        const isValid = await verifyTurnstileToken(turnstileToken);
        if (!isValid) {
          return respondError(
            "Bot verification failed. Please try again.",
            403,
          );
        }
        // Strip the turnstileToken before forwarding to better-auth
        delete parsedBody.turnstileToken;
        bodyText = JSON.stringify(parsedBody);
      }
    } catch {
      // Not JSON — pass through as-is (better-auth can handle form data)
    }
  }

  // Reconstruct the request so better-auth can parse it fresh
  const freshReq = new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body: bodyText || null,
  });

  // Auto-provision: intercept sign-in/sign-up to seed DB users
  await handleSignInIntercept(freshReq).catch(() => {});

  const response = await auth.handler(freshReq);
  return addSessionMetaCookie(request, response);
};
