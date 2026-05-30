import React from "react";

const WorkspaceScreen = React.lazy(() =>
  import("../../src/app/workspace/WorkspaceScreen").then((m) => ({ default: m.WorkspaceScreen }))
);

export default function WorkspaceCatchallRoute() {
  return (
    <React.Suspense fallback={null}>
      <WorkspaceScreen />
    </React.Suspense>
  );
}
