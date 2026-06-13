import { useCallback, startTransition } from 'react';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';
import { useShallow } from 'zustand/react/shallow';
import { useUser } from '@/contexts/UserContext';
import { useNotifications } from '@/shared/notifications/NotificationProvider';
import { describeStudioDirectorModeState } from '../studioUtils';

export const useStudioAssistant = (
  helpers: {
    requireSignedInForAiTool: (label: string) => boolean;
    loadGeminiService: () => Promise<any>;
    activeScriptLanguageCode: string;
    syncRuntimeBlockedStateFromError: (engine: string, error: any) => void;
    injectDirectorTagsPreservingFormat: (input: string, directed: string) => { text: string };
    syncCast: (cast: any[]) => void;
  }
) => {
  const {
    text,
    setText,
    settings,
    setIsAiWriting,
    studioDirectorModeState,
    setStudioDirectorPreview,
    setStudioEditorMode,
    setDetectedSpeakers,
  } = useStudioStore(
    useShallow((s) => ({
      text: s.text,
      setText: s.setText,
      settings: s.settings,
      setIsAiWriting: s.setIsAiWriting,
      studioDirectorModeState: s.studioDirectorModeState,
      setStudioDirectorPreview: s.setStudioDirectorPreview,
      setStudioEditorMode: s.setStudioEditorMode,
      setDetectedSpeakers: s.setDetectedSpeakers,
    }))
  );

  const { characterLibrary } = useUser();
  const { showToast } = useNotifications();

  const handleProofread = useCallback(async (mode: 'grammar' | 'flow' | 'creative' | 'novel' = 'flow') => {
    if (!helpers.requireSignedInForAiTool(mode === 'grammar' ? 'Grammar' : mode === 'novel' ? 'Audio Novel' : 'Flow')) return;
    const currentText = text;
    
    if (!currentText || !currentText.trim()) return showToast("Enter text to proofread", "info");
    
    setIsAiWriting(true);
    showToast(mode === 'grammar' ? "Fixing Grammar..." : mode === 'novel' ? "Directing Audio Novel..." : "Optimizing...", "info");
    
    try {
        const { proofreadScript } = await helpers.loadGeminiService();
        const polished = await proofreadScript(currentText, settings, mode, {
            languageCode: helpers.activeScriptLanguageCode,
        });
        setText(polished);
        showToast("Script Enhanced", "success");
    } catch (e: any) {
        helpers.syncRuntimeBlockedStateFromError(settings.engine, e);
        showToast(e.message, "error");
    } finally {
        setIsAiWriting(false);
    }
  }, [text, setText, settings, setIsAiWriting, showToast, helpers]);

  const handleDirectorAI = useCallback(async (targetText: string) => {
    if (!helpers.requireSignedInForAiTool('AI Director')) return;
    const safeInput = String(targetText || '');
    if (!safeInput.trim()) {
        showToast('Enter text first', 'info');
        return;
    }
    const activeDirectorModes = describeStudioDirectorModeState(studioDirectorModeState);
    const directorOptions =
        studioDirectorModeState.expressiveEmotion || studioDirectorModeState.autoRewrite
            ? {
                  style: 'natural' as const,
                  tone: studioDirectorModeState.expressiveEmotion ? ('dramatic' as const) : ('neutral' as const),
                  expressiveEmotion: studioDirectorModeState.expressiveEmotion,
                  autoRewrite: studioDirectorModeState.autoRewrite,
              }
            : undefined;
    setIsAiWriting(true);
    try {
        const { autoDirectStudioScript } = await helpers.loadGeminiService();
        const { mood, cast, directedText } = await autoDirectStudioScript(
            safeInput,
            settings,
            directorOptions,
            characterLibrary
        );
        const tagInjection = helpers.injectDirectorTagsPreservingFormat(safeInput, directedText || safeInput);
        const appliedText = String(tagInjection.text || directedText || safeInput);
        const castNames = (cast || [])
            .map((entry: any) => String(entry.name || '').trim())
            .filter((name: string) => name.length > 0);

        setStudioDirectorPreview(null);
        setStudioEditorMode('raw');
        setText(appliedText);

        if (castNames.length > 0) {
            startTransition(() => setDetectedSpeakers(castNames));
            helpers.syncCast(cast as any);
        }

        const moodLabel = String(mood || '').trim() || 'Neutral';
        const speakerNote =
            castNames.length > 0
                ? `${castNames.length} speaker${castNames.length === 1 ? '' : 's'} detected.`
                : 'No new speakers detected.';
        showToast(`AI Director applied (${activeDirectorModes}). Mood: ${moodLabel}. ${speakerNote}`, 'success');
    } catch (e: any) {
        helpers.syncRuntimeBlockedStateFromError(settings.engine, e);
        showToast(e.message, "error");
    } finally {
        setIsAiWriting(false);
    }
  }, [settings, studioDirectorModeState, characterLibrary, setStudioDirectorPreview, setStudioEditorMode, setText, setDetectedSpeakers, showToast, setIsAiWriting, helpers]);

  return {
    handleProofread,
    handleDirectorAI,
  };
};
