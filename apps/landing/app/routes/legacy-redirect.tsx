// TODO: Migrate from frontend/app/routes/legacy-redirect.tsx
import { redirect } from "react-router";
import type { LoaderFunctionArgs } from "react-router";

export async function loader({ request }: LoaderFunctionArgs) {
  return redirect("/landing");
}
