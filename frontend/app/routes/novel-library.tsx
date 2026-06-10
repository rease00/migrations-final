import { useEffect } from "react";
import { useNavigate } from "react-router";
import { RouteLoadingShell } from "../../src/ui/RouteLoadingShell";

export function HydrateFallback() {
  return <RouteLoadingShell label="Redirecting…" />;
}

export default function NovelLibraryRoute() {
  const navigate = useNavigate();
  useEffect(() => {
    navigate("/novel", { replace: true });
  }, [navigate]);
  return <RouteLoadingShell label="Redirecting…" />;
}
