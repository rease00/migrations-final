import type { CharacterProfile, VoiceOption, GenerationSettings, ClonedVoice } from '@/types';
import { normalizeSpeakerMapKey } from './mainAppHelpers';
import { resolveVoiceDisplayLabel } from './studioVoiceLogic';
import { DEFAULT_GEM_VOICE_ID } from './studioTypes';
import type { VoiceCloneTarget } from './studioTypes';
import type { VoiceCloneModalResult } from '@/features/voice-cloning/VoiceCloneModal';
import type { SpeakerVcReference } from './studioTypes';

export const openCharacterModal = (
  char: CharacterProfile | undefined,
  presetVoiceId: string | undefined,
  settings: GenerationSettings,
  getEngineVoiceCatalogFn: (engine: GenerationSettings['engine']) => VoiceOption[],
  getValidVoiceIdForEngineFn: (engine: GenerationSettings['engine'], candidateId: string) => string,
  setEditingCharFn: (char: CharacterProfile | null) => void,
  setCharFormFn: (form: CharacterProfile) => void,
  setCharacterModalOpenFn: (open: boolean) => void
) => {
  if (char) {
    setEditingCharFn(char);
    setCharFormFn(char);
  } else {
    setEditingCharFn(null);
    const colors = ['#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981', '#06b6d4', '#3b82f6', '#8b5cf6', '#d946ef', '#f43f5e'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)] || '#6366f1';
    const defaultCatalog = getEngineVoiceCatalogFn(settings.engine);

    setCharFormFn({
      id: Date.now().toString(),
      name: '',
      voiceId: getValidVoiceIdForEngineFn(
        settings.engine,
        presetVoiceId || defaultCatalog[0]?.id || DEFAULT_GEM_VOICE_ID
      ),
      gender: 'Unknown',
      age: 'Adult',
      avatarColor: randomColor,
    });
  }
  setCharacterModalOpenFn(true);
};

export const saveCharacter = (
  charForm: CharacterProfile,
  editingChar: CharacterProfile | null,
  updateCharacterFn: (char: CharacterProfile) => void,
  setCharacterModalOpenFn: (open: boolean) => void,
  showToastFn: (msg: string, type: 'success' | 'error' | 'info') => void
) => {
  if (!charForm.name.trim()) {
    showToastFn('Character Name required', 'error');
    return;
  }
  updateCharacterFn(charForm);
  setCharacterModalOpenFn(false);
  showToastFn(editingChar ? 'Character Updated' : 'Character Added', 'success');
};

export const deleteChar = (
  id: string,
  deleteCharacterFn: (id: string) => void,
  showToastFn: (msg: string, type: 'success' | 'error' | 'info') => void
) => {
  if (confirm('Delete this character?')) {
    deleteCharacterFn(id);
    showToastFn('Character Deleted', 'info');
  }
};

export const openVoiceCloneModal = (
  target: VoiceCloneTarget,
  setVoiceCloneTargetFn: (target: VoiceCloneTarget) => void,
  setIsVoiceCloneModalOpenFn: (open: boolean) => void
) => {
  setVoiceCloneTargetFn(target);
  setIsVoiceCloneModalOpenFn(true);
};

export const cleanupVoiceCloneTargetSource = (target?: VoiceCloneTarget | null) => {
  if (!target?.sourceVoiceUrlNeedsCleanup) return;
  try {
    URL.revokeObjectURL(target.sourceVoiceUrl);
  } catch {
    // Ignore URL cleanup failures.
  }
};

export const closeVoiceCloneModal = (
  cleanupVoiceCloneTargetSourceFn: (target?: VoiceCloneTarget | null) => void,
  voiceCloneTargetRef: { current: VoiceCloneTarget | null },
  setIsVoiceCloneModalOpenFn: (open: boolean) => void,
  setVoiceCloneTargetFn: (target: VoiceCloneTarget | null) => void
) => {
  cleanupVoiceCloneTargetSourceFn(voiceCloneTargetRef.current);
  setIsVoiceCloneModalOpenFn(false);
  setVoiceCloneTargetFn(null);
};

export const handleVoiceCloneCreated = (
  result: VoiceCloneModalResult,
  voiceCloneTargetRef: { current: VoiceCloneTarget | null },
  settings: GenerationSettings,
  speakerVcReferenceMap: Record<string, SpeakerVcReference>,
  closeVoiceCloneModalFn: () => void,
  setSpeakerVcReferenceMapFn: (updater: (prev: Record<string, SpeakerVcReference>) => Record<string, SpeakerVcReference>) => void,
  showToastFn: (msg: string, type: 'success' | 'error' | 'info') => void
) => {
  const target = voiceCloneTargetRef.current;
  const speakerName = String(target?.speakerName || '').trim();
  if (!speakerName) {
    closeVoiceCloneModalFn();
    showToastFn('Reference audio saved for this session.', 'success');
    return;
  }
  const speakerKey = normalizeSpeakerMapKey(speakerName);
  if (!speakerKey) {
    closeVoiceCloneModalFn();
    showToastFn('Reference audio saved for this session.', 'success');
    return;
  }
  const nextReference: SpeakerVcReference = {
    referenceArtifactId: String(result.referenceArtifactId || '').trim() || undefined,
    referenceAudioUrl: String(result.referenceAudioUrl || '').trim(),
    referenceAudioName: String(result.referenceAudioName || 'reference.wav').trim() || 'reference.wav',
    sourceVoiceId: String(result.sourceVoiceId || target?.voiceId || '').trim(),
    sourceVoiceName: String(result.sourceVoiceName || target?.sourceVoiceLabel || speakerName).trim(),
    sourceVoiceEngine: String(result.sourceVoiceEngine || target?.sourceVoiceEngine || settings.engine || '').trim(),
    consumedVcUnits: Math.max(0, Number(result.consumedVcUnits || 0)),
    updatedAt: Date.now(),
  };
  const existingReference = speakerVcReferenceMap[speakerKey];
  setSpeakerVcReferenceMapFn((prev) => ({
    ...prev,
    [speakerKey]: nextReference,
  }));
  closeVoiceCloneModalFn();
  showToastFn(
    existingReference ? `Reference audio updated for ${speakerName}.` : `Reference audio added for ${speakerName}.`,
    'success'
  );
};

export const clearSpeakerVcReference = (
  speakerName: string,
  setSpeakerVcReferenceMapFn: (updater: (prev: Record<string, SpeakerVcReference>) => Record<string, SpeakerVcReference>) => void
) => {
  const speakerKey = normalizeSpeakerMapKey(String(speakerName || '').trim());
  if (!speakerKey) return;
  setSpeakerVcReferenceMapFn((prev) => {
    if (!prev[speakerKey]) return prev;
    const next = { ...prev };
    delete next[speakerKey];
    return next;
  });
};

export const openVoiceConversionForVoiceId = (
  voiceId: string,
  speakerName: string | undefined,
  characterId: string | undefined,
  enableStudioMultiSpeakerFn: () => void,
  getVoiceByIdFn: (voiceId: string) => VoiceOption | undefined,
  openVoiceCloneModalFn: (target: VoiceCloneTarget) => void,
  settings: GenerationSettings
) => {
  enableStudioMultiSpeakerFn();
  const voice = getVoiceByIdFn(voiceId);
  const sourceVoiceLabel = voice ? resolveVoiceDisplayLabel(voice) : String(speakerName || 'Selected speaker').trim() || 'Selected speaker';
  openVoiceCloneModalFn({
    voiceId,
    speakerName: speakerName ? String(speakerName).trim() : undefined,
    characterId,
    sourceVoiceLabel,
    sourceVoiceEngine: String(voice?.engine || settings.engine || '').trim(),
    sourceVoiceUrl: '',
    sourceVoiceUrlNeedsCleanup: false,
  });
};