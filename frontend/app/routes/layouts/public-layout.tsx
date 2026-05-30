import { Outlet } from "react-router";
import { FullAppProviders } from "../../../src/app/providers/FullAppProviders";
import { LandingErrorBoundary } from "../../../src/features/landing/LandingErrorBoundary";

export default function PublicLayout() {
  return (
    <FullAppProviders>
      <LandingErrorBoundary>
        <Outlet />
      </LandingErrorBoundary>
    </FullAppProviders>
  );
}
