'use client';

import React from 'react';
import { AppScreen } from '@/types';
import { RedesignedAccountView } from '../account/AccountCommandCenter';

export const Profile: React.FC<{ setScreen: (s: AppScreen) => void }> = ({ setScreen }) => {
  return <RedesignedAccountView setScreen={setScreen} embeddedMode={false} />;
};
