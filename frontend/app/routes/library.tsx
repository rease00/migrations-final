// Redirect-only route — no UI rendered
import { useEffect } from "react";
import { useNavigate } from "react-router";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";

export function HydrateFallback() {
  return <RouteLoadingShell label="Redirecting…" />;
}

export default function LibraryRoute() {
  const navigate = useNavigate();
  useEffect(() => {
    navigate("/app/novel", { replace: true });
  }, [navigate]);
  return <RouteLoadingShell label="Redirecting…" />;
}
