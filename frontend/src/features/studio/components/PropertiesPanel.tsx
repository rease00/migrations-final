import React from 'react';
import type { VoiceOption } from '@/types';
import { StudioControlsPanel } from '../../../app/workspace/components/StudioControlsPanel';

interface PropertiesPanelProps {
  isDarkUi: boolean;
  isPhone: boolean;
  isDesktop: boolean;
  isNarrowDesktop: boolean;
  isShortPhone: boolean;
  shouldDockStudioPanelBelowEditor: boolean;
  studioRailTabs: { listProps: Record<string, unknown>; getTabProps: (tabId: string, disabled?: boolean) => Record<string, unknown> };
  studioRailTabItems: Array<{ id: string; label: string; disabled?: boolean }>;
  getStudioRailTabDotClassName: (isActive: boolean, isDisabled: boolean) => string;
  toggleStudioMobilePanel: (panel: string) => void;
  studioMusicTrackOptions: Array<{ id: string; label: string }>;
  customMusicTrackInputRef: React.RefObject<HTMLInputElement | null>;
  clearCustomMusicTrackUpload: () => void;
  handleCustomMusicTrackInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  studioVoiceOptions: VoiceOption[];
  studioFreeVoiceOptions: VoiceOption[];
  studioProVoiceOptions: VoiceOption[];
  resolveVoiceDisplayMeta: (voice: VoiceOption) => { name: string; countryTag: string };
  resolveVoicePersonaLabel: (voice: VoiceOption) => string;
  isVoiceLockedForFreeTier: (engine: string, voice: VoiceOption) => boolean;
  openVoiceConversionForVoiceId: (voiceId: string, name?: string, id?: string) => void;
  isStudioMultiSpeakerEnabled: boolean;
  hasStudioExplicitMultiSpeakerScript: boolean;
  castSpeakers: string[];
  castVoiceOptions: VoiceOption[];
  castFreeVoiceOptions: VoiceOption[];
  isAutoAssigningCast: boolean;
  autoAssignCastVoices: () => Promise<void>;
  activeScriptLanguageCode: string;
  studioCrewTags: string[];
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
