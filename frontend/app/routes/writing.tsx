import { redirect } from "react-router";
import type { Route } from "./+types/writing";

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const path = url.pathname;
  
  let target = "/novel";
  
  if (path.includes("writing")) {
    target = "/studio/writing";
  } else if (path.includes("studio")) {
    target = "/studio";
  } else if (path.includes("library")) {
    target = "/novel/library";
  } else if (path.includes("profile")) {
    target = "/settings/profile";
  } else if (path.includes("account")) {
    target = "/settings/account";
  }

  return redirect(`${target}${url.search}`);
}

export default function GenericRedirect() {
  return null;
}
