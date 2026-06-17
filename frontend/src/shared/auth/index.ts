/**
 * Auth module — CLIENT-SIDE auth helpers only.
 *
 * The server-side better-auth instance lives in @/server/auth/better-auth.ts.
 * Do NOT re-export it from here — that would leak server-only code into
 * the client bundle. Import directly from @/server/auth/better-auth in
 * server code, and use @/services/authClient (better-auth/react) in client code.
 */

// Server-side auth: import { auth, getBetterAuth } from '@/server/auth/better-auth'
// Client-side auth: import { authClient } from '@/services/authClient'
