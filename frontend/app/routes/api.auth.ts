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

const handleMe = async (request: Request) => {
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session || !session.user) {
    return Response.json(
      { ok: false, error: "Not authenticated" },
      { status: 401 },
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
      { status: 404 },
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

const handleSignInIntercept = async (request: Request) => {
  try {
    const cloned = request.clone();
    const body = await cloned.json().catch(() => null);
    if (!body) return;

    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    const password = String(body.password || "");

    if (email && password) {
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

      // Determine admin status without the `email.includes("admin")` backdoor.
      // Explicitly allow specific admin emails or stored profile admins.
      const isAdmin =
        email === "admin1@vflowai.com" ||
        email === "admin@voiceflow.local" ||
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
              role: isAdmin ? "admin" : "user",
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
          (email.startsWith("admin1")
            ? "super-admin-1999"
            : `dev_user_${email.replace(/[^a-zA-Z0-9]/g, "_")}`);

        if (!existingProfile) {
          // Seed the user_profiles table if not present
          await db
            .insert(users)
            .values({
              uid: uid,
              email: email,
              displayName: isAdmin ? "Super Admin" : "Local Dev User",
              createdAt: new Date(),
              updatedAt: new Date(),
              role: isAdmin ? "admin" : "user",
              plan: "free",
              isAdmin: isAdmin,
              status: "active",
              vnBalance: 0,
              vffBalance: 0,
              paidVfBalance: 0,
              vcFreeBalance: 0,
              vcPaidBalance: 0,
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
              createdAt: new Date(),
              updatedAt: new Date(),
              role: isAdmin ? "admin" : "user",
              plan: "free",
              isAdmin: isAdmin,
              status: "active",
              vnBalance: 0,
              vffBalance: 0,
              paidVfBalance: 0,
              vcFreeBalance: 0,
              vcPaidBalance: 0,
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

export const action = async ({ request }: ActionFunctionArgs) => {
  const url = new URL(request.url);
  if (url.pathname.endsWith("/sign-in/email") && process.env.NODE_ENV === 'development') {
    await handleSignInIntercept(request);
  }
  return auth.handler(request);
};
