import { apiHandler } from "../../src/server/middleware/apiWrapper";

export const loader = apiHandler(
  async (request) => {
    return Response.json({ error: "Not Found" }, { status: 404 });
  },
  { bypassAuth: true }
);

export const action = apiHandler(
  async (request) => {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname.endsWith("/dev/session") || pathname === "/api/dev/session") {
      return Response.json({ ok: true });
    }

    return Response.json({ error: "Not Found" }, { status: 404 });
  },
  { bypassAuth: true }
);
