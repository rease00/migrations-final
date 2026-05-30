'use client';

import React, { Suspense } from 'react';
import type { AppScreen } from '@/types';
import { loadLegacyMainApp } from './workspaceMainAppLoader';
import { WorkspaceLoadingShell } from './components/WorkspaceLoadingShell';

const LegacyMainApp = React.lazy(loadLegacyMainApp);

export function WorkspaceMainApp({ setScreen }: { setScreen: (screen: AppScreen) => void }) {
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
      <LegacyMainApp setScreen={setScreen} />
    </Suspense>
  );
}
