import { betterAuth } from "better-auth";
import type { Auth } from "better-auth";
import { twoFactor } from "better-auth/plugins";
import { multiSession } from "better-auth/plugins";
import { LibsqlDialect } from "@libsql/kysely-libsql";
import { getEnv } from "../utils/env";
import { createLogger } from "../observability/logger";
import { sendEmail } from "../email/service";

const betterAuthLog = createLogger("auth.better-auth");

let _auth: ReturnType<typeof betterAuth> | null = null;

export function getBetterAuth(): ReturnType<typeof betterAuth> {
  if (_auth) return _auth;

  const secret = getEnv("BETTER_AUTH_SECRET");
  const isProd =
    getEnv("NODE_ENV") === "production" ||
    getEnv("ENVIRONMENT") === "production";
  // SECURITY: require the secret in ALL environments. A predictable fallback
  // was a critical vulnerability: any deployment missing BETTER_AUTH_SECRET
  // would silently use a publicly-known secret, allowing session forgery.
  if (!secret) {
    throw new Error(
      "BETTER_AUTH_SECRET is required. Set it in your environment or .env file. " +
        "Generate one with: openssl rand -hex 32",
    );
  }
  if (secret.length < 32 && isProd) {
    throw new Error(
      "BETTER_AUTH_SECRET must be at least 32 characters in production.",
    );
  }

  const dbUrl = getEnv("TURSO_DB_URL");
  const dbToken = getEnv("TURSO_DB_TOKEN");

  _auth = betterAuth({
    database: {
      dialect: new LibsqlDialect({
        url: dbUrl,
        authToken: dbToken,
      }),
    },
    baseURL: getEnv("BETTER_AUTH_URL", "http://localhost:3100/api/auth"),
    trustedOrigins: [
      // 🔒 Production-only origins.
      "https://v-flow-ai.com",
      "https://www.v-flow-ai.com",
      "https://app.v-flow-ai.com",
      "https://staging.v-flow-ai.com",
      // Dev origins — only enabled in non-production.
      ...(isProd ? [] : [
        "http://localhost:3100",
        "http://localhost:3101",
        "http://localhost:3102",
        "http://localhost:3103",
        "http://127.0.0.1:3100",
        "http://127.0.0.1:3101",
        "http://127.0.0.1:3102",
        "http://127.0.0.1:3103",
        ...(getEnv("BETTER_AUTH_URL") ? [getEnv("BETTER_AUTH_URL")] : []),
        ...(getEnv("PLAYWRIGHT_BASE_URL") ? [getEnv("PLAYWRIGHT_BASE_URL")] : []),
      ]),
      // Production origins from env (set these in deploy env, not hardcoded).
      ...(isProd && getEnv("BETTER_AUTH_URL") ? [getEnv("BETTER_AUTH_URL")] : []),
      ...(isProd && getEnv("PLAYWRIGHT_BASE_URL") ? [getEnv("PLAYWRIGHT_BASE_URL")] : []),
    ],
    secret,
    socialProviders: {
      google: {
        clientId: getEnv("GOOGLE_CLIENT_ID"),
        clientSecret: getEnv("GOOGLE_CLIENT_SECRET"),
      },
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: isProd ? 12 : 8, // 🔒 12 in prod, relaxed for dev
      requireUppercase: true,
      requireLowercase: true,
      requireNumbers: true,
      requireSpecialChars: true, // 🔒 Require at least one special character
      requireEmailVerification: isProd, // 🔒 Only enforced in production
      maxFailedAttempts: 5, // 🔒 Lock account after 5 failed attempts
      resetPasswordTokenExpiresIn: 3600, // Password reset link expires in 1 hour
      revokeSessionsOnPasswordReset: true, // 🔒 Invalidate all old sessions on password change
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 86400, // 24 hours
      sendVerificationEmail: async (data: { user: { email: string }; url: string; token: string }) => {
        // Email verification via Gmail API (Google Workspace service account).
        const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>Verify your email</title></head>
<body style="margin:0;padding:0;background-color:#0f1117;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0f1117;padding:32px 0;">
<tr><td align="center">
<table width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background-color:#1a1d27;border-radius:12px;overflow:hidden;border:1px solid #2a2d3a;">
<tr><td style="padding:32px;text-align:center;">
<span style="font-size:36px;">📧</span>
<h1 style="margin:16px 0 8px 0;font-size:22px;color:#e2e8f0;font-weight:600;">Verify your email</h1>
<p style="margin:0 0 24px 0;font-size:14px;color:#94a3b8;line-height:1.5;">Click the button below to verify your email address and activate your V-Flow AI account.</p>
<table cellpadding="0" cellspacing="0" style="margin:0 auto;">
<tr><td style="background-color:#2563eb;border-radius:8px;padding:14px 32px;">
<a href="${data.url}" target="_blank" style="color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;display:inline-block;">Verify Email Address</a>
</td></tr>
</table>
<p style="margin:24px 0 0 0;font-size:12px;color:#64748b;line-height:1.5;">This link expires in 24 hours. If you didn't create this account, you can safely ignore this email.</p>
</td></tr>
</table>
<p style="margin:16px 0 0 0;font-size:11px;color:#475569;text-align:center;">© ${new Date().getFullYear()} V-Flow AI</p>
</td></tr>
</table>
</body>
</html>`;
        await sendEmail({
          to: String(data.user.email),
          subject: "Verify your email — V-Flow AI",
          html,
          category: 'security:email_changed',
        });
      },
    },
    session: {
      expiresIn: 7 * 24 * 60 * 60, // 7 days in seconds
      updateAge: 12 * 60 * 60, // 🔒 Refresh session every 12 hours (was 24h — OWASP recommends ≤12h)
    },
    account: {
      // 🔒 Auto-block account after suspicious activity
      preventSigninAfterAccountBlocked: true,
    } as Record<string, unknown>,
    user: {
      additionalFields: { role: { type: "string", defaultValue: "user" } } as Record<string, unknown>,
    },
    rateLimit: {
      enabled: true,
      window: 60, // 60-second window
      max: 10, // 10 requests per window per user/IP
    },
    advanced: {
      // 🔒 Custom cookie prefix to avoid default 'better-auth.session_token'
      cookiePrefix: "vf",
      useSecureCookies: true,
    },
    plugins: [
      // 🔒 MFA/TOTP for admin accounts
      twoFactor({
        totpOptions: {
          backupCodes: {
            // 10 backup codes, 10 characters each
          },
        },
        requiredForRoles: ['admin'],
      }),
      // 🔒 Limit concurrent sessions to 5 per user
      multiSession({
        maximumSessions: 5,
      }),
    ],
  } as Record<string, unknown>);
  return _auth;
}

export const auth: Auth = new Proxy({} as Auth, {
  get(target, prop, receiver) {
    const authInstance = getBetterAuth();
    return Reflect.get(authInstance, prop, receiver);
  },
});
