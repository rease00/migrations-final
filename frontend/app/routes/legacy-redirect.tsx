import { Navigate, useLocation } from "react-router";

export default function LegacyRedirect() {
  const location = useLocation();
  const target = `/app${location.pathname}${location.search}`;
  return <Navigate to={target} replace />;
}
