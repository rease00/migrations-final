import React, { Suspense } from 'react';
import { useNavigate } from 'react-router';
import { loadLegacyMainApp } from './workspaceMainAppLoader';
import { WorkspaceLoadingShell } from './components/WorkspaceLoadingShell';

const LegacyMainApp = React.lazy(loadLegacyMainApp);

export function WorkspaceMainApp() {
  const navigate = useNavigate();
  return (
    <Suspense
      fallback={
        <WorkspaceLoadingShell
          title="Loading workspace"
          description="Pulling in the full production workspace only after your session handoff finishes."
          loading
          badges={[
            { label: 'Network', value: 'Optimizing' },
            { label: 'Handoff', value: 'Active' },
            { label: 'Security', value: 'Verified' },
          ]}
        />
      }
    >
      <LegacyMainApp />
    </Suspense>
  );
}
