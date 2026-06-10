import { apiHandler } from "../../src/server/middleware/apiWrapper";

// DEV ROUTE: only accessible in development environment.
// In production, returns 404 to prevent any auth bypass or information leakage.
const isDev = process.env.NODE_ENV === 'development';

export const loader = apiHandler(
  async (request) => {
    return Response.json({ error: "Not Found" }, { status: 404 });
  },
  { bypassAuth: true }
);

export const action = apiHandler(
  async (request) => {
    if (!isDev) {
      return Response.json({ error: "Not Found" }, { status: 404 });
    }
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname.endsWith("/dev/session") || pathname === "/api/dev/session") {
      return Response.json({ ok: true });
    }

    return Response.json({ error: "Not Found" }, { status: 404 });
  },
  { bypassAuth: true }
);
