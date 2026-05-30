import { type GenerationSettings, CharacterProfile, VoiceOption, AppScreen } from '@/types';
import { STORAGE_KEYS } from '@/shared/storage/keys';
import { writeStorageString } from '@/shared/storage/localStore';
import { AssistantQuickAction, AssistantApplyMode } from './studioTypes';

export const requireSignedInForAiTool = (
  actionLabel: string,
  hasSessionIdentity: boolean,
  isGuestSession: boolean,
  setScreen: (screen: AppScreen) => void,
  setIsChatOpenFn: (open: boolean) => void,
  setIsMobileMenuOpenFn: (open: boolean) => void,
  showToastFn: (msg: string, type: 'info') => void
): boolean => {
  if (hasSessionIdentity && !isGuestSession) return true;
  writeStorageString(STORAGE_KEYS.authIntent, 'login');
  setIsChatOpenFn(false);
  setIsMobileMenuOpenFn(false);
  if (typeof window !== 'undefined') {
    const { resolveLoginPath } = require('../navigation');
    window.location.href = resolveLoginPath('login');
    showToastFn(`Sign in to use ${actionLabel}.`, 'info');
    return false;
  }
  setScreen(AppScreen.LOGIN);
  showToastFn(`Sign in to use ${actionLabel}.`, 'info');
  return false;
};

export const handleProofread = async (
  mode: 'grammar' | 'flow' | 'creative' | 'novel',
  requireSignedInForAiToolFn: (actionLabel: string) => boolean,
  text: string,
  setTextFn: (text: string) => void,
  setIsAiWritingFn: (writing: boolean) => void,
  showToastFn: (msg: string, type: 'success' | 'error' | 'info') => void,
  syncRuntimeBlockedStateFromErrorFn: (engine: GenerationSettings['engine'], error: unknown) => void,
  settings: GenerationSettings,
  activeScriptLanguageCode: string
) => {
  if (!requireSignedInForAiToolFn(mode === 'grammar' ? 'Grammar' : mode === 'novel' ? 'Audio Novel' : 'Flow')) return;
  if (!text || !text.trim()) {
    showToastFn('Enter text to proofread', 'info');
    return;
  }
  setIsAiWritingFn(true);
  showToastFn(mode === 'grammar' ? 'Fixing Grammar...' : mode === 'novel' ? 'Directing Audio Novel...' : 'Optimizing...', 'info');
  try {
    const { proofreadScript } = await import('@services/geminiService');
    const polished = await proofreadScript(text, settings, mode, {
      languageCode: activeScriptLanguageCode,
    });
    setTextFn(polished);
    showToastFn('Script Enhanced', 'success');
  } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e));
    syncRuntimeBlockedStateFromErrorFn(settings.engine, err);
    showToastFn(err.message, 'error');
  } finally {
    setIsAiWritingFn(false);
  }
};

export const handleStudioImportFiles = async (
  incoming: FileList | File[] | null | undefined,
  setTextFn: (updater: (prev: string) => string) => void,
  setStudioEditorModeFn: (mode: 'blocks' | 'raw') => void,
  setIsStudioImportingFn: (importing: boolean) => void,
  showToastFn: (msg: string, type: 'success' | 'error' | 'info') => void,
  toUserFriendlySystemMessageFn: (raw: unknown, fallback: string) => string
) => {
  const files = Array.from(incoming || []).filter((file): file is File => Boolean(file));
  if (files.length <= 0) return;
  setIsStudioImportingFn(true);
  try {
    const { extractNovelTextFromFile } = await import('@services/novelImportService');
    const settled = await Promise.allSettled(
      files.map(async (file) => {
        const extracted = await extractNovelTextFromFile(file, 'auto');
        return { file, extracted };
      })
    );
    const importedChunks: string[] = [];
    const failures: string[] = [];
    let aiFallbackCount = 0;
    for (const item of settled) {
      if (item.status === 'fulfilled') {
        const fileName = String(item.value.file.name || 'Imported File').trim() || 'Imported File';
        const rawText = String(item.value.extracted.rawText || '').trim();
        if (!rawText) {
          failures.push(`${fileName}: empty text`);
          continue;
        }
        if (item.value.extracted.diagnostics?.usedAiFallback) {
          aiFallbackCount += 1;
        }
        importedChunks.push(`===== ${fileName} =====\n${rawText}`);
      } else {
        const reason = item.reason as { message?: string } | undefined;
        const message = toUserFriendlySystemMessageFn(reason?.message || 'Import failed', 'Import failed');
        failures.push(message);
      }
    }
    if (importedChunks.length <= 0) {
      throw new Error(failures[0] || 'No readable text was extracted from the selected files.');
    }
    const mergedImport = importedChunks.join('\n\n');
    setTextFn((previous) => {
      const current = String(previous || '').trim();
      return current ? `${current}\n\n${mergedImport}` : mergedImport;
    });
    setStudioEditorModeFn('raw');
    showToastFn(`Imported ${importedChunks.length}/${files.length} file(s)${aiFallbackCount > 0 ? `, AI extracted ${aiFallbackCount}` : ''}.`, 'success');
    if (failures.length > 0) {
      showToastFn(`Skipped ${failures.length} file(s): ${failures[0]}`, 'info');
    }
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    showToastFn(toUserFriendlySystemMessageFn(err.message || 'Import failed.', 'Import failed.'), 'error');
  } finally {
    setIsStudioImportingFn(false);
  }
};

export const handleTranslate = async (
  requireSignedInForAiToolFn: (actionLabel: string) => boolean,
  text: string,
  targetLang: string,
  setTextFn: (text: string) => void,
  setIsAiWritingFn: (writing: boolean) => void,
  showToastFn: (msg: string, type: 'success' | 'error' | 'info') => void,
  syncRuntimeBlockedStateFromErrorFn: (engine: GenerationSettings['engine'], error: unknown) => void,
  settings: GenerationSettings
) => {
  if (!requireSignedInForAiToolFn('Translate')) return;
  if (!text) {
    showToastFn('Enter text first', 'info');
    return;
  }
  setIsAiWritingFn(true);
  try {
    const { translateText } = await import('@services/geminiService');
    const translated = await translateText(text, targetLang, settings);
    setTextFn(translated);
    showToastFn('Translation Complete', 'success');
  } catch (e) {
    const error = e instanceof Error ? e : new Error(String(e));
    syncRuntimeBlockedStateFromErrorFn(settings.engine, error);
    showToastFn(error.message, 'error');
  } finally {
    setIsAiWritingFn(false);
  }
};

export const normalizeAssistantEditorDraft = (raw: string): string => {
  const normalized = String(raw || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';
  const fenced = normalized.match(/^```(?:[a-z0-9_-]+)?\s*([\s\S]*?)```$/i);
  const content = fenced ? String(fenced[1] || '') : normalized;
  return content.trim();
};

export const applyAssistantDraftToEditor = (
  rawDraft: string,
  mode: AssistantApplyMode,
  normalizeAssistantEditorDraftFn: (raw: string) => string,
  setTextFn: (updater: (prev: string) => string) => void,
  setStudioEditorModeFn: (mode: 'blocks' | 'raw') => void
): boolean => {
  const nextDraft = normalizeAssistantEditorDraftFn(rawDraft);
  if (!nextDraft) return false;
  setTextFn((previous) => {
    const current = String(previous || '');
    if (mode === 'replace' || !current.trim()) return nextDraft;
    const joiner = current.endsWith('\n') ? '\n' : '\n\n';
    return `${current}${joiner}${nextDraft}`;
  });
  setStudioEditorModeFn('raw');
  return true;
};

export const handleChatSubmit = async (
  e: React.FormEvent,
  chatInput: string,
  setChatInputFn: (input: string) => void,
  handleAssistantRequestFn: (text: string) => Promise<void>
) => {
  e.preventDefault();
  const userText = String(chatInput || '').trim();
  if (!userText) return;
  setChatInputFn('');
  await handleAssistantRequestFn(userText);
};