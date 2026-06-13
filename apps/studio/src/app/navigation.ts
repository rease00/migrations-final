import { normalizeLoginRouteMode } from "../shared/auth/signupLock";

export const APP_ROUTE_PATHS = {
  main: "/app",
  studio: "/app/studio",
  reader: "/app/reader",
  readerV2: "/app/reader-v2",
  voices: "/app/voices",
  runs: "/app/runs",
  admin: "/app/admin",
  billing: "/app/billing",
  settings: "/app/settings",
  account: "/app/account",
  login: "/app/login",
  onboarding: "/app/onboarding",
  userIdSetup: "/app/user-id-setup",
  profile: "/app/profile",
  // novel: "/app/novel", /* Novel app moved to separate deployment */
} as const;

export const PUBLIC_ROUTE_PATHS = {
  landing: "/landing",
  billing: "/billing",
} as const;

export type AppRoutePath =
  (typeof APP_ROUTE_PATHS)[keyof typeof APP_ROUTE_PATHS];
export type AuthRouteMode = "login" | "signup";

const INTERNAL_NEXT_ALLOWLIST = new Set<string>([
  APP_ROUTE_PATHS.main,
  APP_ROUTE_PATHS.studio,
  // APP_ROUTE_PATHS.writing,
  // APP_ROUTE_PATHS.novel, /* Novel app moved to separate deployment */
  APP_ROUTE_PATHS.reader,
  APP_ROUTE_PATHS.readerV2,
  APP_ROUTE_PATHS.voices,
  APP_ROUTE_PATHS.runs,
  APP_ROUTE_PATHS.admin,
  APP_ROUTE_PATHS.billing,
  APP_ROUTE_PATHS.settings,
  APP_ROUTE_PATHS.account,
  PUBLIC_ROUTE_PATHS.billing,
  APP_ROUTE_PATHS.onboarding,
  APP_ROUTE_PATHS.profile,
  APP_ROUTE_PATHS.userIdSetup,
]);

const INTERNAL_NEXT_PATH_PATTERNS = [
  /^\/app\/novel\/[^/?#]+\/read$/i,
  /^\/app\/reader\/.+$/i,
];

const INTERNAL_NEXT_ORIGIN = "https://voiceflow.internal";

const normalizeInternalPathname = (pathname: string): string => {
  const safePath =
    String(pathname || "")
      .trim()
      .replace(/\/+$/, "") || "/";
  return safePath === "" ? "/" : safePath;
};

const parseInternalNextPath = (candidate?: string | null): string | null => {
  const raw = String(candidate || "").trim();
  if (!raw) return null;
  try {
    const url = new URL(raw, INTERNAL_NEXT_ORIGIN);
    if (url.origin !== INTERNAL_NEXT_ORIGIN) return null;
    const pathname = normalizeInternalPathname(url.pathname);
    const allowlisted =
      INTERNAL_NEXT_ALLOWLIST.has(pathname) ||
      INTERNAL_NEXT_PATH_PATTERNS.some((pattern) => pattern.test(pathname));
    if (!allowlisted) return null;
    return `${pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
};

export const resolveSafeInternalNextPath = (
  candidate?: string | null,
  fallback: string | null = null,
): string | null =>
  parseInternalNextPath(candidate) || parseInternalNextPath(fallback);

export const resolveLoginPath = (
  mode?: AuthRouteMode,
  nextPath?: string | null,
): string => {
  const params = new URLSearchParams();
  const normalizedMode = normalizeLoginRouteMode(mode);
  if (normalizedMode) params.set("mode", normalizedMode);
  const safeNextPath = resolveSafeInternalNextPath(nextPath, null);
  if (safeNextPath) params.set("next", safeNextPath);
  if (!params.toString()) return APP_ROUTE_PATHS.login;
  return `${APP_ROUTE_PATHS.login}?${params.toString()}`;
};

/**
 * @deprecated kept for backward compatibility
 * Determines if account data should be bootstrapped for a given path.
 */
export const shouldBootstrapAccountDataForPath = (
  pathname?: string | null,
): boolean => {
  const safePath =
    String(pathname || "")
      .trim()
      .replace(/\/+$/, "") || "/";
  if (!safePath || safePath === "/") return false;
  if (safePath.startsWith("/legal")) return false;
  if (
    safePath === APP_ROUTE_PATHS.login ||
    safePath === APP_ROUTE_PATHS.onboarding
  ) {
    return false;
  }
  return (
    safePath === APP_ROUTE_PATHS.profile ||
    safePath === APP_ROUTE_PATHS.billing ||
    safePath === PUBLIC_ROUTE_PATHS.billing ||
    safePath.startsWith("/app") ||
    // Novel app routes (standalone app with /library, /billing, /account)
    safePath.startsWith("/library") ||
    safePath === "/billing" ||
    safePath === "/account"
  );
};
