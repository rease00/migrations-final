import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { getDrizzleDb } from "../db/drizzleClient"
import * as schema from "../db/schema"

let _auth: any = null

export function getBetterAuth(): any {
  if (_auth) return _auth

  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("BETTER_AUTH_SECRET is required in production environment.");
  }

  const db = getDrizzleDb();
  _auth = betterAuth({
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema: schema,
    }),
    baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
    trustedOrigins: [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://localhost:3100",
      "http://127.0.0.1:3100",
      "http://localhost:3101",
      "http://127.0.0.1:3101",
      "http://localhost:3102",
      "http://127.0.0.1:3102",
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
      ...(process.env.PLAYWRIGHT_BASE_URL ? [process.env.PLAYWRIGHT_BASE_URL] : []),
    ],
    secret: secret || "fallback_secret_for_local_dev_1234567890",
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID || "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
      },
    },
    emailAndPassword: { enabled: true, autoSignIn: true },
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
