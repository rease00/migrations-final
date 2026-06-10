import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { getDrizzleDb } from "../db/drizzleClient"
import * as schema from "../db/schema"

let _auth: any = null

export function getBetterAuth(): any {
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
  _auth = betterAuth({
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema: schema,
    }),
    baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3100/api/auth",
    trustedOrigins: [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://localhost:3100",
      "http://127.0.0.1:3100",
      "http://localhost:3101",
      "http://127.0.0.1:3101",
      "http://localhost:3102",
      "http://127.0.0.1:3102",
      "http://localhost:3103",
      "http://127.0.0.1:3103",
      "http://localhost:5173",
      "http://127.0.0.1:5173",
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
    },
    user: {
      additionalFields: { role: { type: "string", defaultValue: "user" } },
    },
  })
  return _auth
}

export const auth = new Proxy({} as any, {
  get(target, prop, receiver) {
    const authInstance = getBetterAuth()
    return Reflect.get(authInstance, prop, receiver)
  }
})
