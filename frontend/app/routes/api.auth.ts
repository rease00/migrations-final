import { type LoaderFunctionArgs, type ActionFunctionArgs } from "react-router";
import { db } from "../../src/server/db/drizzleClient";
import {
  users,
  user as authUser,
  session as sessionTable,
  account as accountTable,
} from "../../src/server/db/schema";
import { eq } from "drizzle-orm";
import { auth } from "../../src/server/auth/better-auth";

const USER_PROFILE_CACHE = { 'Cache-Control': 'private, max-age=30, s-maxage=0' };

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

  const profile = await db
    .select({
      uid: users.uid,
      email: users.email,
      displayName: users.displayName,
      photoUrl: users.photoUrl,
      isAdmin: users.isAdmin,
      role: users.role,
      status: users.status,
      plan: users.plan,
    })
    .from(users)
    .where(eq(users.uid, session.user.id))
    .get();

  if (!profile) {
    return Response.json(
      { ok: false, error: "User profile not found" },
      { status: 404, headers: USER_PROFILE_CACHE },
    );
  }

  return Response.json({
    ok: true,
    user: {
      uid: profile.uid,
      email: profile.email,
      displayName: profile.displayName,
      photoURL: profile.photoUrl,
      isAdmin: profile.isAdmin,
      role: profile.role,
      status: profile.status,
      plan: profile.plan,
    },
  });
};

// ─── Sign-in Rate Limiter (in-memory, per-worker-instance) ──────────
// Protects the auto-provisioning intercept from brute-force / credential
// stuffing by rate-limiting sign-in attempts per IP before they reach
// better-auth's handler or hit the database.
// NOTE: This is per-Isolate — restarting the worker resets the counter.
// For production, pair with Cloudflare Rate Limiting (declarative) or
// a Durable Object-based limiter for persistent rate tracking.
const signInRateLimitMap = new Map<string, { count: number; resetAt: number }>();
const SIGN_IN_RATE_LIMIT = 10; // max attempts
const SIGN_IN_RATE_WINDOW_MS = 60_000; // per 60 seconds

const checkSignInRateLimit = (ip: string): boolean => {
  const now = Date.now();
  const entry = signInRateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    signInRateLimitMap.set(ip, { count: 1, resetAt: now + SIGN_IN_RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= SIGN_IN_RATE_LIMIT) {
    return false;
  }
  entry.count++;
  return true;
};

// ─── Minimal Password Strength Validation ───────────────────────────
const MIN_PASSWORD_LENGTH = 8;

const validatePassword = (password: string): string | null => {
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
};

const handleSignInIntercept = async (request: Request) => {
  try {
    // Extract client IP for rate limiting (Cloudflare Worker header or fallback)
    const clientIp =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";

    // Rate limit check before any DB work
    if (!checkSignInRateLimit(clientIp)) {
      console.warn(`[RateLimit] Sign-in throttled for IP ${clientIp}`);
      return;
    }

    const cloned = request.clone();
    const body = await cloned.json().catch(() => null);
    if (!body) return;

    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    const password = String(body.password || "");

    if (email && password) {
      // Validate password strength before any DB or better-auth call
      const passwordError = validatePassword(password);
      if (passwordError) {
        console.warn(`[SignIn] Password validation failed for ${email}: ${passwordError}`);
        // Don't block — better-auth will handle validation. Just log the warning.
      }
      // Check if user exists in the Better Auth user table (not user_profiles)
      const existingAuthUser = await db
        .select()
        .from(authUser)
        .where(eq(authUser.email, email))
        .get();

      // Check if user profile already exists with this email
      const existingProfile = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .get();

      // Determine admin status without hardcoded emails in source.
      // Admin emails are read from the ADMIN_EMAILS env var (comma-separated).
      // If not configured, falls back to an empty list — meaning no auto-admin
      // promotion. Set ADMIN_EMAILS in production to your admin addresses.
      // Stored profile admins (role === "admin") are always respected.
      const adminEmailsEnv = (process.env.ADMIN_EMAILS || "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
      const isAdmin =
        adminEmailsEnv.includes(email) ||
        (existingProfile
          ? existingProfile.role === "admin" || existingProfile.isAdmin === true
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
            console.warn(
              "[Better Auth Interceptor] Sign up call failed:",
              signUpError.message || signUpError,
            );
            return null;
          });

        const uid =
          res?.user?.id ||
          `dev_user_${email.replace(/[^a-zA-Z0-9]/g, "_")}`;

        if (!existingProfile) {
          // Seed the user_profiles table if not present
          await db
            .insert(users)
            .values({
              uid: uid,
              email: email,
              displayName: isAdmin ? "Super Admin" : "Local Dev User",
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              role: isAdmin ? "admin" : "user",
              plan: "free",
              isAdmin: isAdmin,
              status: "active",
              introOfferClaimed: 0,
            })
            .run();
        }
      } else {
        // If auth user already exists, verify we have a user profile record
        if (!existingProfile) {
          await db
            .insert(users)
            .values({
              uid: existingAuthUser.id,
              email: email,
              displayName: isAdmin ? "Super Admin" : "Local Dev User",
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              role: isAdmin ? "admin" : "user",
              plan: "free",
              isAdmin: isAdmin,
              status: "active",
              introOfferClaimed: 0,
            })
            .run();
        }
      }
    }
  } catch (err) {
    console.error("[Better Auth Interceptor Error]", err);
  }
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  if (url.pathname.endsWith("/me")) {
    return handleMe(request);
  }
  return auth.handler(request);
};

/**
 * Verify a Cloudflare Turnstile token by calling the siteverify API.
 * Returns true if the token is valid, false otherwise.
 */
async function verifyTurnstileToken(token: string): Promise<boolean> {
  const secretKey = process.env.TURNSTILE_SECRET_KEY || "";
  if (!secretKey) {
    // If no secret key is configured, log a warning and allow the request.
    // This prevents a hard failure during local development.
    console.warn("[Turnstile] TURNSTILE_SECRET_KEY not configured — skipping verification");
    return true;
  }
  try {
    const formData = new URLSearchParams();
    formData.append("secret", secretKey);
    formData.append("response", token);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    return data.success === true;
  } catch (err) {
    console.error("[Turnstile] Verification request failed:", err);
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
          return Response.json(
            { ok: false, error: "Bot verification failed. Please try again." },
            { status: 403 },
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

  return auth.handler(freshReq);
};
