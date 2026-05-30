import { useCallback, useMemo } from 'react';
import { useAssistantStore } from '@/features/assistant/stores/useAssistantStore';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';
import { GenerationSettings, StudioEditorMode } from '@/types';
import { AssistantRequestOptions, AssistantQuickAction, AssistantApplyMode } from '@/app/workspace/studioTypes';
import { sanitizeUiText } from '@/shared/ui/terminology';
import { formatFrontendError } from '@/shared/errors/formatFrontendError';

interface UseAssistantProps {
  requireSignedInForAiTool: (actionLabel: string) => boolean;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  syncRuntimeBlockedStateFromError: (engine: any, error: any) => void;
  loadGeminiService: () => Promise<any>;
  hasAdminConsoleAccess: boolean;
}

export function useAssistant({
  requireSignedInForAiTool,
  showToast,
  syncRuntimeBlockedStateFromError,
  loadGeminiService,
  hasAdminConsoleAccess,
}: UseAssistantProps) {
  const {
    chatInput,
    setChatInput,
    setChatHistory,
    setIsChatLoading,
    assistantAutoApply,
    assistantApplyMode,
    lastAssistantDraft,
    setLastAssistantDraft,
  } = useAssistantStore();

  const { text, setText, setStudioEditorMode, settings } = useStudioStore();

  const normalizeAssistantEditorDraft = useCallback((raw: string): string => {
    const normalized = String(raw || '').replace(/\r\n/g, '\n').trim();
    if (!normalized) return '';

    const fenced = normalized.match(/^```(?:[a-z0-9_-]+)?\s*([\s\S]*?)```$/i);
    const content = fenced ? String(fenced[1] || '') : normalized;
    return content.trim();
  }, []);

  const applyAssistantDraftToEditor = useCallback((rawDraft: string, mode: AssistantApplyMode): boolean => {
    const nextDraft = normalizeAssistantEditorDraft(rawDraft);
    if (!nextDraft) return false;

    setText((previous) => {
      const current = String(previous || '');
      if (mode === 'replace' || !current.trim()) return nextDraft;
      const joiner = current.endsWith('\n') ? '\n' : '\n\n';
      return `${current}${joiner}${nextDraft}`;
    });
    setStudioEditorMode('raw');
    return true;
  }, [normalizeAssistantEditorDraft, setText, setStudioEditorMode]);

  const handleAssistantRequest = useCallback(async (
    requestText: string,
    options: AssistantRequestOptions = {}
  ) => {
    if (!requireSignedInForAiTool('Assistant')) return;
    const userText = String(requestText || '').trim();
    if (!userText) return;

    const applyToEditor = options.applyToEditor ?? assistantAutoApply;
    const applyMode = options.applyMode ?? assistantApplyMode;
    const historyText = String(options.historyText || userText);

    setChatHistory((prev) => [...prev, { role: 'user', text: historyText }]);
    setIsChatLoading(true);

    const context = text;

    try {
      const { generateTextContent } = await loadGeminiService();
      const response = await generateTextContent(userText, context, settings);
      const sanitizedResponse = sanitizeUiText(response);
      setLastAssistantDraft(sanitizedResponse);
      setChatHistory((prev) => [...prev, { role: 'ai', text: sanitizedResponse }]);

      if (applyToEditor) {
        const applied = applyAssistantDraftToEditor(sanitizedResponse, applyMode);
        if (applied) {
          showToast(
            applyMode === 'append'
              ? 'Assistant appended content to the editor.'
              : 'Assistant replaced editor content.',
            'success'
          );
        }
      }
    } catch (e: any) {
      syncRuntimeBlockedStateFromError(settings.engine, e);
      const message = formatFrontendError(e, {
        fallback: 'Assistant request failed.',
        context: 'generation',
        isAdmin: hasAdminConsoleAccess,
      }).publicMessage;
      setChatHistory((prev) => [...prev, { role: 'ai', text: `[Assistant error] ${message}` }]);
      showToast(message, 'error');
    } finally {
      setIsChatLoading(false);
    }
  }, [
    assistantApplyMode,
    assistantAutoApply,
    applyAssistantDraftToEditor,
    hasAdminConsoleAccess,
    requireSignedInForAiTool,
    settings,
    showToast,
    text,
    setChatHistory,
    setIsChatLoading,
    setLastAssistantDraft,
  ]);

  const assistantQuickActions = useMemo<AssistantQuickAction[]>(() => ([
    {
      id: 'continue',
      label: 'Continue',
      prompt: 'Continue the current script from the exact ending. Keep the same language, tone, and speaker format. Output only the new lines.',
      applyToEditor: true,
      applyMode: 'append',
      requiresContext: true,
    },
    {
      id: 'rewrite',
      label: 'Rewrite',
      prompt: 'Rewrite the full script to sound more cinematic and emotionally engaging while preserving intent. Keep it production-ready. Output script only.',
      applyToEditor: true,
      applyMode: 'replace',
      requiresContext: true,
    },
    {
      id: 'tighten',
      label: 'Tighten',
      prompt: 'Condense the script by around 25% while keeping the core meaning and emotional beat. Output script only.',
      applyToEditor: true,
      applyMode: 'replace',
      requiresContext: true,
    },
    {
      id: 'dialogue',
      label: 'Add Dialogue',
      prompt: 'Add a short dialogue beat (4-6 lines) that increases conflict and clarity. Keep speaker names consistent. Output only the new lines.',
      applyToEditor: true,
      applyMode: 'append',
      requiresContext: true,
    },
    {
      id: 'hook',
      label: 'Hook',
      prompt: 'Write a strong opening hook for a voice-over script in 3-5 lines. Make it instantly attention-grabbing and narratable.',
      applyToEditor: true,
      applyMode: 'replace',
    },
    {
      id: 'guide',
      label: 'Guide Me',
      prompt: 'Review the current script and provide concise writing guidance with sections: Hook, Pacing, Emotion, Voice, and Next Revision Step. Include one improved sample paragraph.',
      applyToEditor: false,
      applyMode: 'append',
      requiresContext: true,
    },
  ]), []);

  const handleAssistantQuickAction = useCallback((action: AssistantQuickAction) => {
    if (action.requiresContext && !text.trim()) {
      showToast('Write or import script text first so the assistant has context.', 'info');
      return;
    }

    void handleAssistantRequest(action.prompt, {
      applyToEditor: action.applyToEditor,
      applyMode: action.applyMode,
      historyText: `Quick action: ${action.label}`,
    });
  }, [handleAssistantRequest, showToast, text]);

  const handleApplyLastAssistantDraft = useCallback(() => {
    if (!lastAssistantDraft.trim()) {
      showToast('No assistant draft available yet.', 'info');
      return;
    }
    const applied = applyAssistantDraftToEditor(lastAssistantDraft, assistantApplyMode);
    if (applied) {
      showToast(
        assistantApplyMode === 'append'
          ? 'Last assistant draft appended to the editor.'
          : 'Editor replaced with the last assistant draft.',
        'success'
      );
    }
  }, [applyAssistantDraftToEditor, assistantApplyMode, lastAssistantDraft, showToast]);

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const userText = String(chatInput || '').trim();
    if (!userText) return;
    setChatInput('');
    await handleAssistantRequest(userText);
  };

  return {
    handleAssistantRequest,
    assistantQuickActions,
    handleAssistantQuickAction,
    handleApplyLastAssistantDraft,
    handleChatSubmit,
  };
}
