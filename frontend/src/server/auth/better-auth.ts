import { betterAuth } from "better-auth"
import type { Auth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { getDrizzleDb } from "../db/drizzleClient"
import * as schema from "../db/schema"

let _auth: ReturnType<typeof betterAuth> | null = null

export function getBetterAuth(): ReturnType<typeof betterAuth> {
  if (_auth) return _auth

  const secret = process.env.BETTER_AUTH_SECRET;
  const isProd = process.env.NODE_ENV === "production" || process.env.ENVIRONMENT === "production";
  // SECURITY: require the secret in ALL environments. A predictable fallback
  // was a critical vulnerability: any deployment missing BETTER_AUTH_SECRET
  // would silently use a publicly-known secret, allowing session forgery.
  if (!secret) {
    throw new Error(
      "BETTER_AUTH_SECRET is required. Set it in your environment or .env file. " +
      "Generate one with: openssl rand -hex 32"
    );
  }
  if (secret.length < 32 && isProd) {
    throw new Error("BETTER_AUTH_SECRET must be at least 32 characters in production.");
  }

  const db = getDrizzleDb();
  type AuthOptions = Parameters<typeof betterAuth>[0];
  _auth = betterAuth({
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema: schema,
    }),
    baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3100/api/auth",
    trustedOrigins: [
      // 🔒 Reduced localhost ports — removed 12 duplicate localhost variants
      "http://localhost:3100",
      "http://localhost:3101",
      "http://localhost:3102",
      "http://localhost:3103",
      "http://localhost:5173",
      "https://v-flow-ai.com",
      "https://www.v-flow-ai.com",
      "https://app.v-flow-ai.com",
      "https://staging.v-flow-ai.com",
      // Production origins from env (set these in deploy env, not hardcoded).
      ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
      ...(process.env.PLAYWRIGHT_BASE_URL ? [process.env.PLAYWRIGHT_BASE_URL] : []),
    ],
    secret,
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID || "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
      },
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: 8,
      requireUppercase: true,
      requireLowercase: true,
      requireNumbers: true,
      requireEmailVerification: true,
      maxFailedAttempts: 5,        // 🔒 Lock account after 5 failed attempts
      resetPasswordTokenExpiresIn: 3600, // Password reset link expires in 1 hour
    } satisfies AuthOptions['emailAndPassword'] & Record<string, unknown>,
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 86400, // 24 hours
      sendVerificationEmail: async (data) => {
        // TODO: Replace with actual email provider (Resend, SendGrid, etc.)
        console.log('[EMAIL VERIFICATION]', `User: ${data.user.email}`, `URL: ${data.url}`);
      },
    },
    session: {
      expiresIn: 7 * 24 * 60 * 60, // 7 days in seconds
      updateAge: 12 * 60 * 60,      // 🔒 Refresh session every 12 hours (was 24h — OWASP recommends ≤12h)
    },
    account: {
      // 🔒 Auto-block account after suspicious activity
      preventSigninAfterAccountBlocked: true,
    } satisfies AuthOptions['account'] & Record<string, unknown>,
    user: {
      additionalFields: { role: { type: "string", defaultValue: "user" } },
    },
  } satisfies AuthOptions & Record<string, unknown>)
  return _auth
}

export const auth: Auth = new Proxy({} as Auth, {
  get(target, prop, receiver) {
    const authInstance = getBetterAuth()
    return Reflect.get(authInstance, prop, receiver)
  }
})
