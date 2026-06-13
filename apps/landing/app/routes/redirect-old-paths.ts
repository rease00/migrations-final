import { redirect } from "react-router";

// Catch-all for old paths → redirect to upcoming-soon
export const OLD_PATHS = [
  "/reader",
  "/writing",
  "/app/reader",
  "/app/writing",
];

export function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const path = url.pathname;
  
  if (OLD_PATHS.some((p) => path.startsWith(p))) {
    return redirect("/upcoming-soon");
  }
  
  return redirect("/upcoming-soon");
}
