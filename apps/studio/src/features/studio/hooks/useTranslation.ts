import { useCallback } from 'react';
import { GenerationSettings } from '@/types';

interface UseTranslationProps {
  requireSignedInForAiTool: (actionLabel: string) => boolean;
  text: string;
  setText: React.Dispatch<React.SetStateAction<string>>;
  targetLang: string;
  settings: GenerationSettings;
  setIsAiWriting: (b: boolean) => void;
  loadGeminiService: () => Promise<any>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  syncRuntimeBlockedStateFromError: (engine: any, error: any) => void;
}

export function useTranslation({
  requireSignedInForAiTool,
  text,
  setText,
  targetLang,
  settings,
  setIsAiWriting,
  loadGeminiService,
  showToast,
  syncRuntimeBlockedStateFromError,
}: UseTranslationProps) {
  const handleTranslate = useCallback(async () => {
    if (!requireSignedInForAiTool('Translate')) return;
    const currentText = text;
    
    if (!currentText) return showToast("Enter text first", "info");
    
    setIsAiWriting(true);
    try {
      const { translateText } = await loadGeminiService();
      const translated = await translateText(currentText, targetLang, settings);
      setText(translated);
      showToast("Translation Complete", "success");
    } catch(e: any) {
      syncRuntimeBlockedStateFromError(settings.engine, e);
      showToast(e.message, "error");
    } finally {
      setIsAiWriting(false);
    }
  }, [requireSignedInForAiTool, text, setText, targetLang, settings, setIsAiWriting, loadGeminiService, showToast, syncRuntimeBlockedStateFromError]);

  return { handleTranslate };
}
