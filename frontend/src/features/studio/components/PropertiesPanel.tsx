import React from 'react';
import { StudioControlsPanel } from '../../../app/workspace/components/StudioControlsPanel';

interface PropertiesPanelProps {
  isDarkUi: boolean;
  isPhone: boolean;
  isDesktop: boolean;
  isNarrowDesktop: boolean;
  isShortPhone: boolean;
  shouldDockStudioPanelBelowEditor: boolean;
  studioRailTabs: any;
  studioRailTabItems: Array<{ id: string; label: string; disabled?: boolean }>;
  getStudioRailTabDotClassName: (isActive: boolean, isDisabled: boolean) => string;
  toggleStudioMobilePanel: (panel: string) => void;
  studioMusicTrackOptions: Array<{ id: string; label: string }>;
  customMusicTrackInputRef: React.RefObject<HTMLInputElement | null>;
  clearCustomMusicTrackUpload: () => void;
  handleCustomMusicTrackInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  studioVoiceOptions: any[];
  studioFreeVoiceOptions: any[];
  studioProVoiceOptions: any[];
  resolveVoiceDisplayMeta: (voice: any) => { name: string; countryTag: string };
  resolveVoicePersonaLabel: (voice: any) => string;
  isVoiceLockedForFreeTier: (engine: string, voice: any) => boolean;
  openVoiceConversionForVoiceId: (voiceId: string, name?: string, id?: string) => void;
  isStudioMultiSpeakerEnabled: boolean;
  hasStudioExplicitMultiSpeakerScript: boolean;
  castSpeakers: string[];
  castVoiceOptions: any[];
  castFreeVoiceOptions: any[];
  isAutoAssigningCast: boolean;
  autoAssignCastVoices: () => Promise<void>;
  activeScriptLanguageCode: string;
  studioCrewTags: any[];
  resolveMappedVoiceForSpeaker: (speaker: string) => string | undefined;
  enableStudioMultiSpeaker: () => void;
  shouldShowStudioQueuePanel: boolean;
  studioQueueDraftPartCount: number;
  maxCharsPerGeneration: number;
  studioQueueEligible: boolean;
  isStudioQueueModeEnabled: boolean;
  resumeStudioQueue: () => Promise<void>;
  clearStudioQueueState: () => Promise<void>;
  deleteStudioQueueItem: (itemId: string) => Promise<void>;
  retryStudioQueueItem: (itemId: string) => void;
  reorderStudioQueueItems: (items: string[]) => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = (props) => {
  return <StudioControlsPanel {...props} />;
};
