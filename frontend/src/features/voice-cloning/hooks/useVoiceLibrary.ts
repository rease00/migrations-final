import { useState, useMemo } from 'react';
import type { VoiceOption, TtsEngineKey } from '@/types';

interface UseVoiceLibraryProps {
  voiceLibraryVoices: VoiceOption[];
  selectedEngine?: TtsEngineKey;
}

/**
 * Hook for managing voice library state, filtering, and categorization.
 * Extracts searching and audit logic from the main TabContent component.
 */
export const useVoiceLibrary = ({
  voiceLibraryVoices,
  selectedEngine,
}: UseVoiceLibraryProps) => {
  const [voiceLibrarySearch, setVoiceLibrarySearch] = useState('');

  const filteredVoiceLibraryCatalog = useMemo(() => {
    const searchToken = voiceLibrarySearch.trim().toLowerCase();
    
    return voiceLibraryVoices.filter((voice) => {
      // 1. Filter by engine if provided
      // If voice.engine is present, it must match selectedEngine
      if (selectedEngine && voice.engine && voice.engine !== selectedEngine) {
        return false;
      }

      // 2. Filter by search token
      if (!searchToken) return true;

      const nameMatch = String(voice.name || '').toLowerCase().includes(searchToken);
      const idMatch = String(voice.id || '').toLowerCase().includes(searchToken);
      const accentMatch = String(voice.accent || '').toLowerCase().includes(searchToken);
      const countryMatch = String(voice.country || '').toLowerCase().includes(searchToken);
      const genderMatch = String(voice.gender || '').toLowerCase().includes(searchToken);

      return nameMatch || idMatch || accentMatch || countryMatch || genderMatch;
    });
  }, [voiceLibraryVoices, voiceLibrarySearch, selectedEngine]);

  const maleVoiceLibraryCatalog = useMemo(() => 
    filteredVoiceLibraryCatalog.filter(v => v.gender === 'Male'),
    [filteredVoiceLibraryCatalog]
  );

  const femaleVoiceLibraryCatalog = useMemo(() => 
    filteredVoiceLibraryCatalog.filter(v => v.gender === 'Female'),
    [filteredVoiceLibraryCatalog]
  );

  const voiceLibraryAuditSummary = useMemo(() => {
    const totalCount = voiceLibraryVoices.length;
    const filteredCount = filteredVoiceLibraryCatalog.length;
    
    let freeCount = 0;
    let proCount = 0;
    let clonedCount = 0;

    filteredVoiceLibraryCatalog.forEach(voice => {
      const tier = String(voice.accessTier || (voice.isPlanRestricted ? 'pro' : 'free')).trim().toLowerCase();
      if (tier === 'pro') proCount++;
      else freeCount++;

      if (voice.isCloned) clonedCount++;
    });

    return {
      totalCount,
      filteredCount,
      freeCount,
      proCount,
      clonedCount,
    };
  }, [voiceLibraryVoices, filteredVoiceLibraryCatalog]);

  return {
    voiceLibrarySearch,
    setVoiceLibrarySearch,
    filteredVoiceLibraryCatalog,
    maleVoiceLibraryCatalog,
    femaleVoiceLibraryCatalog,
    voiceLibraryAuditSummary,
  };
};
