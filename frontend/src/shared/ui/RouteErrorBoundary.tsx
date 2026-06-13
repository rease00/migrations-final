import { isRouteErrorResponse, useRouteError, useNavigate } from "react-router";
import { cn } from "@/ui/cn";

export default function RouteErrorBoundary() {
  const error = useRouteError();
  const navigate = useNavigate();
  
  let title = "Something went wrong";
  let message = "An unexpected error occurred. Please try again.";
  
  if (isRouteErrorResponse(error)) {
    title = `${error.status} ${error.statusText}`;
    if (error.status === 404) message = "This page doesn't exist.";
    if (error.status === 403) message = "You don't have access to this page.";
    if (error.status === 401) message = "Please sign in to continue.";
  } else if (error instanceof Error) {
    message = error.message;
  }
  
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0a0a0f] px-4">
      <div className="text-center max-w-md">
        <h1 className="text-5xl font-bold text-white mb-4">{title}</h1>
        <p className="text-slate-400 mb-2">{message}</p>
        <button
          onClick={() => navigate("/app/studio")}
          className={cn("mt-8 inline-flex h-12 items-center justify-center rounded-xl bg-[color:var(--vf-surface-elevated)] px-8 text-sm font-semibold text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface-soft)] transition-all border border-[color:var(--vf-border)]/40")}
        >
          Go to Studio
        </button>
      </div>
    </div>
  );
}
